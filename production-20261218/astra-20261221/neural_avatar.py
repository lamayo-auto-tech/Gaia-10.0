"""Avatar neural Wav2Lip+GAN CUDA (A10) - Gaia 2026-12-22.

Anima a boca de um retrato a partir do audio (lip sync neural), substituindo
o avatar desenhado PIL/numpy. Modelo e codigo em F: permanente.
"""
import os
import sys
import subprocess
import threading
import time

BASE = r"F:\GaiaModels\Wav2Lip"
CODE = os.path.join(BASE, "code")
CKPT = os.path.join(BASE, "wav2lip_gan.pth")
_MODEL = None
_LOCK = threading.Lock()


def available():
    return os.path.exists(CKPT) and os.path.exists(os.path.join(CODE, "models", "wav2lip.py"))


def _load_model():
    global _MODEL
    if _MODEL is not None:
        return _MODEL
    if CODE not in sys.path:
        sys.path.insert(0, CODE)
    import torch
    from models import Wav2Lip
    model = Wav2Lip()
    ckpt = torch.load(CKPT, map_location="cuda", weights_only=False)
    state = ckpt["state_dict"] if isinstance(ckpt, dict) and "state_dict" in ckpt else ckpt
    model.load_state_dict({k.replace("module.", ""): v for k, v in state.items()})
    model = model.cuda().eval()
    _MODEL = model
    return model


def _face_box(img_rgb):
    import cv2
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    faces = []
    try:
        cascade = cv2.CascadeClassifier(
            os.path.join(os.path.dirname(cv2.__file__), "data", "haarcascade_frontalface_default.xml"))
        faces = cascade.detectMultiScale(gray, 1.1, 5, minSize=(80, 80))
    except Exception:
        faces = []
    h, w = gray.shape
    if len(faces) == 0:
        # retrato centrado: caixa proporcional padrao
        return int(w * 0.22), int(h * 0.08), int(w * 0.78), int(h * 0.52)
    x, y, fw, fh = max(faces, key=lambda f: f[2] * f[3])
    pad_x, pad_top, pad_bot = int(fw * 0.25), int(fh * 0.35), int(fh * 0.45)
    return (max(0, x - pad_x), max(0, y - pad_top),
            min(w, x + fw + pad_x), min(h, y + fh + pad_bot))


def _gpu_sample():
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=utilization.gpu,memory.used",
             "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=10).stdout.strip()
        u, m = [p.strip() for p in out.split(",")]
        return int(u), int(m)
    except Exception:
        return 0, 0


def animate(portrait_path, audio_wav, fps=25):
    """Retorna (frames_rgb_list, metrics). Frames = retrato com boca animada."""
    import cv2
    import numpy as np
    import torch
    if CODE not in sys.path:
        sys.path.insert(0, CODE)
    # librosa novo exige keyword-only; codigo Wav2Lip chama posicional.
    import librosa as _librosa
    _orig_mel = _librosa.filters.mel
    if not getattr(_orig_mel, "_gaia_kw", False):
        def _mel_kw(sr=None, n_fft=None, **kw):
            return _orig_mel(sr=sr, n_fft=n_fft, **kw)
        _mel_kw._gaia_kw = True
        _librosa.filters.mel = _mel_kw
    import audio as wav_audio

    with _LOCK:
        t0 = time.time()
        model = _load_model()
        img = cv2.cvtColor(cv2.imread(portrait_path), cv2.COLOR_BGR2RGB)
        x1, y1, x2, y2 = _face_box(img)
        face = img[y1:y2, x1:x2]
        face96 = cv2.resize(face, (96, 96))

        wav = wav_audio.load_wav(audio_wav, 16000)
        mel = wav_audio.melspectrogram(wav)
        mel_chunks = []
        mel_step = 16
        fps_mel = 80.0 / fps
        i = 0
        while True:
            start = int(i * fps_mel)
            if start + mel_step > mel.shape[1]:
                mel_chunks.append(mel[:, mel.shape[1] - mel_step:])
                break
            mel_chunks.append(mel[:, start:start + mel_step])
            i += 1

        masked = face96.copy()
        masked[48:] = 0
        img_batch_base = np.concatenate([masked, face96], axis=2) / 255.0
        img_batch_base = np.transpose(img_batch_base, (2, 0, 1))

        samples, stop = [], threading.Event()

        def _sample():
            while not stop.is_set():
                samples.append(_gpu_sample())
                stop.wait(0.3)

        th = threading.Thread(target=_sample, daemon=True)
        th.start()
        frames = []
        batch = 64
        with torch.no_grad():
            for b in range(0, len(mel_chunks), batch):
                chunk = mel_chunks[b:b + batch]
                mel_t = torch.FloatTensor(np.array(chunk)).unsqueeze(1).cuda()
                img_t = torch.FloatTensor(
                    np.tile(img_batch_base, (len(chunk), 1, 1, 1))).cuda()
                pred = model(mel_t, img_t)
                pred = (pred.cpu().numpy().transpose(0, 2, 3, 1) * 255).astype(np.uint8)
                for p in pred:
                    frame = img.copy()
                    frame[y1:y2, x1:x2] = cv2.resize(p, (x2 - x1, y2 - y1))
                    frames.append(frame)
        stop.set()
        th.join(timeout=2)
        metrics = {
            "engine": "wav2lip-gan-cuda-a10",
            "frames": len(frames),
            "fps": fps,
            "face_box": [x1, y1, x2, y2],
            "gpu_peak_util_pct": max([s[0] for s in samples] or [0]),
            "vram_peak_mib": max([s[1] for s in samples] or [0]),
            "animate_s": round(time.time() - t0, 2),
            "device": torch.cuda.get_device_name(0),
        }
        return frames, metrics


if __name__ == "__main__":
    import json
    frames, metrics = animate(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 25)
    print(json.dumps(metrics))
