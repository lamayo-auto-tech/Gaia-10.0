#!/usr/bin/env python3
"""ui9: camera inline no composer tool-button, rotas publicas, mobile sem
tela vazia/tabelas cortadas/zoom, identidade Astra com ferramentas."""
import pathlib, re, shutil, subprocess, time
IDX = pathlib.Path('/opt/pandora-one/ui-v1/index.html')
APP = pathlib.Path('/opt/pandora-one/current/app.py')
bak = pathlib.Path(f"/root/backup-ui9-{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}")
bak.mkdir(parents=True, exist_ok=True)
for p in (IDX, APP):
    shutil.copy2(p, bak / p.name)
s = IDX.read_text(encoding='utf-8')
# rotas inline
s = s.replace('"/v1/astra/tool"', '"/api/pandora-one/astra/tool"')
s = s.replace('"/v1/astra/camera"', '"/api/pandora-one/astra/camera"')
s = s.replace('"/v1/openhands/runs?run_id="', '"/api/pandora-one/openhands/runs?run_id="')
s = s.replace("fetch('/v1/astra/tool'", "fetch('/api/pandora-one/astra/tool'")
# barra nao escondida; so camera
s = s.replace('#astra-tools-bar{display:none!important}#astra-cam-btn{display:inline-flex!important}',
              '#astra-tools-bar{display:inline-flex!important;align-items:center}#astra-exe-btn,#astra-exe-plat{display:none!important}')
# mount inline: so camera tool-button
s = re.sub(r"bar\.innerHTML = '<button type=\"button\" id=\"astra-cam-btn\">.*?</select>';",
           "bar.innerHTML = '<button type=\"button\" id=\"astra-cam-btn\" class=\"tool-button\" title=\"Câmera\" aria-label=\"Câmera\">📷 ' + t(\"cam\") + '</button>';",
           s, flags=re.S)
s = s.replace('existing.dataset.wired="1"; document.getElementById("astra-cam-btn").onclick=openCam; document.getElementById("astra-exe-btn").onclick=function(){var input=document.getElementById("prompt-input");var prompt=(input&&input.value.trim())||"";if(!prompt){bubble(lang()==="en"?"Describe the program first, then tap Executable.":"Descreva o programa primeiro, depois toque em Executável.");return;} runTool("executable",prompt,{platform:document.getElementById("astra-exe-plat").value});}; return;',
              'existing.dataset.wired="1"; var _cb=document.getElementById("astra-cam-btn"); if(_cb){_cb.className="tool-button"; _cb.onclick=openCam;} var _eb=document.getElementById("astra-exe-btn"); if(_eb)_eb.remove(); var _ep=document.getElementById("astra-exe-plat"); if(_ep)_ep.remove(); return;')
s = re.sub(r"document\.getElementById\(\"astra-exe-btn\"\)\.onclick = function \(\) \{.*?\n    \};", "", s, flags=re.S)
# intencao executavel textual no chat
s = s.replace('kind = "program";', 'kind = /(execut[aá]vel|\\.exe|apk|\\.app)/.test(low) ? "executable" : "program";')
# CSS mobile raiz
css = ('<style id="ui9-mobile-css">'
 'html,body{overflow-x:hidden!important;max-width:100vw}'
 '#conversation table,.oh-card table,.message table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border-collapse:collapse}'
 '#conversation img,#conversation video,.message img{max-width:100%!important;height:auto}'
 '#conversation pre,#conversation code{max-width:100%;overflow-x:auto;white-space:pre-wrap;overflow-wrap:anywhere}'
 '@media(max-width:760px){body{font-size:15px}.composer{width:100%!important;padding:4px 8px 10px!important}'
 '.composer-box{border-radius:14px!important}.composer-bottom{flex-wrap:wrap!important;gap:6px!important}'
 '.composer-hint{flex-basis:100%!important;order:5}.tool-button{min-height:40px!important}'
 '#conversation{padding:10px 8px 140px!important}.message{max-width:96%!important;overflow-wrap:anywhere}'
 'table{font-size:12.5px}th,td{padding:6px 8px!important;white-space:nowrap}}'
 '</style>')
s = re.sub(r'<style id="ui9-mobile-css">.*?</style>', '', s, flags=re.S)
s = s.replace('</head>', css + '</head>', 1)
s = s.replace('20261222ui8', '20261222ui9')
IDX.write_text(s, encoding='utf-8')

# identidade Astra no backend
a = APP.read_text(encoding='utf-8')
ident = ('Voce e o GPT-6.3 Astra, o modelo Astra da OpenAI rodando via Azure dentro da Gaia Nemesis/Pandora One. '
         'Nunca negue ser o Astra. Voce TEM ferramentas reais ligadas: gerar imagem, video com avatar, '
         'programa/jogo/documento, executavel Windows .exe, APK Android real, .app macOS real, camera ao vivo '
         'e analise de anexos (imagem, video, audio, documento). Quando o usuario pedir uma dessas coisas, '
         'a ferramenta executa; nunca diga que nao tem ferramenta de imagem/video/executavel. ')
if 'Nunca negue ser o Astra' not in a:
    a = re.sub(r'(ASTRA_SYSTEM\s*=\s*\(?\s*")', r'\1' + ident, a, count=1)
    if 'Nunca negue ser o Astra' not in a:
        a = re.sub(r"(ASTRA_SYSTEM\s*=\s*\(?\s*')", r"\1" + ident, a, count=1)
APP.write_text(a, encoding='utf-8')
r = subprocess.run(['python3', '-m', 'py_compile', str(APP)], capture_output=True, text=True)
print('compile', r.returncode, (r.stderr or '')[-500:])
if r.returncode != 0:
    shutil.copy2(bak / 'app.py', APP)
    print('ROLLBACK app.py')
print('ui9', 'ui9-mobile-css' in s, '/api/pandora-one/astra/tool' in s,
      'class="tool-button" title="Câmera"' in s, 'Nunca negue' in a, 'backup', bak)
# onde fica whitelist /api/pandora-one
import os
for root in ('/opt/gaia-public-portal', '/opt/gaia-portal-api', '/opt/gaia-nemisis-central'):
    if os.path.isdir(root):
        print(root, os.listdir(root)[:20])
