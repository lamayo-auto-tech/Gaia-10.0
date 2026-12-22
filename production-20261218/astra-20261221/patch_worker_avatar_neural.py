#!/usr/bin/env python3
"""Worker A10: avatar neural Wav2Lip+GAN CUDA no motor de video (2026-12-22).

Substitui o avatar desenhado PIL/numpy por retrato fotorrealista com lip sync
neural na GPU quando o modelo esta disponivel em F:\\GaiaModels\\Wav2Lip.
Fallback honesto: se o neural falhar, volta ao desenho PIL e rotula no retorno
(avatar_engine). Health expoe avatar_neural_ready.
"""
from pathlib import Path

W = Path(r"C:\GaiaA10Worker\worker_v2.py")
s = W.read_text(encoding="utf-8")

if "_neural_avatar_frames" not in s:
    helper = '''

# ===== Avatar neural Wav2Lip+GAN CUDA (2026-12-22) =====
import sys as _sys_neural
if r"F:\\GaiaModels\\Wav2Lip" not in _sys_neural.path:
    _sys_neural.path.insert(0, r"F:\\GaiaModels\\Wav2Lip")


def _neural_avatar_frames(speech_wav, avatar_kind, custom_img, fps, work_dir):
    """Retorna (frames_pil, metrics) ou (None, erro). Retrato customizado do
    usuario tem prioridade; senao apresentador(a) padrao gerado por SDXL."""
    try:
        import neural_avatar
        if not neural_avatar.available():
            return None, {"error": "neural_model_missing"}
        if custom_img is not None:
            portrait = work_dir / "neural_portrait.png"
            custom_img.save(portrait)
        else:
            portrait = Path(r"F:\\GaiaModels\\Wav2Lip") / (
                "presenter_female.png" if avatar_kind == "female" else "presenter_male.png")
        if not portrait.exists():
            return None, {"error": "portrait_missing"}
        wav16 = work_dir / "speech16k.wav"
        subprocess.run([str(FFMPEG_EXE), "-y", "-i", str(speech_wav),
                        "-ar", "16000", "-ac", "1", str(wav16)],
                       capture_output=True, check=True, timeout=60)
        frames, metrics = neural_avatar.animate(str(portrait), str(wav16), fps)
        return [Image.fromarray(f) for f in frames], metrics
    except Exception as exc:
        return None, {"error": str(exc)[:240]}

'''
    anchor = "def _handle_video_render"
    assert anchor in s
    s = s.replace(anchor, helper + "\n" + anchor, 1)

# Gerar frames neurais antes do loop de frames
old = "        ff_proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)"
new = """        neural_frames, neural_metrics = _neural_avatar_frames(
            speech_wav, avatar_kind, custom_img, fps, work_dir)
        avatar_engine = "wav2lip-gan-cuda-a10" if neural_frames else "pil-drawn-fallback"
        ff_proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)"""
assert old in s or "neural_frames, neural_metrics" in s
if old in s:
    s = s.replace(old, new, 1)

# Colar painel neural no lugar do desenho PIL
old2 = "            _draw_presenter_avatar(frame_img, av_cx, av_cy, av_scale, avatar_kind, mouth, blink, t_sec, custom_img=custom_img)"
new2 = """            if neural_frames:
                nf = neural_frames[min(i, len(neural_frames) - 1)]
                panel_h = int(height * (0.62 if is_vert else 0.78))
                panel_w = int(panel_h * nf.width / nf.height)
                panel = nf.resize((panel_w, panel_h))
                px = av_cx - panel_w // 2
                py = int(av_cy - panel_h * 0.42)
                frame_img.paste(panel, (px, py))
            else:
                _draw_presenter_avatar(frame_img, av_cx, av_cy, av_scale, avatar_kind, mouth, blink, t_sec, custom_img=custom_img)"""
assert old2 in s or "neural_frames[min(i" in s
if old2 in s:
    s = s.replace(old2, new2, 1)

# Retorno expoe motor do avatar e metricas GPU
if '"avatar_engine"' not in s:
    s = s.replace('"engine": "azure-a10-avatar-tts-ffmpeg",',
                  '"engine": "azure-a10-avatar-tts-ffmpeg", "avatar_engine": avatar_engine, "neural_metrics": neural_metrics,', 1)

# Health expoe prontidao neural
if '"avatar_neural_ready"' not in s:
    s = s.replace('"video_encoder": _ENCODER_NAME,',
                  '"video_encoder": _ENCODER_NAME, "avatar_neural_ready": Path(r"F:\\GaiaModels\\Wav2Lip\\wav2lip_gan.pth").exists(),', 1)

W.write_text(s, encoding="utf-8")
print("PATCH_WORKER_AVATAR_NEURAL_OK")
