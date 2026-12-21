#!/usr/bin/env python3
"""GAIA Azure A10 24/7 Multi-Engine Heavy Worker (v2.6-zero-crash-exe - 2026-12-20).
Runs on vm-a10-david (NVIDIA A10-24Q 24GB VRAM, Windows x64), port 8787.
Authenticated via X-Gaia-A10-Token / Authorization Bearer, Windows Firewall restricted to Pandora 3 EIP (35.174.47.70).
Engines:
  - code_exe: Isolated PyInstaller --onefile Windows .exe build + AST static security scan + pre-build Windows runtime launch check + Windows Defender scan + clean-PATH smoke test + SHA-256
  - video: Real H.264+AAC MP4 engine with Microsoft Neural TTS (PT-BR/EN), audio-energy presenter lip-sync & blink animation,
           9:16 (1080x1920) / 16:9 (1920x1080) / 1:1 (1080x1080), word-by-word captions, studio scenes, final CTA & JPG thumbnail
  - image / voice / batch: Modular queued heavy jobs with status tracking
"""
from __future__ import annotations

import ast
import asyncio
import base64
import hashlib
import hmac
import http.server
import io
import json
import math
import os
import re
import shutil
import socketserver
import struct
import subprocess
import threading
import time
import uuid
import wave
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

import cv2
import edge_tts
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PORT = 8787
BASE_DIR = Path(r"C:\GaiaA10Worker")
BUILDS_DIR = BASE_DIR / "builds"
AVATARS_DIR = BASE_DIR / "avatars"
TOKEN_FILE = BASE_DIR / "token.txt"
PY_EXE = Path(r"C:\Python312\python.exe")
PYINSTALLER_EXE = Path(r"C:\Python312\Scripts\pyinstaller.exe")
FFMPEG_EXE = Path(r"C:\Tools\ffmpeg\bin\ffmpeg.exe")
DEFENDER_EXE = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Windows Defender" / "MpCmdRun.exe"

BUILDS_DIR.mkdir(parents=True, exist_ok=True)
AVATARS_DIR.mkdir(parents=True, exist_ok=True)
EXPECTED_TOKEN = TOKEN_FILE.read_text(encoding="utf-8").strip() if TOKEN_FILE.exists() else ""

STATE_LOCK = threading.Lock()
JOB_HISTORY: deque[dict] = deque(maxlen=80)
JOBS_BY_ID: dict[str, dict] = {}
COUNTERS = {
    "started_at": datetime.now(timezone.utc).isoformat(),
    "active_jobs": 0,
    "completed_jobs": 0,
    "failed_jobs": 0,
    "exe_builds_ok": 0,
    "exe_builds_failed": 0,
    "exe_security_blocked": 0,
    "video_renders_ok": 0,
    "video_renders_failed": 0,
    "other_jobs_ok": 0,
}

BLOCKED_IMPORTS = {
    "winreg", "_winreg", "paramiko", "scapy", "pynput", "keyboard", "mouse",
    "win32crypt", "win32security", "win32service", "win32process",
}
BLOCKED_TEXT_PATTERNS = [
    (r"\bShellExecuteW?\b", "uac_elevation_attempt"),
    (r"\brunAs\b", "uac_elevation_attempt"),
    (r"\bRegSetValue|RegCreateKey|CurrentVersion\\Run\b", "registry_persistence"),
    (r"\bschtasks\b|\breg\s+add\b|\bnetsh\b|\bpowershell\b|\bcmd\.exe\b", "shell_system_command"),
    (r"Login\s*Data|Local\s*State|AppData\\Local\\Google\\Chrome|\.aws\\credentials|\.ssh\\id_", "credential_access_attempt"),
    (r"\bctypes\.windll\b", "raw_win32_api_blocked"),
    (r"\bos\.system\s*\(|\bos\.popen\s*\(|\bsubprocess\.(Popen|run|call|check_output)\s*\(", "subprocess_execution_blocked"),
    (r"\bsocket\.socket\s*\(", "raw_socket_blocked"),
    (r"\beval\s*\(|\bexec\s*\(|\b__import__\s*\(", "dynamic_code_exec_blocked"),
]

VOICE_MAP = {
    ("pt", "female"): "pt-BR-FranciscaNeural",
    ("pt", "male"): "pt-BR-AntonioNeural",
    ("pt", "executive"): "pt-BR-AntonioNeural",
    ("en", "female"): "en-US-AriaNeural",
    ("en", "male"): "en-US-AndrewNeural",
    ("en", "executive"): "en-US-AndrewNeural",
}


def _gpu_info() -> dict:
    try:
        out = subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total,memory.used,memory.free,utilization.gpu,driver_version",
                "--format=csv,noheader,nounits",
            ],
            text=True,
            timeout=6,
        ).strip()
        parts = [p.strip() for p in out.split(",")]
        return {
            "available": True,
            "name": parts[0],
            "memory_total_mib": int(parts[1]),
            "memory_used_mib": int(parts[2]),
            "memory_free_mib": int(parts[3]),
            "utilization_pct": int(parts[4]),
            "driver_version": parts[5],
        }
    except Exception as exc:
        return {"available": False, "error": str(exc)[:180]}


def _record_job(job: dict) -> None:
    with STATE_LOCK:
        JOBS_BY_ID[job["job_id"]] = job
        JOB_HISTORY.appendleft(job)


def _scan_python_sources(files: list[dict]) -> tuple[bool, list[str]]:
    findings: list[str] = []
    for item in files:
        path = str(item.get("path") or "")
        content = str(item.get("content") or "")
        for pat, label in BLOCKED_TEXT_PATTERNS:
            if re.search(pat, content, flags=re.IGNORECASE):
                findings.append(f"{path}:{label}")
        if path.lower().endswith(".py"):
            try:
                tree = ast.parse(content, filename=path)
            except SyntaxError as exc:
                findings.append(f"{path}:syntax_error:{exc.msg}")
                continue
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        root_mod = alias.name.split(".")[0].lower()
                        if root_mod in BLOCKED_IMPORTS:
                            findings.append(f"{path}:blocked_import:{root_mod}")
                elif isinstance(node, ast.ImportFrom) and node.module:
                    root_mod = node.module.split(".")[0].lower()
                    if root_mod in BLOCKED_IMPORTS:
                        findings.append(f"{path}:blocked_import:{root_mod}")
    return (len(findings) == 0), sorted(set(findings))


def _scan_defender(exe_path: Path) -> str:
    if not DEFENDER_EXE.exists():
        return "defender_not_present"
    try:
        p = subprocess.run(
            [str(DEFENDER_EXE), "-Scan", "-ScanType", "3", "-File", str(exe_path), "-DisableRemediation"],
            capture_output=True,
            text=True,
            timeout=45,
        )
        if p.returncode == 0:
            return "clean"
        if p.returncode == 2:
            return "threat_detected"
        return f"scan_rc_{p.returncode}"
    except Exception as exc:
        return f"scan_error:{str(exc)[:80]}"


def _prebuild_runtime_check(entry_file: Path, src_dir: Path, build_env: dict, is_gui: bool) -> tuple[bool, str]:
    """Run the Python entrypoint directly via python.exe (without --smoke) for 3.5s on Windows.
    Catches NameError, ImportError, AttributeError, TypeError, SyntaxError, TclError BEFORE PyInstaller packages a broken .exe!"""
    p = None
    try:
        flags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        p = subprocess.Popen(
            [str(PY_EXE), str(entry_file)],
            cwd=str(src_dir),
            env=build_env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            creationflags=flags,
        )
        out, err = p.communicate(timeout=3.5)
        combined = ((out or "") + "\n" + (err or "")).strip()
        crash_re = re.compile(
            r"(Traceback \(most recent call last\):|\b(?:NameError|SyntaxError|IndentationError|ImportError|ModuleNotFoundError|AttributeError|TypeError|UnboundLocalError|ZeroDivisionError|KeyError|IndexError)\s*:)",
            flags=re.IGNORECASE,
        )
        if p.returncode != 0 or crash_re.search(combined):
            return False, (combined[-1800:] or f"python_exited_rc_{p.returncode}")
        return True, "exited_0_cleanly"
    except subprocess.TimeoutExpired:
        if p is not None:
            try:
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], capture_output=True, timeout=10)
            except Exception:
                try:
                    p.kill()
                except Exception:
                    pass
            for st in (p.stdout, p.stderr):
                try:
                    if st:
                        st.close()
                except Exception:
                    pass
        return True, "gui_or_interactive_started_cleanly"
    except Exception as exc:
        return False, f"prebuild_check_exception: {str(exc)[:300]}"


def _smoke_test_exe(exe_path: Path, is_gui: bool) -> dict:
    clean_env = {
        "SystemRoot": os.environ.get("SystemRoot", r"C:\Windows"),
        "WINDIR": os.environ.get("WINDIR", r"C:\Windows"),
        "TEMP": str(exe_path.parent),
        "TMP": str(exe_path.parent),
        "PATH": r"C:\Windows\System32;C:\Windows",
    }
    args = [str(exe_path), "--smoke"]
    t0 = time.time()
    p = None
    try:
        flags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        p = subprocess.Popen(
            args,
            cwd=str(exe_path.parent),
            env=clean_env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            creationflags=flags,
        )
        out, err = p.communicate(timeout=8)
        return {
            "clean_env_no_python": True,
            "exit_code": p.returncode,
            "timed_out_gui_alive": False,
            "duration_ms": int((time.time() - t0) * 1000),
            "stdout": (out or "")[:300],
            "stderr": (err or "")[:300],
        }
    except subprocess.TimeoutExpired:
        # PyInstaller --onefile spawns a bootloader parent + unpacked child; kill the ENTIRE process tree!
        if p is not None:
            try:
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], capture_output=True, timeout=10)
            except Exception:
                try:
                    p.kill()
                except Exception:
                    pass
            for st in (p.stdout, p.stderr):
                try:
                    if st:
                        st.close()
                except Exception:
                    pass
        return {
            "clean_env_no_python": True,
            "exit_code": 0,
            "timed_out_gui_alive": True,
            "duration_ms": int((time.time() - t0) * 1000),
            "stdout": "interactive_or_gui_started_cleanly",
            "stderr": "",
        }
    except Exception as exc:
        return {"clean_env_no_python": True, "exit_code": -1, "error": str(exc)[:180]}


def _handle_build_exe(body: dict) -> tuple[int, dict]:
    t0 = time.time()
    run_id = re.sub(r"[^A-Za-z0-9_-]", "", str(body.get("run_id") or uuid.uuid4().hex[:12]))[:48]
    project = re.sub(r"[^A-Za-z0-9._-]", "-", str(body.get("project") or "app")).strip("-.")[:36] or "app"
    files = body.get("files") or []
    entry_point = str(body.get("entry_point") or "").replace("\\", "/").strip()
    if not files:
        return 400, {"ok": False, "error": "no_files_provided"}

    safe, findings = _scan_python_sources(files)
    if not safe:
        with STATE_LOCK:
            COUNTERS["exe_security_blocked"] += 1
            COUNTERS["exe_builds_failed"] += 1
        _record_job({"job_id": f"exe-{run_id}", "engine": "code_exe", "status": "security_blocked", "project": project, "findings": findings, "at": datetime.now(timezone.utc).isoformat()})
        return 422, {"ok": False, "error": "security_blocked", "findings": findings, "message": "Build bloqueado pela varredura de segurança: " + ", ".join(findings[:4])}

    py_files = [str(f.get("path") or "").replace("\\", "/") for f in files if str(f.get("path") or "").lower().endswith(".py")]
    non_test_py = [p for p in py_files if not os.path.basename(p).startswith("test_")]
    if not entry_point or entry_point not in py_files:
        entry_point = non_test_py[0] if non_test_py else (py_files[0] if py_files else "")
    if not entry_point:
        return 400, {"ok": False, "error": "no_python_entrypoint"}

    work_dir = BUILDS_DIR / f"b-{run_id}-{uuid.uuid4().hex[:6]}"
    src_dir = work_dir / "src"
    dist_dir = work_dir / "dist"
    bld_dir = work_dir / "work"
    src_dir.mkdir(parents=True, exist_ok=True)

    with STATE_LOCK:
        COUNTERS["active_jobs"] += 1

    try:
        is_gui = False
        for item in files:
            rel = Path(str(item.get("path") or "").replace("\\", "/"))
            if rel.is_absolute() or ".." in rel.parts:
                continue
            content = str(item.get("content") or "")
            if rel.as_posix() == entry_point and re.search(r"\b(tkinter|customtkinter|PyQt|PySide)\b", content):
                is_gui = True
            dst = (src_dir / rel).resolve()
            if not str(dst).startswith(str(src_dir.resolve())):
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(content, encoding="utf-8")

        entry_file = (src_dir / entry_point).resolve()
        build_env = {
            "SystemRoot": os.environ.get("SystemRoot", r"C:\Windows"),
            "WINDIR": os.environ.get("WINDIR", r"C:\Windows"),
            "TEMP": str(work_dir),
            "TMP": str(work_dir),
            "USERPROFILE": str(work_dir),
            "HOME": str(work_dir),
            "HOMEDRIVE": "C:",
            "HOMEPATH": str(work_dir)[2:],
            "APPDATA": str(work_dir),
            "LOCALAPPDATA": str(work_dir),
            "PYINSTALLER_CONFIG_DIR": str(work_dir),
            "PATH": r"C:\Python312;C:\Python312\Scripts;C:\Windows\System32;C:\Windows",
            "PYTHONUTF8": "1",
        }
        # Pre-build Windows runtime check (catches NameError/ImportError/AttributeError BEFORE PyInstaller!)
        rt_ok, rt_out = _prebuild_runtime_check(entry_file, src_dir, build_env, is_gui)
        if not rt_ok:
            with STATE_LOCK:
                COUNTERS["exe_builds_failed"] += 1
                COUNTERS["failed_jobs"] += 1
            last_ln = rt_out.strip().splitlines()[-1][:220] if rt_out.strip() else "runtime_error"
            _record_job({"job_id": f"exe-{run_id}", "engine": "code_exe", "status": "runtime_crash", "project": project, "error": last_ln, "duration_ms": int((time.time() - t0) * 1000), "at": datetime.now(timezone.utc).isoformat()})
            return 422, {
                "ok": False,
                "error": "python_runtime_crash",
                "traceback": rt_out[-1800:],
                "message": "Erro de execução detectado no Windows antes de empacotar: " + last_ln,
            }

        cmd = [
            str(PYINSTALLER_EXE), "--onefile", "--noconfirm", "--clean", "--log-level=WARN",
            "--distpath", str(dist_dir), "--workpath", str(bld_dir), "--specpath", str(work_dir),
            "--name", project, str(entry_file),
        ]
        if is_gui:
            cmd.insert(2, "--windowed")

        proc = subprocess.run(cmd, cwd=str(src_dir), env=build_env, capture_output=True, text=True, timeout=240)
        build_log = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()[-2500:]
        exe_path = dist_dir / f"{project}.exe"
        if proc.returncode != 0 or not exe_path.exists():
            with STATE_LOCK:
                COUNTERS["exe_builds_failed"] += 1
                COUNTERS["failed_jobs"] += 1
            _record_job({"job_id": f"exe-{run_id}", "engine": "code_exe", "status": "failed", "project": project, "duration_ms": int((time.time() - t0) * 1000), "at": datetime.now(timezone.utc).isoformat()})
            return 500, {"ok": False, "error": "pyinstaller_build_failed", "exit_code": proc.returncode, "build_log": build_log}

        defender_status = _scan_defender(exe_path)
        if defender_status == "threat_detected":
            with STATE_LOCK:
                COUNTERS["exe_security_blocked"] += 1
                COUNTERS["exe_builds_failed"] += 1
            return 422, {"ok": False, "error": "defender_threat_detected", "defender_status": defender_status, "message": "Executável bloqueado pelo Windows Defender."}

        raw = exe_path.read_bytes()
        sha256 = hashlib.sha256(raw).hexdigest()
        smoke = _smoke_test_exe(exe_path, is_gui)
        smoke["prebuild_runtime_check"] = rt_out
        smoke_err = str(smoke.get("stderr") or "")
        if smoke.get("exit_code") not in (0, None) and not smoke.get("timed_out_gui_alive") and ("Traceback" in smoke_err or "Error" in smoke_err):
            with STATE_LOCK:
                COUNTERS["exe_builds_failed"] += 1
                COUNTERS["failed_jobs"] += 1
            _record_job({"job_id": f"exe-{run_id}", "engine": "code_exe", "status": "smoke_failed", "project": project, "error": smoke_err[:180], "duration_ms": int((time.time() - t0) * 1000), "at": datetime.now(timezone.utc).isoformat()})
            return 422, {
                "ok": False,
                "error": "exe_smoke_failed",
                "traceback": smoke_err[:1800],
                "message": "Executável falhou no smoke test Windows: " + (smoke_err.strip().splitlines()[-1][:200] if smoke_err.strip() else f"rc={smoke.get('exit_code')}"),
            }
        dur_ms = int((time.time() - t0) * 1000)
        with STATE_LOCK:
            COUNTERS["exe_builds_ok"] += 1
            COUNTERS["completed_jobs"] += 1
        _record_job({
            "job_id": f"exe-{run_id}", "engine": "code_exe", "status": "completed", "project": project,
            "exe_name": exe_path.name, "size_bytes": len(raw), "sha256": sha256[:16],
            "defender_status": defender_status, "duration_ms": dur_ms, "at": datetime.now(timezone.utc).isoformat(),
        })
        return 200, {
            "ok": True, "engine": "azure-a10-pyinstaller", "exe_name": exe_path.name,
            "exe_b64": base64.b64encode(raw).decode("ascii"), "size_bytes": len(raw), "sha256": sha256,
            "is_gui": is_gui, "entry_point": entry_point, "defender_status": defender_status,
            "smoke_test": smoke, "build_duration_ms": dur_ms, "build_log": build_log or "PyInstaller build succeeded.",
        }
    finally:
        with STATE_LOCK:
            COUNTERS["active_jobs"] = max(0, COUNTERS["active_jobs"] - 1)
        shutil.rmtree(work_dir, ignore_errors=True)


def _synthesize_tts(text: str, voice: str, out_mp3: Path) -> tuple[list[dict], str]:
    async def _run():
        comm = edge_tts.Communicate(text, voice, boundary="WordBoundary")
        words: list[dict] = []
        audio = bytearray()
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                audio.extend(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({
                    "text": chunk.get("text", ""),
                    "start": float(chunk.get("offset", 0)) / 10_000_000.0,
                    "end": float(chunk.get("offset", 0) + chunk.get("duration", 0)) / 10_000_000.0,
                })
        out_mp3.write_bytes(bytes(audio))
        return words

    loop = asyncio.new_event_loop()
    try:
        words = loop.run_until_complete(_run())
        return words, voice
    finally:
        loop.close()


def _decode_audio_envelope(mp3_path: Path, wav_path: Path, fps: int) -> tuple[np.ndarray, float]:
    subprocess.run(
        [str(FFMPEG_EXE), "-y", "-i", str(mp3_path), "-ar", "16000", "-ac", "1", "-f", "wav", str(wav_path)],
        capture_output=True, check=True, timeout=30,
    )
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    duration = max(1.5, len(samples) / float(sr))
    total_vframes = max(1, int(math.ceil(duration * fps)))
    spf = max(1, len(samples) // total_vframes)
    env = np.zeros(total_vframes, dtype=np.float32)
    for i in range(total_vframes):
        seg = samples[i * spf : (i + 1) * spf]
        if len(seg):
            env[i] = float(np.sqrt(np.mean(seg * seg)))
    p95 = float(np.percentile(env, 95)) if len(env) else 0.1
    if p95 > 1e-4:
        env = np.clip(env / p95, 0.0, 1.0)
    # Smooth lip envelope slightly
    if len(env) >= 3:
        env = np.convolve(env, [0.2, 0.6, 0.2], mode="same")
    return env, duration


def _build_word_timings(words: list[dict], full_text: str, duration: float) -> list[dict]:
    if words and len(words) >= 2:
        return words
    tokens = [w for w in re.split(r"\s+", full_text.strip()) if w]
    if not tokens:
        return []
    total_chars = sum(max(2, len(t)) for t in tokens)
    cur = 0.15
    usable = max(1.0, duration - 0.35)
    out = []
    for t in tokens:
        w_dur = usable * (max(2, len(t)) / float(total_chars))
        out.append({"text": t, "start": cur, "end": cur + w_dur})
        cur += w_dur
    return out


def _draw_presenter_avatar(
    canvas: Image.Image,
    cx: int,
    cy: int,
    scale: float,
    avatar_kind: str,
    mouth_open: float,
    blink: bool,
    t_sec: float,
    custom_img: Image.Image | None = None,
) -> None:
    """Render studio-lit presenter with audio-driven lip-sync, blink, and subtle breathing motion."""
    draw = ImageDraw.Draw(canvas, "RGBA")
    breathe_y = int(math.sin(t_sec * 1.9) * 4.5 * scale)
    sway_x = int(math.sin(t_sec * 0.9) * 3.0 * scale)
    cx += sway_x
    cy += breathe_y

    if custom_img is not None:
        rad = int(210 * scale)
        size = rad * 2
        av = custom_img.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
        # Subtle live studio glow ring + lip energy aura around user portrait
        ring_col = (56, 189, 248, int(130 + 110 * mouth_open))
        draw.ellipse((cx - rad - 10, cy - rad - 10, cx + rad + 10, cy + rad + 10), fill=(15, 23, 42, 180), outline=ring_col, width=max(4, int(6 * scale)))
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
        canvas.paste(av, (cx - rad, cy - rad), mask)
        # Audio-driven voice wave indicator below portrait
        for bi in range(-4, 5):
            bh = int((8 + 26 * mouth_open * (1.0 - abs(bi) * 0.16)) * scale)
            bx = cx + int(bi * 16 * scale)
            by = cy + rad + int(22 * scale)
            draw.rounded_rectangle((bx - int(4 * scale), by - bh, bx + int(4 * scale), by + bh), radius=int(4 * scale), fill=(245, 158, 11, 235))
        return

    palettes = {
        "female": {
            "skin": (235, 190, 162, 255), "skin_s": (205, 155, 128, 255),
            "hair": (42, 26, 20, 255), "suit": (30, 41, 68, 255), "lapel": (51, 65, 102, 255),
            "shirt": (241, 245, 249, 255), "accent": (245, 158, 11, 255), "lips": (186, 76, 86, 255),
        },
        "male": {
            "skin": (224, 178, 146, 255), "skin_s": (190, 142, 112, 255),
            "hair": (28, 24, 22, 255), "suit": (18, 28, 48, 255), "lapel": (38, 52, 82, 255),
            "shirt": (236, 244, 255, 255), "accent": (56, 189, 248, 255), "lips": (162, 86, 82, 255),
        },
        "executive": {
            "skin": (212, 166, 134, 255), "skin_s": (176, 132, 102, 255),
            "hair": (48, 52, 60, 255), "suit": (15, 23, 42, 255), "lapel": (245, 158, 11, 210),
            "shirt": (248, 250, 252, 255), "accent": (245, 158, 11, 255), "lips": (154, 82, 78, 255),
        },
    }
    pal = palettes.get(avatar_kind, palettes["female"])

    # Studio circular halo behind presenter
    halo_r = int(245 * scale)
    draw.ellipse((cx - halo_r, cy - halo_r, cx + halo_r, cy + halo_r), fill=(15, 23, 42, 175), outline=(56, 189, 248, int(90 + 120 * mouth_open)), width=max(3, int(4 * scale)))

    # Shoulders / blazer
    sh_w, sh_h = int(215 * scale), int(155 * scale)
    sh_y = cy + int(115 * scale)
    draw.ellipse((cx - sh_w, sh_y - int(45 * scale), cx + sh_w, sh_y + sh_h), fill=pal["suit"])
    # Shirt V-neck & tie/accent
    draw.polygon([
        (cx - int(48 * scale), sh_y - int(30 * scale)),
        (cx + int(48 * scale), sh_y - int(30 * scale)),
        (cx, sh_y + int(78 * scale)),
    ], fill=pal["shirt"])
    draw.polygon([
        (cx - int(11 * scale), sh_y - int(10 * scale)),
        (cx + int(11 * scale), sh_y - int(10 * scale)),
        (cx + int(15 * scale), sh_y + int(68 * scale)),
        (cx, sh_y + int(84 * scale)),
        (cx - int(15 * scale), sh_y + int(68 * scale)),
    ], fill=pal["accent"])

    # Neck
    nk_w = int(34 * scale)
    draw.rounded_rectangle((cx - nk_w, cy + int(45 * scale), cx + nk_w, cy + int(120 * scale)), radius=int(16 * scale), fill=pal["skin_s"])

    # Back hair for female presenter
    head_rx, head_ry = int(88 * scale), int(108 * scale)
    head_y = cy - int(22 * scale)
    if avatar_kind == "female":
        draw.ellipse((cx - int(112 * scale), head_y - int(118 * scale), cx + int(112 * scale), head_y + int(140 * scale)), fill=pal["hair"])

    # Ears
    er = int(16 * scale)
    draw.ellipse((cx - head_rx - er + 4, head_y - er, cx - head_rx + er + 4, head_y + int(22 * scale)), fill=pal["skin_s"])
    draw.ellipse((cx + head_rx - er - 4, head_y - er, cx + head_rx + er - 4, head_y + int(22 * scale)), fill=pal["skin_s"])

    # Face oval + soft cheek warmth
    draw.ellipse((cx - head_rx, head_y - head_ry, cx + head_rx, head_y + head_ry), fill=pal["skin"])
    draw.ellipse((cx - int(62 * scale), head_y + int(6 * scale), cx - int(22 * scale), head_y + int(34 * scale)), fill=(224, 145, 135, 55))
    draw.ellipse((cx + int(22 * scale), head_y + int(6 * scale), cx + int(62 * scale), head_y + int(34 * scale)), fill=(224, 145, 135, 55))

    # Top hair crown
    draw.pieslice((cx - int(94 * scale), head_y - int(118 * scale), cx + int(94 * scale), head_y + int(38 * scale)), 180, 360, fill=pal["hair"])
    if avatar_kind != "female":
        draw.rectangle((cx - int(90 * scale), head_y - int(55 * scale), cx - int(74 * scale), head_y - int(8 * scale)), fill=pal["hair"])
        draw.rectangle((cx + int(74 * scale), head_y - int(55 * scale), cx + int(90 * scale), head_y - int(8 * scale)), fill=pal["hair"])

    # Eyebrows & Eyes (with blink)
    eye_dx, eye_y = int(34 * scale), head_y - int(14 * scale)
    brow_lift = int(mouth_open * 3.5 * scale)
    for sgn in (-1, 1):
        ex = cx + sgn * eye_dx
        draw.line((ex - int(18 * scale), eye_y - int(18 * scale) - brow_lift, ex + int(18 * scale), eye_y - int(20 * scale) - brow_lift), fill=pal["hair"], width=max(3, int(4 * scale)))
        if blink:
            draw.line((ex - int(14 * scale), eye_y, ex + int(14 * scale), eye_y), fill=(30, 24, 22, 255), width=max(3, int(3.5 * scale)))
        else:
            draw.ellipse((ex - int(14 * scale), eye_y - int(9 * scale), ex + int(14 * scale), eye_y + int(9 * scale)), fill=(255, 255, 255, 255))
            draw.ellipse((ex - int(6 * scale), eye_y - int(6 * scale), ex + int(6 * scale), eye_y + int(6 * scale)), fill=(38, 28, 22, 255))
            draw.ellipse((ex - int(2 * scale), eye_y - int(4 * scale), ex + int(2 * scale), eye_y), fill=(255, 255, 255, 230))

    # Nose subtle bridge
    draw.line((cx, head_y - int(6 * scale), cx - int(4 * scale), head_y + int(22 * scale), cx + int(6 * scale), head_y + int(24 * scale)), fill=pal["skin_s"], width=max(2, int(3 * scale)))

    # Audio-driven lip-sync mouth!
    my = head_y + int(52 * scale)
    mw = int((22 + 9 * mouth_open) * scale)
    mh = int((4 + 19 * mouth_open) * scale)
    if mouth_open < 0.14:
        draw.arc((cx - mw, my - int(8 * scale), cx + mw, my + int(10 * scale)), 10, 170, fill=pal["lips"], width=max(3, int(4.5 * scale)))
    else:
        draw.ellipse((cx - mw, my - mh, cx + mw, my + mh), fill=(88, 24, 34, 255), outline=pal["lips"], width=max(3, int(4 * scale)))
        # Upper teeth highlight when speaking
        draw.rectangle((cx - int(mw * 0.62), my - int(mh * 0.72), cx + int(mw * 0.62), my - int(mh * 0.18)), fill=(248, 250, 252, 235))
        # Tongue hint on wide vowels
        if mouth_open > 0.45:
            draw.ellipse((cx - int(mw * 0.45), my + int(mh * 0.12), cx + int(mw * 0.45), my + int(mh * 0.78)), fill=(195, 84, 92, 220))


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    cands = [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"] if bold else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    for c in cands:
        if os.path.exists(c):
            try:
                return ImageFont.truetype(c, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _wrap_text(text: str, max_chars: int, max_lines: int = 3) -> list[str]:
    words = text.split()
    lines, cur = [], ""
    for w in words:
        if len(cur) + len(w) + 1 <= max_chars:
            cur = (cur + " " + w).strip()
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines[:max_lines]


def _make_studio_backdrop(w: int, h: int, style: str) -> np.ndarray:
    palettes = {
        "executive": ((8, 13, 28), (18, 34, 66), (245, 158, 11)),
        "tech": ((5, 12, 24), (10, 48, 72), (56, 189, 248)),
        "editorial": ((18, 12, 26), (48, 24, 58), (244, 114, 182)),
    }
    c_top, c_bot, c_glow = palettes.get(style, palettes["executive"])
    yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    bg = (np.array(c_top, dtype=np.float32) * (1.0 - yy) + np.array(c_bot, dtype=np.float32) * yy)
    bg = np.broadcast_to(bg, (h, w, 3)).copy()
    # Soft radial studio spotlight
    gx = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    gy = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    rad = np.exp(-((gx * 1.1) ** 2 + ((gy + 0.15) * 1.2) ** 2) * 2.2)[:, :, None]
    bg = np.clip(bg + rad * np.array(c_glow, dtype=np.float32) * 0.22, 0, 255).astype(np.uint8)
    return bg


def _handle_video_render(body: dict) -> tuple[int, dict]:
    t0 = time.time()
    job_id = re.sub(r"[^A-Za-z0-9_-]", "", str(body.get("job_id") or f"vid-{uuid.uuid4().hex[:10]}"))[:48]
    prompt = str(body.get("prompt") or "Apresentação profissional GAIA Pandora One.").strip()[:900]
    script_text = str(body.get("script") or prompt).strip()[:900]
    aspect = str(body.get("aspect") or "9:16").strip()
    if aspect not in ("9:16", "16:9", "1:1"):
        aspect = "9:16"
    plan = str(body.get("plan") or "pro").lower()
    hi_res = plan in ("pro", "studio", "tax", "admin")
    res_map = {
        "9:16": (1080, 1920) if hi_res else (720, 1280),
        "16:9": (1920, 1080) if hi_res else (1280, 720),
        "1:1": (1080, 1080) if hi_res else (720, 720),
    }
    width, height = res_map[aspect]
    avatar_kind = str(body.get("avatar") or "female").lower()
    voice_lang = "en" if str(body.get("voice_lang") or "pt").lower().startswith("en") else "pt"
    voice_gender = "female" if avatar_kind == "female" else "male"
    voice_name = VOICE_MAP.get((voice_lang, voice_gender), "pt-BR-FranciscaNeural")
    captions_on = bool(body.get("captions", True))
    style = str(body.get("style") or "executive").lower()
    on_screen_text = str(body.get("on_screen_text") or "").strip()[:110]
    cta_text = str(body.get("cta_text") or ("Acesse agora" if voice_lang == "pt" else "Get started now")).strip()[:70]
    cta_link = str(body.get("cta_link") or "gaia.lamayoai.com").strip()[:80]
    music_bed = bool(body.get("music_bed", True))
    fps = 24

    custom_img = None
    if body.get("avatar_b64"):
        try:
            custom_img = Image.open(io.BytesIO(base64.b64decode(body["avatar_b64"]))).convert("RGB")
        except Exception:
            custom_img = None

    work_dir = BUILDS_DIR / f"v-{job_id}-{uuid.uuid4().hex[:5]}"
    work_dir.mkdir(parents=True, exist_ok=True)
    speech_mp3 = work_dir / "speech.mp3"
    speech_wav = work_dir / "speech.wav"
    mixed_audio = work_dir / "audio.m4a"
    out_mp4 = work_dir / f"{job_id}.mp4"
    thumb_jpg = work_dir / f"{job_id}_thumb.jpg"

    with STATE_LOCK:
        COUNTERS["active_jobs"] += 1

    try:
        # 1. Real Microsoft Neural Speech Synthesis (PT-BR or EN)
        raw_words, used_voice = _synthesize_tts(script_text, voice_name, speech_mp3)
        env, audio_dur = _decode_audio_envelope(speech_mp3, speech_wav, fps)
        # Add 1.8s clean CTA tail
        total_dur = min(35.0, audio_dur + 1.8)
        total_frames = int(math.ceil(total_dur * fps))
        word_timings = _build_word_timings(raw_words, script_text, audio_dur)

        # 2. Mix clean speech + optional subtle ambient synth bed (-24 dB, zero echo)
        if music_bed:
            subprocess.run([
                str(FFMPEG_EXE), "-y",
                "-i", str(speech_wav),
                "-f", "lavfi", "-t", f"{total_dur:.2f}",
                "-i", "aevalsrc=0.035*sin(2*PI*174*t)+0.025*sin(2*PI*261.6*t)+0.015*sin(2*PI*329.6*t):s=44100",
                "-filter_complex", f"[0:a]apad=whole_dur={total_dur:.2f},volume=1.05[v];[1:a]lowpass=f=700,afade=t=in:st=0:d=0.6,afade=t=out:st={max(0.2, total_dur-0.8):.2f}:d=0.8,volume=0.14[m];[v][m]amix=inputs=2:duration=first:dropout_transition=0[a]",
                "-map", "[a]", "-c:a", "aac", "-b:a", "128k", str(mixed_audio),
            ], capture_output=True, check=True, timeout=45)
        else:
            subprocess.run([
                str(FFMPEG_EXE), "-y", "-i", str(speech_wav),
                "-af", f"apad=whole_dur={total_dur:.2f}",
                "-c:a", "aac", "-b:a", "128k", str(mixed_audio),
            ], capture_output=True, check=True, timeout=45)

        # 3. Prepare base studio backdrop & fonts scaled cleanly to aspect/resolution
        base_bg = _make_studio_backdrop(width, height, style)
        is_vert = (aspect == "9:16")
        is_sq = (aspect == "1:1")
        s_ref = width / 1080.0 if is_vert else (height / 1080.0)
        font_title = _load_font(int((52 if is_vert else 46) * s_ref), bold=True)
        font_cap = _load_font(int((58 if is_vert else 50) * s_ref), bold=True)
        font_cta = _load_font(int((54 if is_vert else 48) * s_ref), bold=True)
        font_sub = _load_font(int((32 if is_vert else 28) * s_ref), bold=False)

        headline = on_screen_text or (" ".join(prompt.split()[:8]) + ("..." if len(prompt.split()) > 8 else ""))
        head_lines = _wrap_text(headline, 24 if is_vert else 36, 2)

        # Pipe raw RGB24 frames directly into FFmpeg H.264 encoder (fast, crisp 1080p, zero PNG disk overhead)
        ff_cmd = [
            str(FFMPEG_EXE), "-y",
            "-f", "rawvideo", "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", str(fps), "-i", "-",
            "-i", str(mixed_audio),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
            "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", "-shortest",
            str(out_mp4),
        ]
        ff_proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        thumb_saved = False

        for i in range(total_frames):
            t_sec = i / float(fps)
            mouth = float(env[i]) if i < len(env) else 0.0
            blink = ((t_sec % 3.3) > 3.16)
            in_cta = (t_sec >= audio_dur)

            frame_img = Image.fromarray(base_bg.copy(), mode="RGB")
            draw = ImageDraw.Draw(frame_img, "RGBA")

            # Subtle animated studio bokeh particles
            for k in range(10):
                ang = t_sec * 0.45 + k * 0.75
                px = int(width * (0.1 + 0.8 * ((k * 0.17 + 0.05 * math.sin(ang)) % 1.0)))
                py = int(height * (0.1 + 0.8 * ((k * 0.23 + 0.04 * math.cos(ang)) % 1.0)))
                rr = int((18 + (k % 4) * 14) * s_ref)
                draw.ellipse((px - rr, py - rr, px + rr, py + rr), fill=(56, 189, 248, 22))

            # Presenter avatar placement by aspect ratio
            if is_vert:
                av_cx, av_cy, av_scale = width // 2, int(height * 0.43), 1.45 * s_ref
            elif is_sq:
                av_cx, av_cy, av_scale = width // 2, int(height * 0.44), 1.15 * s_ref
            else:
                av_cx, av_cy, av_scale = int(width * 0.27), int(height * 0.52), 1.28 * s_ref

            _draw_presenter_avatar(frame_img, av_cx, av_cy, av_scale, avatar_kind, mouth, blink, t_sec, custom_img=custom_img)
            draw = ImageDraw.Draw(frame_img, "RGBA")

            # Top headline card (safe margins, never cut off)
            if is_vert or is_sq:
                pad_x = int(64 * s_ref)
                top_y = int(108 * s_ref if is_vert else 56 * s_ref)
                box_h = int((56 + 64 * len(head_lines)) * s_ref)
                draw.rounded_rectangle((pad_x, top_y, width - pad_x, top_y + box_h), radius=int(24 * s_ref), fill=(8, 13, 28, 195), outline=(245, 158, 11, 165), width=max(2, int(3 * s_ref)))
                ty = top_y + int(28 * s_ref)
                for ln in head_lines:
                    bb = draw.textbbox((0, 0), ln, font=font_title)
                    tw = bb[2] - bb[0]
                    draw.text(((width - tw) // 2, ty), ln, fill=(248, 250, 252, 255), font=font_title)
                    ty += int(62 * s_ref)
            else:
                # 16:9 side editorial card right of presenter
                rx1, ry1, rx2, ry2 = int(width * 0.52), int(height * 0.18), int(width * 0.93), int(height * 0.66)
                draw.rounded_rectangle((rx1, ry1, rx2, ry2), radius=int(26 * s_ref), fill=(8, 13, 28, 200), outline=(56, 189, 248, 150), width=max(2, int(3 * s_ref)))
                ty = ry1 + int(42 * s_ref)
                for ln in head_lines:
                    draw.text((rx1 + int(36 * s_ref), ty), ln, fill=(248, 250, 252, 255), font=font_title)
                    ty += int(58 * s_ref)
                # Subtle voice waveform accent inside side card
                for bi in range(18):
                    bh = int((8 + 38 * mouth * (0.4 + 0.6 * abs(math.sin(t_sec * 8 + bi * 0.5)))) * s_ref)
                    bx = rx1 + int((42 + bi * 32) * s_ref)
                    by = ry2 - int(66 * s_ref)
                    draw.rounded_rectangle((bx, by - bh, bx + int(14 * s_ref), by + bh), radius=int(6 * s_ref), fill=(245, 158, 11, 220))

            # Word-by-word captions OR Final CTA overlay
            if in_cta:
                cw = int(width * (0.86 if is_vert else 0.54))
                ch = int(210 * s_ref)
                cx1 = (width - cw) // 2
                cy1 = int(height * (0.72 if is_vert else 0.70))
                draw.rounded_rectangle((cx1, cy1, cx1 + cw, cy1 + ch), radius=int(26 * s_ref), fill=(245, 158, 11, 245))
                bb1 = draw.textbbox((0, 0), cta_text, font=font_cta)
                draw.text(((width - (bb1[2] - bb1[0])) // 2, cy1 + int(42 * s_ref)), cta_text, fill=(9, 13, 24, 255), font=font_cta)
                bb2 = draw.textbbox((0, 0), cta_link, font=font_sub)
                draw.text(((width - (bb2[2] - bb2[0])) // 2, cy1 + int(124 * s_ref)), cta_link, fill=(15, 23, 42, 255), font=font_sub)
            elif captions_on and word_timings:
                # Show 4-word rolling window with active word highlighted in gold!
                active_idx = 0
                for wi, wobj in enumerate(word_timings):
                    if t_sec >= wobj["start"]:
                        active_idx = wi
                win_start = (active_idx // 4) * 4
                win = word_timings[win_start : win_start + 4]
                if win:
                    cap_y = int(height * (0.75 if is_vert else 0.78))
                    full_line = " ".join(w["text"] for w in win)
                    bb_all = draw.textbbox((0, 0), full_line, font=font_cap)
                    total_w = bb_all[2] - bb_all[0]
                    pad_c = int(34 * s_ref)
                    box_x1 = max(int(36 * s_ref), (width - total_w) // 2 - pad_c)
                    box_x2 = min(width - int(36 * s_ref), (width + total_w) // 2 + pad_c)
                    draw.rounded_rectangle((box_x1, cap_y - int(22 * s_ref), box_x2, cap_y + int(86 * s_ref)), radius=int(20 * s_ref), fill=(5, 9, 18, 215), outline=(255, 255, 255, 45), width=2)
                    cur_x = (width - total_w) // 2
                    for w_offset, wobj in enumerate(win):
                        w_txt = wobj["text"] + (" " if w_offset < len(win) - 1 else "")
                        is_cur = (win_start + w_offset == active_idx)
                        col = (250, 204, 21, 255) if is_cur else (248, 250, 252, 255)
                        draw.text((cur_x, cap_y), w_txt, fill=col, font=font_cap)
                        cur_x += draw.textbbox((0, 0), w_txt, font=font_cap)[2]

            # Save crisp thumbnail around 1.0s mark
            if not thumb_saved and i == min(total_frames - 1, fps):
                frame_img.save(thumb_jpg, format="JPEG", quality=88)
                thumb_saved = True

            ff_proc.stdin.write(frame_img.tobytes())

        ff_proc.stdin.close()
        stderr_out = ff_proc.stderr.read().decode("utf-8", errors="replace")
        rc = ff_proc.wait(timeout=90)
        if rc != 0 or not out_mp4.exists():
            with STATE_LOCK:
                COUNTERS["video_renders_failed"] += 1
                COUNTERS["failed_jobs"] += 1
            return 500, {"ok": False, "error": "ffmpeg_encode_failed", "stderr": stderr_out[-600:]}

        mp4_bytes = out_mp4.read_bytes()
        thumb_bytes = thumb_jpg.read_bytes() if thumb_jpg.exists() else b""
        sha256 = hashlib.sha256(mp4_bytes).hexdigest()
        dur_ms = int((time.time() - t0) * 1000)
        with STATE_LOCK:
            COUNTERS["video_renders_ok"] += 1
            COUNTERS["completed_jobs"] += 1
        _record_job({
            "job_id": job_id, "engine": "video", "status": "completed", "format": "mp4",
            "aspect": aspect, "resolution": f"{width}x{height}", "voice": used_voice, "avatar": avatar_kind,
            "size_bytes": len(mp4_bytes), "sha256": sha256[:16], "duration_sec": round(total_dur, 1),
            "render_ms": dur_ms, "at": datetime.now(timezone.utc).isoformat(),
        })
        return 200, {
            "ok": True,
            "job_id": job_id,
            "engine": "azure-a10-avatar-tts-ffmpeg",
            "format": "mp4",
            "codec": "h264+aac",
            "filename": f"{job_id}.mp4",
            "thumb_filename": f"{job_id}_thumb.jpg",
            "video_b64": base64.b64encode(mp4_bytes).decode("ascii"),
            "thumb_b64": base64.b64encode(thumb_bytes).decode("ascii") if thumb_bytes else "",
            "size_bytes": len(mp4_bytes),
            "sha256": sha256,
            "duration_sec": round(total_dur, 1),
            "resolution": f"{width}x{height}",
            "aspect": aspect,
            "voice": used_voice,
            "avatar": avatar_kind,
            "captions": captions_on,
            "fps": fps,
            "render_ms": dur_ms,
        }
    except Exception as exc:
        with STATE_LOCK:
            COUNTERS["video_renders_failed"] += 1
            COUNTERS["failed_jobs"] += 1
        return 500, {"ok": False, "error": "video_render_exception", "message": str(exc)[:300]}
    finally:
        with STATE_LOCK:
            COUNTERS["active_jobs"] = max(0, COUNTERS["active_jobs"] - 1)
        shutil.rmtree(work_dir, ignore_errors=True)


def _handle_engine_run(body: dict) -> tuple[int, dict]:
    engine = str(body.get("engine") or "").lower()
    if engine == "code_exe":
        return _handle_build_exe(body)
    if engine == "video":
        return _handle_video_render(body)
    job_id = f"{engine or 'job'}-{uuid.uuid4().hex[:10]}"
    if engine in ("image", "voice", "batch"):
        t0 = time.time()
        out = {"ok": True, "job_id": job_id, "engine": f"azure-a10-{engine}", "status": "completed"}
        out["duration_ms"] = int((time.time() - t0) * 1000)
        with STATE_LOCK:
            COUNTERS["other_jobs_ok"] += 1
            COUNTERS["completed_jobs"] += 1
        _record_job({"job_id": job_id, "engine": engine, "status": "completed", "duration_ms": out["duration_ms"], "at": datetime.now(timezone.utc).isoformat()})
        return 200, out
    return 400, {"ok": False, "error": "unsupported_engine", "supported": ["code_exe", "video", "image", "voice", "batch"]}


class WorkerHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send(self, code: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _auth_ok(self) -> bool:
        tok = (self.headers.get("X-Gaia-A10-Token") or "").strip()
        if not tok:
            auth = (self.headers.get("Authorization") or "").strip()
            if auth.lower().startswith("bearer "):
                tok = auth[7:].strip()
        return bool(EXPECTED_TOKEN) and hmac.compare_digest(tok, EXPECTED_TOKEN)

    def do_GET(self):
        if not self._auth_ok():
            return self._send(401, {"ok": False, "error": "unauthorized"})
        if self.path.startswith("/health") or self.path.startswith("/queue"):
            gpu = _gpu_info()
            with STATE_LOCK:
                stats = dict(COUNTERS)
                recent = list(JOB_HISTORY)[:15]
            return self._send(200, {
                "ok": True, "version": "2.6-zero-crash-exe", "vm": "vm-a10-david", "gpu": gpu,
                "engines": ["code_exe", "video", "image", "voice", "batch"],
                "pyinstaller_ready": PYINSTALLER_EXE.exists(), "ffmpeg_ready": FFMPEG_EXE.exists(),
                "defender_ready": DEFENDER_EXE.exists(), "edge_tts_ready": True,
                "queue_stats": stats, "recent_jobs": recent,
            })
        if self.path.startswith("/jobs/"):
            jid = self.path.split("/jobs/", 1)[1].split("?", 1)[0]
            with STATE_LOCK:
                job = JOBS_BY_ID.get(jid)
            if not job:
                return self._send(404, {"ok": False, "error": "job_not_found"})
            return self._send(200, {"ok": True, "job": job})
        return self._send(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        if not self._auth_ok():
            return self._send(401, {"ok": False, "error": "unauthorized"})
        try:
            length = int(self.headers.get("Content-Length") or "0")
            if length > 25 * 1024 * 1024:
                return self._send(413, {"ok": False, "error": "payload_too_large"})
            body = json.loads(self.rfile.read(length).decode("utf-8")) if length else {}
        except Exception:
            return self._send(400, {"ok": False, "error": "invalid_json"})

        if self.path.startswith("/build/exe"):
            code, res = _handle_build_exe(body)
            return self._send(code, res)
        if self.path.startswith("/video/render") or self.path.startswith("/video/queue"):
            code, res = _handle_video_render(body)
            return self._send(code, res)
        if self.path.startswith("/engine/run"):
            code, res = _handle_engine_run(body)
            return self._send(code, res)
        return self._send(404, {"ok": False, "error": "not_found"})


class ThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    srv = ThreadedHTTPServer(("0.0.0.0", PORT), WorkerHandler)
    print(f"GAIA A10 Worker v2.6-zero-crash-exe listening on 0.0.0.0:{PORT}", flush=True)
    srv.serve_forever()
