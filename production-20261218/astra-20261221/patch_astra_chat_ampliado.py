#!/usr/bin/env python3
"""Chat Astra ampliado 2026-12-22 (ordem David 03:15): camera ao vivo,
botao executavel Windows/Mobile/macOS e ferramentas no chat (video, imagem,
jogo/programa/documento) reusando runner/worker Azure A10, cotas e ledger
existentes. Falha de servico nao consome cota (runner)."""
import pathlib, base64, sys

APP = pathlib.Path("/opt/pandora-one/current/app.py")
INDEX = pathlib.Path("/opt/pandora-one/ui-v1/index.html")
TOOLS_JS = pathlib.Path("/opt/pandora-one/ui-v1/astra-tools.js")

s = APP.read_text(encoding="utf-8")
if "/v1/astra/camera" not in s:
    anchor = '            if self.path == "/v1/openhands/run":'
    assert anchor in s, "anchor openhands/run"
    block = '''            if self.path in ("/v1/astra/camera", "/v1/astra/tool"):
                _role = str(c.get("role") or "").lower()
                _plan = "studio" if _role == "admin" else str(c.get("plan") or "free").lower()
                _uid = str(c.get("email") or c.get("sub") or c.get("id") or "pandora-user")
                _lang = "en" if str(obj.get("lang") or "").lower().startswith("en") else "pt"
                if self.path == "/v1/astra/camera":
                    _img = str(obj.get("image_base64") or "")
                    _q = str(obj.get("prompt") or "").strip()[:2000]
                    if not _img or len(_img) > 8000000 or not _q:
                        return self.send_json(400, {"success": False, "error": "camera_invalid",
                            "message": "Imagem da camera ou pergunta invalida. / Invalid camera image or question."})
                    _mime = str(obj.get("mime") or "image/jpeg")
                    if _mime not in ("image/jpeg", "image/png", "image/webp"):
                        _mime = "image/jpeg"
                    _msgs = [
                        {"role": "system", "content": ASTRA_SYSTEM + (
                            " O usuario abriu a camera ao vivo e enviou um frame do ambiente. "
                            "Descreva o que ve, interaja com o ambiente e responda a pergunta de forma util e direta."
                            if _lang == "pt" else
                            " The user opened the live camera and sent a frame of the environment. "
                            "Describe what you see, interact with the environment and answer helpfully and directly.")},
                        {"role": "user", "content": [
                            {"type": "input_text", "text": _q},
                            {"type": "input_image", "image_url": "data:" + _mime + ";base64," + _img}]}]
                    try:
                        _ans, _usage = _astra_chat(_msgs, 700, c.get("sub"), plan=_plan)
                    except Exception as _e:
                        if "quota" in str(_e).lower():
                            return self.send_json(429, {"success": False, "error": "quota_exceeded", "message": str(_e)[:300]})
                        logging.exception("astra_camera_failed")
                        return self.send_json(503, {"success": False, "error": "astra_camera_unavailable",
                            "message": "Astra nao conseguiu ver a camera agora; tente de novo. / Astra could not see the camera now; try again."})
                    return self.send_json(200, {"success": True, "answer": _ans, "usage": _usage,
                                                "engine": "gpt-6.3-astra-camera"})
                # /v1/astra/tool
                _kind = str(obj.get("kind") or "").lower()
                _prompt = str(obj.get("prompt") or "").strip()
                _plat = str(obj.get("platform") or "windows").lower()
                if _kind not in ("video", "image", "program", "executable") or not 5 <= len(_prompt) <= 12000:
                    return self.send_json(400, {"success": False, "error": "tool_invalid",
                        "message": "Descreva o que gerar (5 a 12000 caracteres). / Describe what to generate (5 to 12000 characters)."})
                import sys as _sys
                if "/opt/gaia-developer" not in _sys.path:
                    _sys.path.insert(0, "/opt/gaia-developer")
                import openhands_runner as _ohr
                try:
                    if _kind == "video":
                        _rec = _ohr.start_video_project(_uid, _plan, {
                            "prompt": _prompt, "aspect": "9:16", "avatar": "female",
                            "voice_lang": _lang, "captions": True, "style": "executive"})
                        _msg = ("Video sendo gerado na Azure A10; acompanhe o progresso e veja em Meus Projetos."
                                if _lang == "pt" else "Video rendering on Azure A10; track progress in My Projects.")
                    elif _kind == "image":
                        _rec = _ohr.start_image_project(_uid, _plan, _prompt[:1200])
                        _msg = ("Imagem sendo gerada na GPU Azure A10; veja em Meus Projetos."
                                if _lang == "pt" else "Image generating on the Azure A10 GPU; see My Projects.")
                    else:
                        import re as _re
                        _slug = _re.sub(r"[^a-z0-9]+", "-", _prompt.lower())[:40].strip("-") or "astra-app"
                        _build_exe = (_kind == "executable" and _plat == "windows") or _kind == "program"
                        _full = _prompt
                        if _kind == "executable" and _plat == "mobile":
                            _build_exe = False
                            _full = (_prompt + "\\n\\nEntregue um app mobile instalavel como PWA completo: index.html, "
                                     "manifest.webmanifest, sw.js, icone e README com instrucoes de instalacao no Android/iOS "
                                     "e de empacotamento APK. Sem senha, sem login padrao. Interface em portugues, pronta para uso.")
                            _msg = ("App mobile (PWA instalavel) sendo gerado; ZIP em Meus Projetos. "
                                    "APK assinado de loja exige conta/assinatura do desenvolvedor — nao fingimos binario de loja."
                                    if _lang == "pt" else "Mobile app (installable PWA) generating; ZIP in My Projects. "
                                    "A signed store APK requires a developer account/signature.")
                        elif _kind == "executable" and _plat == "macos":
                            _build_exe = False
                            _full = (_prompt + "\\n\\nEntregue um app macOS: estrutura Nome.app/Contents/MacOS com script executavel, "
                                     "Info.plist, codigo-fonte e README de instalacao. Sem senha. Pronto para abrir no Mac apos permitir "
                                     "app de desenvolvedor nao identificado.")
                            _msg = ("App macOS (.app) sendo gerado; ZIP em Meus Projetos. "
                                    "Assinatura/notarizacao Apple exige conta Apple Developer — nao fingimos assinatura."
                                    if _lang == "pt" else "macOS app (.app) generating; ZIP in My Projects. "
                                    "Apple signing/notarization requires an Apple Developer account.")
                        else:
                            _msg = ("Programa sendo gerado pelo Astra e compilado .exe na Azure A10; veja em Meus Projetos."
                                    if _lang == "pt" else "Program generating with Astra and compiling .exe on Azure A10; see My Projects.")
                        _rec = _ohr.start_task("astra-" + _slug, _full,
                                               ["python3", "-m", "unittest", "discover", "-v"],
                                               user_id=_uid, plan=_plan, build_exe=_build_exe)
                except Exception as _e:
                    if "quota" in str(_e).lower():
                        return self.send_json(429, {"success": False, "error": "quota_exceeded", "message": str(_e)[:300]})
                    logging.exception("astra_tool_failed kind=%s", _kind)
                    return self.send_json(503, {"success": False, "error": "astra_tool_unavailable",
                        "message": "Ferramenta indisponivel agora e sua cota nao foi consumida; tente de novo. / "
                                   "Tool unavailable now and your quota was not consumed; try again."})
                return self.send_json(202, {"success": True, "run_id": _rec.get("run_id"),
                                            "kind": _kind, "platform": _plat, "message": _msg})

'''
    APP.write_text(s.replace(anchor, block + anchor, 1), encoding="utf-8")
    print("patch: app astra camera/tool")

# frontend astra-tools.js (conteudo embutido pelo deploy em /tmp)
src = pathlib.Path("/tmp/astra-tools.js")
if src.exists():
    TOOLS_JS.write_bytes(src.read_bytes())
    print("patch: astra-tools.js", TOOLS_JS.stat().st_size)
idx = INDEX.read_text(encoding="utf-8")
if "astra-tools.js" not in idx:
    tag = '<script src="astra-tools.js?v=20261222" defer></script>'
    if "</body>" in idx:
        idx = idx.replace("</body>", tag + "</body>", 1)
    else:
        idx += tag
    INDEX.write_text(idx, encoding="utf-8")
    print("patch: index script tag")
print("PATCH_ASTRA_CHAT_AMPLIADO_OK")
