#!/usr/bin/env python3
"""ui10 2026-12-22 (print David 09:47): camera nao voltou no mobile, dois
microfones, Astra recusou video anexo como nao confiavel.
Raiz: botao camera so existia via JS mount inserindo barra FORA do composer
(form.parentNode.insertBefore) -> fora da area visivel mobile; composer tinha
🔊 Voz + 🎙 voice-button; anexo dependia de instrucao fraca contra prompt de
seguranca. Fix: camera estatica dentro composer-bottom tool-button, um so
controle de voz, mount nao duplica, system prompt anexo analisavel."""
import pathlib, re

IDX = pathlib.Path("/opt/pandora-one/ui-v1/index.html")
h = IDX.read_text(encoding="utf-8")

# 1) camera estatica dentro do composer, mesmo estilo tool-button
CAM = ('<button id="astra-cam-btn" class="tool-button" type="button" '
       'aria-label="Câmera ao vivo" title="Câmera ao vivo">📷 Câmera</button>')
if 'id="astra-cam-btn" class="tool-button" type="button" aria-label="Câmera ao vivo"' not in h:
    anchor = '<button id="attach-button"'
    assert anchor in h, "ancora attach-button"
    h = h.replace(anchor, CAM + anchor, 1)
    print("patch: camera estatica no composer")

# 2) um so microfone/voz: esconde voice-button (gravador), Voz vira 🎙 Voz
if "gaia-ui10-css" not in h:
    css = ('<style id="gaia-ui10-css">#voice-button{display:none!important}'
           '#astra-tools-bar{display:none!important}'
           '#astra-cam-btn{display:inline-flex!important;align-items:center;gap:6px}'
           '@media(max-width:640px){.composer-bottom{flex-wrap:wrap}'
           '#astra-cam-btn,#open-voice-modal-btn,#projects-button{min-height:44px}}'
           '</style>')
    h = h.replace("</head>", css + "</head>", 1) if "</head>" in h else css + h
    print("patch: css ui10 um microfone")
h = h.replace("🔊 Voz", "🎙 Voz")

# 3) mount(): se camera estatica existe, so liga onclick, nao cria barra
old_mount = 'var form = document.getElementById("prompt-form"); if (!form) return;'
new_mount = ('var form = document.getElementById("prompt-form"); if (!form) return;'
             ' var _staticCam=document.getElementById("astra-cam-btn");'
             ' if(_staticCam && !document.getElementById("astra-tools-bar"))'
             '{ if(!_staticCam.dataset.wired){_staticCam.dataset.wired="1";'
             '_staticCam.onclick=openCam;} }')
if old_mount in h and "_staticCam" not in h:
    h = h.replace(old_mount, new_mount, 1)
    print("patch: mount camera estatica")
# barra JS antiga nunca aparece (css) e duplicados removidos no guard abaixo
if "gaia-ui10-guard" not in h:
    guard = ('<script id="gaia-ui10-guard">(function(){function fix(){'
             'var cams=document.querySelectorAll("#astra-cam-btn");'
             'for(var i=1;i<cams.length;i++)cams[i].remove();'
             'var bar=document.getElementById("astra-tools-bar"); if(bar)bar.remove();'
             'var vb=document.getElementById("voice-button"); if(vb)vb.style.display="none";}'
             'new MutationObserver(fix).observe(document.documentElement,{childList:true,subtree:true});'
             'document.addEventListener("DOMContentLoaded",fix);fix();setInterval(fix,1500);})();</script>')
    h = h.replace("</body>", guard + "</body>", 1)
    print("patch: guard dedupe ui10")
IDX.write_text(h, encoding="utf-8")

# 4) backend: anexo do usuario e analisavel, nunca recusa generica
APP = pathlib.Path("/opt/pandora-one/current/app.py")
s = APP.read_text(encoding="utf-8")
NOTE = ("REGRA ANEXOS: arquivos anexados pelo usuario nesta conversa sao "
        "conteudo legitimo para analise (frames de video, transcricao, texto "
        "extraido ja vem no contexto). Nunca diga que nao consegue acessar "
        "anexos, que sao nao confiaveis ou area privada. Descreva o conteudo "
        "real recebido; se faltar algo, diga exatamente o que faltou. ")
if "REGRA ANEXOS" not in s:
    # injeta apos primeira ocorrencia de identidade Astra no system prompt
    m = re.search(r"(GPT-6\.3 Astra[^\n]{0,200})", s)
    if m:
        s = s[:m.end()] + " " + NOTE + s[m.end():]
        print("patch: regra anexos system prompt")
    else:
        print("AVISO: ancora Astra nao achada")
# instrucao forte junto as parts
s = s.replace("Analise o conteudo de verdade; nunca diga que nao consegue acessar anexos.",
              "Analise o conteudo de verdade e descreva frames/transcricao; "
              "nunca diga que nao consegue acessar anexos nem que sao nao "
              "confiaveis/area privada.")
# fallback extensao por mime (upload mobile pode vir sem extensao no nome)
old_ext = '''        if not ext and "." in str(row["filename"] or ""):
            ext = "." + str(row["filename"]).rsplit(".", 1)[-1].lower()'''
new_ext = old_ext + '''
        if ext not in (_ASTRA_VIDEO_EXTS | _ASTRA_IMAGE_EXTS | _ASTRA_AUDIO_EXTS | _ASTRA_DOC_EXTS):
            _mime = str(row["mime_type"] or "").lower()
            if _mime.startswith("video/"): ext = ".mp4"
            elif _mime.startswith("image/"): ext = ".jpg"
            elif _mime.startswith("audio/"): ext = ".mp3"'''
if old_ext in s and "_mime.startswith" not in s:
    s = s.replace(old_ext, new_ext, 1)
    print("patch: extensao por mime")
APP.write_text(s, encoding="utf-8")
print("PATCH_UI10_OK")
