#!/usr/bin/env python3
"""Astra multimodal (2026-12-21): imagem via input_image Responses API, audio
anexado transcrito pelo motor de voz existente e entendido pelo Astra, voz ao
vivo com cerebro Astra (mode astra_voice), saida falada pelo TTS existente.
Cota/ledger: 1 chamada Astra por mensagem, como no chat Astra."""
import pathlib

APP = pathlib.Path("/opt/pandora-one/current/app.py")
UI = pathlib.Path("/opt/pandora-one/ui-v1/app.js")
INDEX = pathlib.Path("/opt/pandora-one/ui-v1/index.html")


def sub(path, old, new):
    s = path.read_text(encoding="utf-8")
    if new in s and old not in s:
        print("ja aplicado:", old[:60]); return
    if old not in s:
        raise SystemExit(f"ANCORA NAO ENCONTRADA em {path}: {old[:120]!r}")
    path.write_text(s.replace(old, new, 1), encoding="utf-8")
    print("patch:", path.name, old[:60])


# Helper multimodal logo apos _astra_chat
sub(APP, '''FAST_SYSTEM = (''', '''_ASTRA_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
_ASTRA_AUDIO_EXTS = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".aac"}


def _transcribe_audio_bytes(audio: bytes, mime: str) -> str:
    payload = json.dumps({"audio_base64": base64.b64encode(audio).decode("ascii"),
                          "mime_type": mime}).encode("utf-8")
    req = urllib.request.Request("http://127.0.0.1:18743/transcribe", data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=110) as r:
        data = json.load(r)
    return str(data.get("text") or data.get("transcript") or "").strip()


def _astra_attachment_parts(identity, attachment_ids):
    """Imagem -> input_image (Astra ve de verdade). Audio -> transcricao do motor
    de voz existente como input_text rotulado. Retorna lista de parts Responses API."""
    parts = []
    if not attachment_ids:
        return parts
    ids = []
    for v in list(attachment_ids)[:5]:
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
        path = Path(row["storage_path"])
        if not path.is_file():
            continue
        if ext in _ASTRA_IMAGE_EXTS and path.stat().st_size <= 6_000_000:
            mime = str(row["mime_type"] or "image/png")
            b64 = base64.b64encode(path.read_bytes()).decode("ascii")
            parts.append({"type": "input_image",
                          "image_url": f"data:{mime};base64,{b64}"})
        elif ext in _ASTRA_AUDIO_EXTS and path.stat().st_size <= 8_000_000:
            mime = {".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4",
                    ".ogg": "audio/ogg", ".webm": "audio/webm", ".aac": "audio/aac"}[ext]
            try:
                transcript = _transcribe_audio_bytes(path.read_bytes(), mime)
            except Exception as exc:
                transcript = f"[transcricao indisponivel: {type(exc).__name__}]"
            parts.append({"type": "input_text",
                          "text": f"[Audio anexado {row['filename']}, transcrito pelo motor de voz Gaia]: {transcript}"})
    return parts


FAST_SYSTEM = (''')

# mode astra_voice aceito nos normalizadores
s = APP.read_text(encoding="utf-8")
s = s.replace('in ("voice","astra")', 'in ("voice","astra","astra_voice")')
APP.write_text(s, encoding="utf-8")
print("patch: astra_voice normalizers")

# chat_stream recebe attachment_ids
sub(APP, """    has_attachments=False,
    has_project=False,""",
    """    has_attachments=False,
    has_project=False,
    attachment_ids=None,""")
sub(APP, """            has_attachments=has_attach,
            has_project=has_proj,""",
    """            has_attachments=has_attach,
            has_project=has_proj,
            attachment_ids=attachment_ids,""")
sub(APP, """                        has_attachments=bool(obj.get("attachment_ids")),
                        has_project=bool(obj.get("project_id")),""",
    """                        has_attachments=bool(obj.get("attachment_ids")),
                        has_project=bool(obj.get("project_id")),
                        attachment_ids=obj.get("attachment_ids"),""")

# Cerebro Astra tambem no modo voz; imagem/audio entram como parts
sub(APP, """    _astra_done = False
    if mode == "astra":
        try:
            _astra_plan = "studio" if is_admin else str(c.get("plan") or "free").lower()
            _astra_messages = [{"role": "system", "content": ASTRA_SYSTEM}] + messages[1:]""",
    """    _astra_done = False
    if mode in ("astra", "astra_voice"):
        try:
            _astra_plan = "studio" if is_admin else str(c.get("plan") or "free").lower()
            _astra_system = ASTRA_SYSTEM + (
                " O usuario esta falando por voz e ouvira sua resposta falada: responda curto, "
                "natural e direto, sem markdown, listas longas ou emojis." if mode == "astra_voice" else "")
            _astra_messages = [{"role": "system", "content": _astra_system}] + messages[1:]
            _parts = _astra_attachment_parts(c, attachment_ids)
            if _parts:
                _last = dict(_astra_messages[-1])
                _last["content"] = [{"type": "input_text", "text": str(_last.get("content") or "")}] + _parts
                _astra_messages[-1] = _last""")

# Frontend: voz ao vivo no modulo Astra usa cerebro Astra
sub(UI, 'mode:(speakResponse?"voice":(submittedModule==="Astra"?"astra":"chat"))',
    'mode:(submittedModule==="Astra"?(speakResponse?"astra_voice":"astra"):(speakResponse?"voice":"chat"))')

print("PATCH_MULTIMODAL_OK")
