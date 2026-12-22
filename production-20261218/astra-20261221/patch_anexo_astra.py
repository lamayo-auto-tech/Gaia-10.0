#!/usr/bin/env python3
"""Anexo no chat Astra 2026-12-22: video (frames+transcricao), imagem, audio
e documento analisados de verdade; limites maiores. Causa da recusa generica:
_astra_attachment_parts so tratava imagem/audio e ignorava video/documento,
entao o Astra nao recebia o anexo."""
import pathlib, re

APP = pathlib.Path("/opt/pandora-one/current/app.py")
s = APP.read_text(encoding="utf-8")

NEW_FN = '''_ASTRA_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
_ASTRA_AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".aac"}
_ASTRA_VIDEO_EXTS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
_ASTRA_DOC_EXTS = {".txt", ".md", ".csv", ".json", ".log", ".pdf", ".docx", ".xlsx", ".pptx"}


def _video_frames_and_transcript(path):
    """Frames (ate 6) via ffmpeg + transcricao do audio do video."""
    import subprocess, tempfile
    parts = []
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        try:
            dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                  "-of", "csv=p=0", str(path)], capture_output=True, text=True, timeout=30)
            total = float((dur.stdout or "0").strip() or 0)
        except Exception:
            total = 0
        stamps = [0.5] if total <= 2 else [total * f for f in (0.05, 0.25, 0.45, 0.65, 0.85, 0.97)]
        for i, ts in enumerate(stamps):
            out = td / f"frame{i}.jpg"
            r = subprocess.run(["ffmpeg", "-y", "-ss", str(ts), "-i", str(path), "-frames:v", "1",
                                "-vf", "scale=768:-2", "-q:v", "5", str(out)],
                               capture_output=True, timeout=60)
            if r.returncode == 0 and out.exists() and out.stat().st_size > 1000:
                b64 = base64.b64encode(out.read_bytes()).decode("ascii")
                parts.append({"type": "input_image", "image_url": f"data:image/jpeg;base64,{b64}"})
        wav = td / "audio.wav"
        r = subprocess.run(["ffmpeg", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000",
                            "-t", "600", str(wav)], capture_output=True, timeout=120)
        transcript = ""
        if r.returncode == 0 and wav.exists() and wav.stat().st_size > 4000:
            try:
                transcript = _transcribe_audio_bytes(wav.read_bytes(), "audio/wav")
            except Exception as exc:
                transcript = f"[transcricao indisponivel: {type(exc).__name__}]"
        parts.append({"type": "input_text", "text":
                      f"[Video anexado: {len(parts)} frames extraidos em ordem cronologica"
                      + (f", duracao {total:.0f}s" if total else "")
                      + f". Transcricao do audio: {transcript or '(sem fala detectada)'}]"})
    return parts


def _doc_text(path, ext):
    try:
        if ext in (".txt", ".md", ".csv", ".json", ".log"):
            return path.read_text(encoding="utf-8", errors="ignore")[:30000]
        if ext == ".pdf":
            import subprocess
            r = subprocess.run(["pdftotext", "-layout", str(path), "-"],
                               capture_output=True, text=True, timeout=60)
            return (r.stdout or "")[:30000]
        if ext in (".docx", ".xlsx", ".pptx"):
            import zipfile
            texts = []
            with zipfile.ZipFile(path) as z:
                for name in z.namelist():
                    if name.endswith(".xml") and ("document" in name or "slide" in name or "sharedStrings" in name):
                        xml = z.read(name).decode("utf-8", errors="ignore")
                        texts.append(__import__("re").sub(r"<[^>]+>", " ", xml))
            return " ".join(texts)[:30000]
    except Exception as exc:
        return f"[extracao indisponivel: {type(exc).__name__}]"
    return ""


def _astra_attachment_parts(identity, attachment_ids):
    """Imagem/camera -> input_image. Video -> frames+transcricao. Audio ->
    transcricao. Documento -> texto extraido. Nada e ignorado em silencio."""
    parts = []
    if not attachment_ids:
        return parts
    ids = []
    for v in list(attachment_ids)[:10]:
        try:
            ids.append(str(uuid.UUID(str(v))))
        except Exception:
            continue
    if not ids:
        return parts
    placeholders = ",".join("?" for _ in ids)
    with db() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT filename,mime_type,storage_path,extension FROM chat_files "
            "WHERE tenant=? AND uid=? AND file_id IN (" + placeholders + ")",
            (identity["tenant"], identity["sub"], *ids)).fetchall()
    for row in rows:
        ext = str(row["extension"] or "").lower()
        if not ext and "." in str(row["filename"] or ""):
            ext = "." + str(row["filename"]).rsplit(".", 1)[-1].lower()
        path = Path(row["storage_path"])
        if not path.is_file():
            parts.append({"type": "input_text", "text": f"[Anexo {row['filename']} nao encontrado no servidor]"})
            continue
        size = path.stat().st_size
        if ext in _ASTRA_VIDEO_EXTS and size <= 500_000_000:
            parts.extend(_video_frames_and_transcript(path))
        elif ext in _ASTRA_IMAGE_EXTS and size <= 25_000_000:
            mime = str(row["mime_type"] or "image/png")
            b64 = base64.b64encode(path.read_bytes()).decode("ascii")
            parts.append({"type": "input_image", "image_url": f"data:{mime};base64,{b64}"})
        elif ext in _ASTRA_AUDIO_EXTS and size <= 100_000_000:
            mime = {".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4",
                    ".ogg": "audio/ogg", ".webm": "audio/webm", ".aac": "audio/aac"}[ext]
            try:
                transcript = _transcribe_audio_bytes(path.read_bytes(), mime)
            except Exception as exc:
                transcript = f"[transcricao indisponivel: {type(exc).__name__}]"
            parts.append({"type": "input_text",
                          "text": f"[Audio anexado {row['filename']}, transcrito]: {transcript}"})
        elif ext in _ASTRA_DOC_EXTS and size <= 100_000_000:
            parts.append({"type": "input_text",
                          "text": f"[Documento anexado {row['filename']}]: " + _doc_text(path, ext)})
        else:
            parts.append({"type": "input_text",
                          "text": f"[Anexo {row['filename']} ({ext}, {size} bytes) recebido; formato sem extracao automatica]"})
    if parts:
        parts.insert(0, {"type": "input_text", "text":
                         "O usuario anexou arquivo(s) analisados abaixo (frames/transcricao/texto reais). "
                         "Analise o conteudo de verdade; nunca diga que nao consegue acessar anexos."})
    return parts


'''
pat = re.compile(r'_ASTRA_IMAGE_EXTS = .*?\n\n\n(?=FAST_SYSTEM)', re.S)
if pat.search(s):
    s = pat.sub(NEW_FN, s, count=1)
    print("patch: attachment parts video/doc")
else:
    raise SystemExit("ANCORA attachment parts nao encontrada")

# limites de upload maiores: padroes comuns em linhas de anexo/upload
for old, new in [
    ("5 * 1024 * 1024", "200 * 1024 * 1024"), ("10 * 1024 * 1024", "200 * 1024 * 1024"),
    ("20 * 1024 * 1024", "200 * 1024 * 1024"), ("25 * 1024 * 1024", "200 * 1024 * 1024"),
    ("5_000_000", "200_000_000"), ("10_000_000", "200_000_000"),
    ("20_000_000", "200_000_000"), ("25_000_000", "200_000_000"),
    ("5242880", "209715200"), ("10485760", "209715200"),
    ("20971520", "209715200"), ("26214400", "209715200"),
]:
    lines = s.split("\n"); changed = 0
    for i, ln in enumerate(lines):
        if old in ln and any(k in ln.lower() for k in ("attach", "upload", "file", "size", "max", "limit", "content-length", "body")):
            lines[i] = ln.replace(old, new); changed += 1
    if changed:
        s = "\n".join(lines); print("patch: limite", old, changed)
APP.write_text(s, encoding="utf-8")

UI = pathlib.Path("/opt/pandora-one/ui-v1/app.js")
u = UI.read_text(encoding="utf-8")
for old, new in [("5 * 1024 * 1024", "200 * 1024 * 1024"), ("10 * 1024 * 1024", "200 * 1024 * 1024"),
                 ("20 * 1024 * 1024", "200 * 1024 * 1024"), ("25 * 1024 * 1024", "200 * 1024 * 1024"),
                 ("5242880", "209715200"), ("10485760", "209715200"), ("20971520", "209715200")]:
    if old in u:
        u = u.replace(old, new); print("patch ui limite", old)
# accept do input de arquivo: liberar video/audio/documento
u = re.sub(r'accept="[^"]*"', 'accept="image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.docx,.xlsx,.pptx"', u)
UI.write_text(u, encoding="utf-8")
idx = pathlib.Path("/opt/pandora-one/ui-v1/index.html")
h = idx.read_text(encoding="utf-8")
h2 = re.sub(r'accept="[^"]*"', 'accept="image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.docx,.xlsx,.pptx"', h)
if h2 != h:
    idx.write_text(h2, encoding="utf-8"); print("patch index accept")
print("PATCH_ANEXO_ASTRA_OK")
