#!/usr/bin/env python3
"""Worker A10: NVENC de verdade + motor de imagem FLUX na GPU + metricas CPU/RAM/GPU.

Auditoria 2026-12-21: video usava libx264 (CPU) e avatar PIL/numpy (CPU), GPU 0%.
FFmpeg 9.1 exige driver NVIDIA 610+ p/ NVENC API 13.1; driver suportado pela
extensao Azure nesta familia e 596.86 (NVENC API 13.0). Solucao: FFmpeg 7.1.1
oficial (gyan.dev) lado a lado, compativel com o driver suportado, h264_nvenc
com fallback automatico libx264. Imagem: FLUX.1-schnell (Apache-2.0) bf16 CUDA
com cpu_offload nos 880 GiB RAM, fila serializada na GPU, metricas nvidia-smi.
"""
import pathlib

W = pathlib.Path(r"C:\GaiaA10Worker\worker_v2.py")
s = W.read_text(encoding="utf-8")

# FFmpeg compativel com NVENC do driver suportado + selecao de encoder
old = 'FFMPEG_EXE = Path(r"C:\\Tools\\ffmpeg\\bin\\ffmpeg.exe")'
new = '''FFMPEG_EXE = Path(r"C:\\Tools\\ffmpeg\\bin\\ffmpeg.exe")
_FFMPEG711 = Path(r"F:\\GaiaCache\\ffmpeg711\\ffmpeg-7.1.1-essentials_build\\bin\\ffmpeg.exe")
if _FFMPEG711.exists():
    FFMPEG_EXE = _FFMPEG711


def _video_encoder_args():
    """h264_nvenc (GPU) se o FFmpeg+driver suportarem; senao libx264 (CPU)."""
    try:
        import subprocess as _sp
        probe = _sp.run(
            [str(FFMPEG_EXE), "-y", "-f", "lavfi", "-i",
             "testsrc2=size=320x320:rate=10:duration=1",
             "-c:v", "h264_nvenc", "-pix_fmt", "yuv420p", "-f", "null", "-"],
            capture_output=True, timeout=60)
        if probe.returncode == 0:
            return (["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "21",
                     "-pix_fmt", "yuv420p"], "h264_nvenc")
    except Exception:
        pass
    return (["-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
             "-pix_fmt", "yuv420p"], "libx264")


_ENCODER_ARGS, _ENCODER_NAME = _video_encoder_args()'''
assert old in s or "_video_encoder_args" in s
if old in s:
    s = s.replace(old, new, 1)

old2 = '''            "-i", str(mixed_audio),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
            "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", "-shortest",'''
new2 = '''            "-i", str(mixed_audio),
            *_ENCODER_ARGS,
            "-c:a", "copy", "-movflags", "+faststart", "-shortest",'''
assert old2 in s or "_ENCODER_ARGS" in s
if old2 in s:
    s = s.replace(old2, new2, 1)

# Motor de imagem FLUX + metricas, antes do handler HTTP
if "_flux_generate" not in s:
    flux = '''

# ===== Motor de imagem FLUX.1-schnell na GPU A10 (2026-12-21) =====
import threading as _threading
_FLUX_LOCK = _threading.Lock()
_FLUX_PIPE = None


def _gpu_metrics():
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=utilization.gpu,utilization.encoder,memory.used,memory.total,driver_version",
             "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=15).stdout.strip()
        parts = [p.strip() for p in out.split(",")]
        return {"gpu_util_pct": int(parts[0]), "encoder_util_pct": int(parts[1]),
                "vram_used_mib": int(parts[2]), "vram_total_mib": int(parts[3]),
                "driver": parts[4]}
    except Exception as exc:
        return {"error": str(exc)[:120]}


def _sys_metrics():
    try:
        import ctypes
        class _MS(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
        ms = _MS(); ms.dwLength = ctypes.sizeof(_MS)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(ms))
        return {"cpu_count": os.cpu_count(),
                "ram_total_gib": round(ms.ullTotalPhys / 1073741824, 1),
                "ram_used_gib": round((ms.ullTotalPhys - ms.ullAvailPhys) / 1073741824, 1)}
    except Exception as exc:
        return {"cpu_count": os.cpu_count(), "error": str(exc)[:120]}


def _flux_pipe():
    global _FLUX_PIPE
    if _FLUX_PIPE is None:
        import torch
        from diffusers import FluxPipeline
        pipe = FluxPipeline.from_pretrained(
            r"F:\\GaiaModels\\FLUX.1-schnell", torch_dtype=torch.bfloat16)
        pipe.enable_model_cpu_offload()
        _FLUX_PIPE = pipe
    return _FLUX_PIPE


def _flux_generate(body):
    import time as _time
    prompt = str(body.get("prompt") or "").strip()[:1200]
    if len(prompt) < 8:
        return 400, {"ok": False, "error": "prompt_invalid"}
    width = int(body.get("width") or 1024)
    height = int(body.get("height") or 1024)
    width = max(512, min(1536, width // 16 * 16))
    height = max(512, min(1536, height // 16 * 16))
    steps = max(1, min(8, int(body.get("steps") or 4)))
    with _FLUX_LOCK:
        t0 = _time.time()
        before = _gpu_metrics()
        pipe = _flux_pipe()
        load_s = round(_time.time() - t0, 2)
        samples = []
        stop = _threading.Event()
        def _sample():
            while not stop.is_set():
                samples.append(_gpu_metrics())
                stop.wait(0.5)
        th = _threading.Thread(target=_sample, daemon=True); th.start()
        t1 = _time.time()
        image = pipe(prompt, width=width, height=height,
                     num_inference_steps=steps, guidance_scale=0.0).images[0]
        gen_s = round(_time.time() - t1, 2)
        stop.set(); th.join(timeout=2)
        buf = io.BytesIO(); image.save(buf, format="PNG")
        peak_util = max([x.get("gpu_util_pct", 0) for x in samples] or [0])
        peak_vram = max([x.get("vram_used_mib", 0) for x in samples] or [0])
        return 200, {
            "ok": True, "engine": "flux.1-schnell-cuda-a10",
            "image_b64": base64.b64encode(buf.getvalue()).decode("ascii"),
            "mime_type": "image/png", "width": width, "height": height,
            "steps": steps, "load_s": load_s, "gen_s": gen_s,
            "gpu_before": before, "gpu_peak_util_pct": peak_util,
            "vram_peak_mib": peak_vram, "sys": _sys_metrics(),
        }

'''
    anchor = "class WorkerHandler"
    assert anchor in s
    s = s.replace(anchor, flux + "\n" + anchor, 1)

# Rotas /image/flux e /metrics no do_POST / do_GET
if "/image/flux" not in s:
    old3 = '''        if self.path.startswith("/build/exe"):'''
    new3 = '''        if self.path.startswith("/image/flux"):
            code, resp = _flux_generate(body)
            return self._send(code, resp)
        if self.path.startswith("/build/exe"):'''
    assert old3 in s
    s = s.replace(old3, new3, 1)

# Health expoe encoder e metricas
if '"video_encoder"' not in s:
    s = s.replace('"edge_tts_ready": True,',
                  '"edge_tts_ready": True, "video_encoder": _ENCODER_NAME, "gpu": _gpu_metrics(), "sys": _sys_metrics(),', 1)

W.write_text(s, encoding="utf-8")
print("PATCH_WORKER_GPU_OK")
