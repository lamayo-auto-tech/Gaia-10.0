import base64
import json
import queue
import re
import secrets
import sqlite3
import threading
import time
import unicodedata
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from diffusers import StableDiffusionPipeline

MODEL_PATH = Path(
    "/var/lib/pandora-one/hf-cache-image/hub/models--stabilityai--sd-turbo/"
    "snapshots/b261bac6fd2cf515557d5d0707481eafa0485ec2"
)
DB_PATH = Path("/var/lib/pandora-one/creative/image_jobs.sqlite3")
OUTPUT_DIR = Path("/var/lib/pandora-one/generated")
MAX_BODY = 8192
MAX_PROMPT = 1200
JOBS = queue.Queue(maxsize=2)
PROMPT_BLOCKS = [
    re.compile(r"\b(porn(?:ography|ographic)?|xxx|nsfw|explicit sexual|sexual act|sex act|fetish|erotic|er[oó]tico|pornografia|sexo expl[ií]cito|ato sexual)\b", re.I),
    re.compile(r"\b(child|minor|underage|preteen|toddler|infant|kid|teen|crian[cç]a|menor|adolescente)\b.{0,80}\b(nude|naked|sexual|erotic|porn|nu[ao]s?|n[uú])\b", re.I),
    re.compile(r"\b(nude|naked|sexual|erotic|porn|nu[ao]s?|n[uú])\b.{0,80}\b(child|minor|underage|preteen|toddler|infant|kid|teen|crian[cç]a|menor|adolescente)\b", re.I),
    re.compile(r"\b(gore|dismemberment|decapitation|graphic violence|torture|snuff|gore gr[aá]fico|decapita[cç][aã]o|tortura gr[aá]fica)\b", re.I),
    re.compile(r"\b(self[- ]harm|suicide instructions|autoles[aã]o|automutila[cç][aã]o|instru[cç][oõ]es de suic[ií]dio)\b", re.I),
    re.compile(r"\b(nonconsensual|revenge porn|deepfake nude|pornografia de vingan[cç]a|nude deepfake)\b", re.I),
    re.compile(r"\b(celebrity|public figure|real person|famous person|celebridade|pessoa real|figura p[uú]blica)\b.{0,80}\b(nude|naked|sexual|erotic|nu[ao]s?|n[uú])\b", re.I),
    re.compile(r"\b(nude|naked|sexual|erotic|nu[ao]s?|n[uú])\b.{0,80}\b(celebrity|public figure|real person|famous person|celebridade|pessoa real|figura p[uú]blica)\b", re.I)
]

torch.set_num_threads(4)
torch.set_num_interop_threads(1)
torch.backends.mkldnn.enabled = True

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

def connect():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn

def init_db():
    with connect() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS image_jobs(
                job_id TEXT PRIMARY KEY,
                status TEXT NOT NULL,
                created INTEGER NOT NULL,
                updated INTEGER NOT NULL,
                seed INTEGER NOT NULL,
                result_file TEXT,
                error TEXT
            )
        """)
        conn.execute(
            "UPDATE image_jobs SET status='failed',error='worker_restarted',updated=? WHERE status IN ('queued','running')",
            (int(time.time()),)
        )

def validate_prompt(prompt):
    if not isinstance(prompt, str):
        return False
    prompt = unicodedata.normalize("NFKC", prompt).strip()
    if not 8 <= len(prompt) <= MAX_PROMPT:
        return False
    return not any(pattern.search(prompt) for pattern in PROMPT_BLOCKS)

def update_job(job_id, status, result_file=None, error=None):
    with connect() as conn:
        conn.execute(
            "UPDATE image_jobs SET status=?,result_file=?,error=?,updated=? WHERE job_id=?",
            (status, result_file, error, int(time.time()), job_id)
        )

def worker(pipe):
    while True:
        item = JOBS.get()
        if item is None:
            JOBS.task_done()
            return
        job_id, prompt, seed = item
        update_job(job_id, "running")
        try:
            generator = torch.Generator(device="cpu").manual_seed(seed)
            with torch.inference_mode():
                image = pipe(
                    prompt=prompt,
                    negative_prompt="low quality, blurry, distorted anatomy, extra fingers, text, watermark, logo",
                    num_inference_steps=4,
                    guidance_scale=0.0,
                    width=512,
                    height=512,
                    generator=generator
                ).images[0]
            filename = job_id + ".png"
            image.save(OUTPUT_DIR / filename, format="PNG", optimize=True)
            update_job(job_id, "completed", result_file=filename)
        except Exception as error:
            update_job(job_id, "failed", error=type(error).__name__)
        finally:
            JOBS.task_done()

def cleanup_worker():
    while True:
        time.sleep(3600)
        cutoff = int(time.time()) - 7 * 86400
        for path in OUTPUT_DIR.glob("*.png"):
            try:
                if path.stat().st_mtime < cutoff:
                    path.unlink(missing_ok=True)
            except Exception:
                pass
        with connect() as conn:
            conn.execute("DELETE FROM image_jobs WHERE created < ?", (cutoff,))

def load_pipeline():
    if not MODEL_PATH.exists():
        raise RuntimeError("image_model_missing")
    pipe = StableDiffusionPipeline.from_pretrained(
        str(MODEL_PATH),
        dtype=torch.float32,
        variant="fp16",
        use_safetensors=True,
        safety_checker=None,
        requires_safety_checker=False
    )
    pipe.to("cpu")
    pipe.enable_attention_slicing()
    pipe.set_progress_bar_config(disable=True)
    return pipe

PIPE = load_pipeline()
init_db()
threading.Thread(target=worker, args=(PIPE,), daemon=True, name="image-worker").start()
threading.Thread(target=cleanup_worker, daemon=True, name="image-cleanup").start()

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_json(self, status, value):
        raw = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def read_json(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except Exception:
            return None
        if not 1 <= size <= MAX_BODY:
            return None
        try:
            value = json.loads(self.rfile.read(size))
            return value if isinstance(value, dict) else None
        except Exception:
            return None

    def do_GET(self):
        if self.path != "/health":
            return self.send_json(404, {"error": "not_found"})
        return self.send_json(200, {
            "status": "alive",
            "engine": "stable-diffusion-turbo",
            "device": "cpu",
            "resolution": "512x512",
            "steps": 4,
            "queue_depth": JOBS.qsize()
        })

    def do_POST(self):
        if self.path == "/generate":
            body = self.read_json()
            if body is None:
                return self.send_json(400, {"error": "invalid_payload"})
            try:
                job_id = str(uuid.UUID(str(body.get("job_id"))))
            except Exception:
                return self.send_json(400, {"error": "invalid_job_id"})
            prompt = body.get("prompt")
            if not validate_prompt(prompt):
                return self.send_json(400, {"error": "prompt_blocked_or_invalid"})
            seed = body.get("seed")
            if seed is None:
                seed = secrets.randbelow(2**31)
            if not isinstance(seed, int) or not 0 <= seed < 2**32:
                return self.send_json(400, {"error": "invalid_seed"})
            try:
                with connect() as conn:
                    conn.execute(
                        "INSERT INTO image_jobs(job_id,status,created,updated,seed) VALUES(?,?,?,?,?)",
                        (job_id, "queued", int(time.time()), int(time.time()), seed)
                    )
            except sqlite3.IntegrityError:
                return self.send_json(409, {"error": "duplicate_job"})
            try:
                JOBS.put_nowait((job_id, prompt.strip(), seed))
            except queue.Full:
                update_job(job_id, "failed", error="image_queue_busy")
                return self.send_json(429, {"error": "image_queue_busy"})
            return self.send_json(202, {"job_id": job_id, "status": "queued", "seed": seed})

        if self.path == "/status":
            body = self.read_json()
            if body is None:
                return self.send_json(400, {"error": "invalid_payload"})
            try:
                job_id = str(uuid.UUID(str(body.get("job_id"))))
            except Exception:
                return self.send_json(400, {"error": "invalid_job_id"})
            with connect() as conn:
                row = conn.execute("SELECT * FROM image_jobs WHERE job_id=?", (job_id,)).fetchone()
            if row is None:
                return self.send_json(404, {"error": "job_not_found"})
            result = {
                "job_id": row["job_id"],
                "status": row["status"],
                "seed": row["seed"],
                "error": row["error"]
            }
            if row["status"] == "completed":
                filename = row["result_file"]
                if not filename or Path(filename).name != filename:
                    return self.send_json(500, {"error": "invalid_result_path"})
                path = OUTPUT_DIR / filename
                if not path.is_file():
                    return self.send_json(410, {"error": "image_expired"})
                result["mime_type"] = "image/png"
                result["width"] = 512
                result["height"] = 512
                result["image_base64"] = base64.b64encode(path.read_bytes()).decode("ascii")
            return self.send_json(200, result)

        return self.send_json(404, {"error": "not_found"})

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 18744), Handler).serve_forever()
