import base64
import io
import json
import logging
import os
import re
import subprocess
import threading
import uuid
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "4")
os.environ.setdefault("ORT_NUM_THREADS", "4")

import numpy as np
from faster_whisper import WhisperModel

MODEL_PATH = Path("/var/lib/pandora-one/models/faster-whisper-small/models--Systran--faster-whisper-small/snapshots/536b0662742c02347bc0e980a01041f333bce120")
KOKORO_MODEL_PATH = "/var/lib/pandora-one/models/kokoro/kokoro-v1.0.onnx"
KOKORO_VOICES_PATH = "/var/lib/pandora-one/models/kokoro/voices-v1.0.bin"
PIPER_MODEL_PATH = "/var/lib/pandora-one/models/piper/pt_BR-faber-medium.onnx"
TMP_PATH = Path("/var/lib/pandora-one/tmp/voice")
MAX_BODY = 2_100_000
MAX_AUDIO = 1_500_000

DEFAULT_KOKORO_VOICE = os.environ.get("PANDORA_TTS_VOICE", "pf_dora")
# Canonical voices only: PT=pf_dora, EN=af_heart (no British voice fallback)
ALLOWED_KOKORO_VOICES = {"pf_dora", "pm_alex", "pm_santa", "af_heart", "am_michael"}

# Independent concurrency lanes: TTS never waits behind STT!
STT_SLOT = threading.BoundedSemaphore(3)
TTS_SLOT = threading.BoundedSemaphore(4)
_TTS_LOCK = threading.Lock()
_PIPER_LOCK = _TTS_LOCK
SLOT = STT_SLOT

ALLOWED_MIMES = {
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/m4a": ".m4a",
    "audio/wav": ".wav",
    "audio/mpeg": ".mp3",
    "audio/aac": ".aac",
}

model = WhisperModel(
    str(MODEL_PATH),
    device="cpu",
    compute_type="int8",
    cpu_threads=4,
    num_workers=3,
)


def _load_kokoro_engine():
    if not (Path(KOKORO_MODEL_PATH).is_file() and Path(KOKORO_VOICES_PATH).is_file()):
        return None
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    so = ort.SessionOptions()
    so.intra_op_num_threads = 8
    so.inter_op_num_threads = 1
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    sess = ort.InferenceSession(KOKORO_MODEL_PATH, sess_options=so, providers=["CPUExecutionProvider"])
    eng = Kokoro.from_session(sess, KOKORO_VOICES_PATH) if hasattr(Kokoro, "from_session") else Kokoro(KOKORO_MODEL_PATH, KOKORO_VOICES_PATH)
    eng.sess = sess
    try:
        eng.create("Olá.", voice=DEFAULT_KOKORO_VOICE, speed=1.02, lang="pt-br")
    except Exception:
        pass
    return eng


def _load_piper_voice():
    try:
        from piper_tts import PiperVoice
    except ImportError:
        from piper import PiperVoice
    return PiperVoice.load(PIPER_MODEL_PATH)


try:
    _kokoro = _load_kokoro_engine()
except Exception:
    logging.exception("kokoro_preload_failed")
    _kokoro = None

try:
    _piper = _load_piper_voice()
except Exception:
    logging.exception("piper_preload_deferred")
    _piper = None


_EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001FAFF"
    "\U00002600-\U000027BF"
    "\U0000FE00-\U0000FE0F"
    "\U0000200D"
    "]+",
    flags=re.UNICODE,
)

_UNITS = (
    "zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
    "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove",
)
_TENS = ("", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa")
_HUNDREDS = ("", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos")


def _under_thousand_ptbr(n: int) -> str:
    if n == 0:
        return "zero"
    if n == 100:
        return "cem"
    parts = []
    c, rem = divmod(n, 100)
    if c:
        parts.append(_HUNDREDS[c])
    if rem:
        if rem < 20:
            parts.append(_UNITS[rem])
        else:
            d, u = divmod(rem, 10)
            parts.append(_TENS[d] if u == 0 else f"{_TENS[d]} e {_UNITS[u]}")
    return " e ".join(parts)


def num_to_ptbr(n: int) -> str:
    if n < 0:
        return "menos " + num_to_ptbr(-n)
    if n < 1000:
        return _under_thousand_ptbr(n)
    if n <= 999_999:
        milhares, resto = divmod(n, 1000)
        pref = "mil" if milhares == 1 else f"{_under_thousand_ptbr(milhares)} mil"
        if resto == 0:
            return pref
        sep = " e " if (resto < 100 or resto % 100 == 0) else ", "
        return pref + sep + _under_thousand_ptbr(resto)
    return str(n)


def _currency_repl(match: re.Match) -> str:
    int_raw = match.group(1).replace(".", "")
    cents_raw = match.group(2)
    try:
        reais = int(int_raw)
    except ValueError:
        return match.group(0)
    reais_txt = num_to_ptbr(reais)
    reais_unit = "real" if reais == 1 else "reais"
    if cents_raw is None:
        return f"{reais_txt} {reais_unit}"
    cents_str = cents_raw.ljust(2, "0")[:2]
    try:
        cents = int(cents_str)
    except ValueError:
        return f"{reais_txt} {reais_unit}"
    if cents == 0:
        return f"{reais_txt} {reais_unit}"
    cents_txt = num_to_ptbr(cents)
    if reais == 0:
        return f"{cents_txt} centavo" if cents == 1 else f"{cents_txt} centavos"
    if cents < 10:
        return f"{reais_txt} {reais_unit} e {cents_txt} " + ("centavo" if cents == 1 else "centavos")
    return f"{reais_txt} {reais_unit} e {cents_txt}"


def _percent_repl(match: re.Match) -> str:
    whole_raw = match.group(1).replace(".", "")
    dec_raw = match.group(2)
    try:
        whole_txt = num_to_ptbr(int(whole_raw))
    except ValueError:
        whole_txt = whole_raw
    if dec_raw is None:
        return f"{whole_txt} por cento"
    try:
        dec_txt = num_to_ptbr(int(dec_raw))
    except ValueError:
        dec_txt = dec_raw
    return f"{whole_txt} vírgula {dec_txt} por cento"


def normalize_ptbr_for_speech(raw: str, limit: int = 900) -> str:
    txt = str(raw or "")
    txt = _EMOJI_RE.sub(" ", txt)
    txt = re.sub(r"https?://\S+", "", txt)
    txt = re.sub(r"\(\s*/[a-zA-Z0-9/_-]*\s*\)", "", txt)
    txt = re.sub(r"[`*_#>\[\]~^|]+", " ", txt)
    txt = re.sub(r"(?m)^\s*(?:[-•]|\d+[.)])\s+", "", txt)

    # Natural pauses for warm conversational breath cadence
    txt = re.sub(r"\s*[—–;:]\s*", ", ", txt)

    # Currency & percentages before unit slashes
    txt = re.sub(r"R\$\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?", _currency_repl, txt)
    txt = re.sub(r"(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?\s*%", _percent_repl, txt)

    # Units & legal citations
    txt = re.sub(r"/m[eê]s\b", " por mês", txt, flags=re.I)
    txt = re.sub(r"/dia\b", " por dia", txt, flags=re.I)
    txt = re.sub(r"/ano\b", " por ano", txt, flags=re.I)
    txt = re.sub(r"\bLC\s*214/2025\b", "Lei Complementar duzentos e quatorze de dois mil e vinte e cinco", txt, flags=re.I)

    # Phonetic brand & tax terminology tuned for pt-br Kokoro/espeak-ng
    txt = re.sub(r"\bGAIA[\s-]+NEMISIS\b", "Gaia Nêmesis", txt, flags=re.I)
    txt = re.sub(r"\bGAIA\s+TAX\b", "Gaia Táx", txt, flags=re.I)
    txt = re.sub(r"\bPandora\s+One\b", "Pandora Uâne", txt, flags=re.I)
    txt = re.sub(r"\bStudio\b", "Estúdio", txt, flags=re.I)
    txt = re.sub(r"\bStarter\b", "Estárter", txt, flags=re.I)
    txt = re.sub(r"\bFree\b", "Frí", txt, flags=re.I)
    txt = re.sub(r"\b(?:PRO|Pro)\b", "Pró", txt)
    txt = re.sub(r"\bplano\s+pro\b", "plano Pró", txt, flags=re.I)
    txt = re.sub(r"\bAntigravity\b", "Antigráviti", txt, flags=re.I)
    txt = re.sub(r"\bDeveloper\s+Core\b", "Devéloper Cór", txt, flags=re.I)
    txt = re.sub(r"\bNF-?e\b", "nota fiscal eletrônica", txt, flags=re.I)
    txt = re.sub(r"\bDANFSe\b", "dânfse", txt, flags=re.I)
    txt = re.sub(r"\bCBS\s*/\s*IBS\s*/\s*IS\b", "C B S, I B S e Imposto Seletivo", txt, flags=re.I)
    txt = re.sub(r"\bCBS\s*/\s*IBS\b", "C B S e I B S", txt, flags=re.I)
    txt = re.sub(r"\bPIS\s*/\s*COFINS\b", "PIS e COFINS", txt, flags=re.I)
    txt = re.sub(r"\bICMS\s*/\s*ISS\b", "I C M S e I S S", txt, flags=re.I)
    txt = re.sub(r"\bCBS\b", "C B S", txt, flags=re.I)
    txt = re.sub(r"\bIBS\b", "I B S", txt, flags=re.I)
    txt = re.sub(r"\bCNPJs\b", "C N P Js", txt, flags=re.I)
    txt = re.sub(r"\bCNPJ\b", "C N P J", txt, flags=re.I)
    txt = re.sub(r"\bXMLs\b", "X M Eles", txt, flags=re.I)
    txt = re.sub(r"\bXML\b", "X M L", txt, flags=re.I)
    txt = re.sub(r"\bRFB\b", "Receita Federal", txt, flags=re.I)

    txt = re.sub(r"\s+([,.!?…])", r"\1", txt)
    txt = re.sub(r",\s*,+", ",", txt)
    txt = re.sub(r"\s+", " ", txt).strip()

    if len(txt) <= limit:
        return txt
    cut = txt[:limit]
    for sep in (". ", "! ", "? ", ", "):
        idx = cut.rfind(sep)
        if idx >= limit // 2:
            return cut[: idx + 1]
    return cut


def _trim_speech_text(raw: str, limit: int = 900) -> str:
    return normalize_ptbr_for_speech(raw, limit=limit)


def _master_voice_samples(samples: np.ndarray, sample_rate: int) -> bytes:
    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if arr.size == 0:
        return b""
    arr = arr - float(np.mean(arr))
    arr = np.tanh(arr * 1.12) / float(np.tanh(1.12))
    peak = float(np.max(np.abs(arr)))
    if peak > 0.05:
        target = 0.841  # -1.5 dBFS
        arr = arr * min(target / peak, 2.2)
    fade_in = min(int(sample_rate * 0.012), arr.size // 4)
    if fade_in > 0:
        arr[:fade_in] *= np.linspace(0.0, 1.0, fade_in, dtype=np.float32)
    fade_out = min(int(sample_rate * 0.024), arr.size // 4)
    if fade_out > 0:
        arr[-fade_out:] *= np.linspace(1.0, 0.0, fade_out, dtype=np.float32)
    pcm = (np.clip(arr, -0.99, 0.99) * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(sample_rate))
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


def synth(text, audio_format="mp3", voice_name=None, lang=None):  # _gaia_voice_en
    global _kokoro, _piper
    chosen_voice = str(voice_name or DEFAULT_KOKORO_VOICE).strip().lower()
    _en = str(lang or '').lower().startswith('en')
    if _en and chosen_voice not in ('af_heart','am_michael','bf_emma'): chosen_voice='af_heart'
    if chosen_voice not in ALLOWED_KOKORO_VOICES:
        chosen_voice = DEFAULT_KOKORO_VOICE
    wav_bytes = None
    sample_rate = 24000
    with _TTS_LOCK:
        if _kokoro is None:
            try:
                _kokoro = _load_kokoro_engine()
            except Exception:
                logging.exception("kokoro_lazy_load_failed")
        if _kokoro is not None:
            try:
                samples, sr = _kokoro.create(
                    text,
                    voice=chosen_voice,
                    speed=1.02,
                    lang=("en-us" if _en else "pt-br"),
                    sentence_pause=0.22,
                    clause_pause=0.09,
                    trim=True,
                )
                wav_bytes = _master_voice_samples(samples, sr)
                sample_rate = int(sr)
            except Exception:
                logging.exception("kokoro_synth_fallback_piper")
                wav_bytes = None
        if not wav_bytes:
            if _piper is None:
                _piper = _load_piper_voice()
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                _piper.synthesize_wav(text, w)
            wav_bytes = buf.getvalue()
            sample_rate = 22050

    if audio_format == "wav":
        return wav_bytes, "audio/wav"
    try:
        proc = subprocess.run(
            ["/usr/bin/ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "wav", "-i", "pipe:0", "-ac", "1", "-ar", str(sample_rate), "-b:a", "128k", "-f", "mp3", "pipe:1"],
            input=wav_bytes,
            capture_output=True,
            timeout=15,
            check=True,
        )
        if proc.stdout:
            return proc.stdout, "audio/mpeg"
    except Exception:
        logging.warning("ffmpeg_tts_compress_fallback")
    return wav_bytes, "audio/wav"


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

    def do_GET(self):
        if self.path.split("?")[0] != "/health":
            return self.send_json(404, {"error": "not_found"})
        return self.send_json(200, {
            "status": "alive",
            "engine": "faster-whisper",
            "model": "small",
            "device": "cpu",
            "language": "pt/en",
            "tts_engine": f"kokoro-ptbr-{DEFAULT_KOKORO_VOICE}" if _kokoro is not None else "piper",
            "tts_sample_rate": 24000 if _kokoro is not None else 22050,
            "kokoro_preloaded": _kokoro is not None,
            "piper_preloaded": _piper is not None,
        })

    def do_POST(self):
        if self.path.split("?")[0] == "/tts":
            if not TTS_SLOT.acquire(timeout=15):
                return self.send_json(429, {"error": "tts_busy"})
            try:
                size = int(self.headers.get("Content-Length", "0"))
                obj = json.loads(self.rfile.read(size) or b"{}")
                text = normalize_ptbr_for_speech(obj.get("text", ""), limit=900)
                if not text:
                    return self.send_json(400, {"error": "empty_text"})
                fmt = "wav" if str(obj.get("format", "")).lower() == "wav" else "mp3"
                voice_name = obj.get("voice")
                audio_bytes, mime_out = synth(text, audio_format=fmt, voice_name=voice_name, lang=(obj.get("lang") or obj.get("language")))
                return self.send_json(200, {
                    "audio_base64": base64.b64encode(audio_bytes).decode(),
                    "mime_type": mime_out,
                    "tts_engine": ("kokoro-enus-af_heart" if str((obj.get("lang") or obj.get("language") or "")).lower().startswith("en") else f"kokoro-ptbr-{DEFAULT_KOKORO_VOICE}") if _kokoro is not None else "piper",
                })
            except Exception:
                logging.exception("tts_failed")
                return self.send_json(503, {"error": "tts_unavailable"})
            finally:
                TTS_SLOT.release()
        if self.path.split("?")[0] != "/transcribe":
            return self.send_json(404, {"error": "not_found"})

        try:
            size = int(self.headers.get("Content-Length", "0"))
        except Exception:
            return self.send_json(400, {"error": "invalid_length"})

        if not 1 <= size <= MAX_BODY:
            return self.send_json(413, {"error": "payload_too_large"})

        try:
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                return self.send_json(400, {"error": "invalid_payload"})

            encoded = body.get("audio_base64")
            mime = str(body.get("mime_type", "audio/webm")).split(";")[0].strip().lower()
            if not isinstance(encoded, str) or not 20 <= len(encoded) <= 2_000_000:
                return self.send_json(400, {"error": "invalid_audio"})
            if mime not in ALLOWED_MIMES:
                return self.send_json(415, {"error": "unsupported_audio_type"})

            audio = base64.b64decode(encoded, validate=True)
            if not 1 <= len(audio) <= MAX_AUDIO:
                return self.send_json(413, {"error": "audio_too_large"})
        except Exception:
            return self.send_json(400, {"error": "invalid_audio_payload"})

        if not STT_SLOT.acquire(timeout=20):
            return self.send_json(429, {"error": "voice_busy"})

        suffix = ALLOWED_MIMES[mime]
        path = TMP_PATH / (str(uuid.uuid4()) + suffix)

        try:
            TMP_PATH.mkdir(parents=True, exist_ok=True)
            path.write_bytes(audio)
            segments, info = model.transcribe(
                str(path),
                language=("en" if "lang=en" in self.path else ("pt" if "lang=pt" in self.path else None)),
                beam_size=1,
                best_of=1,
                vad_filter=True,
                vad_parameters={
                    "threshold": 0.35,
                    "min_speech_duration_ms": 110,
                    "min_silence_duration_ms": 350,
                    "speech_pad_ms": 180,
                },
                condition_on_previous_text=False,
                without_timestamps=True,
            )
            segments = list(segments)
            text = " ".join(segment.text.strip() for segment in segments).strip()

            if not text:
                logging.warning("no_speech_detected duration=%.2f bytes=%s mime=%s", float(info.duration), len(audio), mime)
                return self.send_json(422, {"error": "no_speech_detected"})
            return self.send_json(200, {
                "text": text,
                "language": info.language,
                "duration_seconds": round(float(info.duration), 2),
                "engine": "faster-whisper-small",
            })
        except Exception:
            logging.exception("stt_failed")
            return self.send_json(503, {"error": "transcription_unavailable"})
        finally:
            try:
                path.unlink(missing_ok=True)
            except Exception:
                pass
            STT_SLOT.release()


class FastVoiceHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    FastVoiceHTTPServer(("127.0.0.1", 18743), Handler).serve_forever()
