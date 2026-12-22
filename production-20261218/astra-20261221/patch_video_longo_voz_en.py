#!/usr/bin/env python3
"""2026-12-22: roteiro longo de video + voz EN.

1. Video: teto de 800 chars gerava 400 prompt_invalid generico ("falha ao
   gerar o programa"). Agora aceita ate 12.000 chars; o Astra diretor ja
   estrutura/resume em etapas (spoken 25-45 palavras + storyboard). Erro so
   p/ vazio/curto/gigante, com causa e proximo passo PT/EN falando de VIDEO.
2. Cota video: conta tarefa concluida (task_completed), falha nao consome
   (task_failed_refunded + quota_refunded), igual imagem/OpenHands.
3. Voz EN: frontend manda lang, app.py repassa, voice_server escolhe
   af_heart/en-us (EN) e pf_dora/pt-br (PT).
"""
import pathlib

APP = pathlib.Path("/opt/pandora-one/current/app.py")
RUN = pathlib.Path("/opt/gaia-developer/openhands_runner.py")
UI_JS = pathlib.Path("/opt/pandora-one/ui-v1/app.js")
OH_JS = pathlib.Path("/opt/pandora-one/ui-v1/openhands-ui.js")

# ---- app.py: limite roteiro + mensagem video + lang TTS ----
s = APP.read_text(encoding="utf-8")
old = """                if len(prompt) < 5 or len(prompt) > 800:
                    return self.send_json(400, {"success": False, "error": "prompt_invalid"})"""
new = """                if len(prompt) < 5 or len(prompt) > 12000:
                    return self.send_json(400, {"success": False, "error": "video_script_invalid",
                        "message": "Roteiro do video invalido: informe de 5 a 12000 caracteres. Roteiros longos sao aceitos e o diretor Astra resume em cenas; se passar de 12000, divida em dois videos. / Invalid video script: use 5 to 12000 characters; long scripts are accepted and summarized into scenes by the Astra director."})"""
assert old in s or "video_script_invalid" in s, "video limit anchor missing"
if old in s:
    s = s.replace(old, new, 1)

old = """                if obj.get("voice"):
                    _tts_req["voice"] = str(obj.get("voice"))[:32]"""
new = """                if obj.get("voice"):
                    _tts_req["voice"] = str(obj.get("voice"))[:32]
                _tts_lang = str(obj.get("lang") or obj.get("language") or "").lower()
                if _tts_lang.startswith("en"):
                    _tts_req["lang"] = "en"
                elif _tts_lang.startswith("pt"):
                    _tts_req["lang"] = "pt\""""
# fix accidental escape above
new = new.replace('_tts_req["lang"] = "pt\\""', '_tts_req["lang"] = "pt"')
assert old in s or '_tts_req["lang"]' in s, "tts anchor missing"
if old in s:
    s = s.replace(old, new, 1)
APP.write_text(s, encoding="utf-8")

# ---- runner: prompt_full longo, spoken fallback curto, cota em sucesso ----
r = RUN.read_text(encoding="utf-8")
r = r.replace('"prompt_full": prompt[:900],', '"prompt_full": prompt[:12000],', 1)
old = """    router._log(user_id, norm_plan, "video_a10", "azure-a10-24q", "video-avatar", 0, 0, 0.0, "ok")

    prompt = str(params.get("prompt") or "").strip()"""
new = """    router._log(user_id, norm_plan, "video_a10", "azure-a10-24q", "video-avatar", 0, 0, 0.0, "ok_step")

    prompt = str(params.get("prompt") or "").strip()"""
assert old in r or '"ok_step")\n\n    prompt = str(params.get("prompt")' in r, "video quota anchor missing"
if old in r:
    r = r.replace(old, new, 1)

# spoken fallback: nunca narrar roteiro gigante inteiro
old = """            except Exception:
                spoken = prompt

        ws = _workspace_for_run(rec)"""
new = """            except Exception:
                spoken = " ".join(prompt.split()[:60])

        if len(spoken.split()) > 90:
            spoken = " ".join(spoken.split()[:90])
        ws = _workspace_for_run(rec)"""
assert old in r or "spoken.split()[:90]" in r, "spoken fallback anchor missing"
if old in r:
    r = r.replace(old, new, 1)

# sucesso: task_completed antes do _save_run final do video
old = """            "engine": str(resp.get("engine") or "azure-a10-avatar-tts-ffmpeg"),
        }
        _save_run(rec)
    except Exception as exc:
        rec["stage"] = "failed"
        rec["status"] = "failed"
        rec["error"] = str(exc)[:260]"""
new = """            "engine": str(resp.get("engine") or "azure-a10-avatar-tts-ffmpeg"),
            "avatar_engine": resp.get("avatar_engine") or "",
            "neural_metrics": resp.get("neural_metrics") or {},
        }
        router._log(params.get("user_id") or "video", rec.get("plan") or "pro",
                    "video_a10", "azure-a10-24q", "video-avatar", 0, 0, 0.0, "task_completed")
        rec["quota_after"] = _quota_snapshot(params.get("user_id") or "video", rec.get("plan") or "pro")
        _save_run(rec)
    except Exception as exc:
        rec["stage"] = "failed"
        rec["status"] = "failed"
        rec["quota_refunded"] = True
        try:
            router._log(params.get("user_id") or "video", rec.get("plan") or "pro",
                        "video_a10", "azure-a10-24q", "video-avatar", 0, 0, 0.0, "task_failed_refunded")
            rec["quota_after"] = _quota_snapshot(params.get("user_id") or "video", rec.get("plan") or "pro")
        except Exception:
            pass
        rec["error"] = ("Falha ao gerar o video (cota nao consumida): " + str(exc))[:260]"""
assert old in r or "task_failed_refunded" in r, "video success/fail anchor missing"
if old in r:
    r = r.replace(old, new, 1)

# falha de render (code != 200) tambem estorna
old = """            rec["video_info"]["error"] = rec["error"]
            _save_run(rec)
            return"""
if old in r and "render falhou" not in r:
    r = r.replace(old, """            rec["video_info"]["error"] = rec["error"]
            rec["quota_refunded"] = True
            try:
                router._log(params.get("user_id") or "video", rec.get("plan") or "pro",
                            "video_a10", "azure-a10-24q", "video-avatar", 0, 0, 0.0, "task_failed_refunded")
                rec["quota_after"] = _quota_snapshot(params.get("user_id") or "video", rec.get("plan") or "pro")
            except Exception:
                pass
            _save_run(rec)
            return""", 1)
RUN.write_text(r, encoding="utf-8")

# ---- UI voz: lang ----
u = UI_JS.read_text(encoding="utf-8")
if "gaiaTtsLang" not in u:
    u = u.replace(
        "    async function fetchTtsPromise(sentence) {",
        "    function gaiaTtsLang() { try { return localStorage.getItem('gaia-lang-v1') === 'en' ? 'en' : 'pt'; } catch (_) { return 'pt'; } }\n"
        "    async function fetchTtsPromise(sentence) {", 1)
u = u.replace('body: JSON.stringify({ text: clean, format: "mp3" }),',
              'body: JSON.stringify({ text: clean, format: "mp3", lang: gaiaTtsLang() }),', 1)
u = u.replace('body: JSON.stringify({text: clean.slice(0, !identity || identity.role === "guest" ? 450 : 900), format: "mp3"})',
              'body: JSON.stringify({text: clean.slice(0, !identity || identity.role === "guest" ? 450 : 900), format: "mp3", lang: gaiaTtsLang()})', 1)
u = u.replace('utterance.lang = "pt-BR";',
              'utterance.lang = gaiaTtsLang() === "en" ? "en-US" : "pt-BR";', 1)
assert "lang: gaiaTtsLang()" in u, "ui tts lang missing"
UI_JS.write_text(u, encoding="utf-8")

# ---- UI OpenHands: erro de video fala de video ----
o = OH_JS.read_text(encoding="utf-8")
if "video_script_invalid" not in o:
    o = o.replace(
        "      if (d.message) return T('Erro (', 'Error (') + code + '): ' + d.message;",
        "      if (err === 'video_script_invalid' || err === 'prompt_invalid') return d.message || T('Roteiro do vídeo inválido: use de 5 a 12000 caracteres. Roteiros longos são aceitos e resumidos em cenas pelo diretor Astra.', 'Invalid video script: use 5 to 12000 characters. Long scripts are accepted and summarized into scenes by the Astra director.');\n"
        "      if (d.message) return T('Erro (', 'Error (') + code + '): ' + d.message;", 1)
assert "video_script_invalid" in o, "oh video error missing"
OH_JS.write_text(o, encoding="utf-8")
print("PATCH_VIDEO_LONGO_VOZ_EN_OK")
