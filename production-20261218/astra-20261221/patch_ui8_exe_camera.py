#!/usr/bin/env python3
"""ui8 2026-12-22: rota publica /api/pandora-one/astra/* (nginx whitelist),
seletor executavel compacto premium, erro PT causa/proximo passo, camera de
volta sozinha no composer (sem barra executavel no chat), labels reais
Mobile APK Android / macOS .app."""
import pathlib, re, shutil, subprocess, time

IDX = pathlib.Path('/opt/pandora-one/ui-v1/index.html')
TOOLS = pathlib.Path('/opt/pandora-one/ui-v1/astra-tools.js')
bak = pathlib.Path(f"/root/backup-ui8-{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}")
bak.mkdir(parents=True, exist_ok=True)
for p in (IDX, TOOLS):
    if p.exists():
        shutil.copy2(p, bak / p.name)

s = IDX.read_text(encoding='utf-8')
# --- detalhe OpenHands: rota real + compacto + erro PT + labels reais ---
s = s.replace("fetch('/v1/astra/tool'", "fetch('/api/pandora-one/astra/tool'")
s = s.replace('<option value="mobile">Mobile</option>', '<option value="mobile">Mobile · APK Android</option>')
s = s.replace('<option value="macos">macOS</option>', '<option value="macos">macOS · .app</option>')
s = s.replace("sel.style.cssText='appearance:none;border:1px solid rgba(245,158,11,.55);background:linear-gradient(135deg,rgba(245,158,11,.18),rgba(20,22,29,.94));color:#f8fafc;border-radius:999px;padding:9px 34px 9px 14px;font:600 13px/1.2 system-ui;min-height:40px;max-width:100%;box-shadow:0 8px 24px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.08);cursor:pointer'",
              "sel.style.cssText='appearance:none;-webkit-appearance:none;border:1px solid rgba(245,158,11,.55);background:linear-gradient(135deg,rgba(245,158,11,.18),rgba(20,22,29,.94));color:#f8fafc;border-radius:999px;padding:8px 30px 8px 14px;font:600 13px/1.2 system-ui;height:38px;width:172px;flex:0 0 auto;box-shadow:0 8px 24px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.08);cursor:pointer'")
s = s.replace("btn.style.cssText='appearance:none;border:1px solid rgba(251,191,36,.75);background:linear-gradient(135deg,#f59e0b,#b45309);color:#111827;border-radius:999px;padding:9px 16px;font:700 13px/1.2 system-ui;min-height:40px;max-width:100%;white-space:normal;box-shadow:0 10px 28px rgba(245,158,11,.28),inset 0 1px 0 rgba(255,255,255,.35);cursor:pointer'",
              "btn.style.cssText='appearance:none;border:1px solid rgba(251,191,36,.75);background:linear-gradient(135deg,#f59e0b,#b45309);color:#111827;border-radius:999px;padding:8px 16px;font:700 13px/1.2 system-ui;height:38px;flex:0 0 auto;white-space:nowrap;box-shadow:0 10px 28px rgba(245,158,11,.28),inset 0 1px 0 rgba(255,255,255,.35);cursor:pointer'")
s = s.replace("wrap.style.cssText='display:inline-flex;gap:8px;flex-wrap:wrap;align-items:center;max-width:100%'",
              "wrap.style.cssText='display:inline-flex;gap:8px;flex-wrap:wrap;align-items:center;max-width:100%;vertical-align:middle'")
s = s.replace("if(!r.ok||d.success===false) throw new Error(d.message||d.error||('HTTP '+r.status));",
              "if(!r.ok||d.success===false){var _m=d.message||'';if(!_m){_m=r.status===404?(lang()==='en'?'Route not found on server. Next step: reload the page and try again.':'Rota não encontrada no servidor. Próximo passo: recarregue a página e tente de novo.'):r.status===401?(lang()==='en'?'Session expired. Next step: sign in again.':'Sessão expirada. Próximo passo: entre novamente.'):r.status===429?(lang()==='en'?'Plan limit reached. Next step: wait for reset or upgrade.':'Limite do plano atingido. Próximo passo: aguarde o reset ou faça upgrade.'):(lang()==='en'?'Server error '+r.status+'. Next step: try again in a moment.':'Erro do servidor '+r.status+'. Próximo passo: tente de novo em instantes.');}throw new Error(_m);}")
s = s.replace("status.textContent=(lang()==='en'?'Failed: ':'Falha: ')+e.message;",
              "status.textContent=(lang()==='en'?'Failed: ':'Falha: ')+e.message; status.style.color='#f87171';")
# camera: garantir que CSS antigo nao esconda botao camera (so barra executavel some)
s = s.replace('#astra-tools-bar{display:none!important}',
              '#astra-tools-bar{display:none!important}#astra-cam-btn{display:inline-flex!important}')
s = s.replace('20261222ui7', '20261222ui8')
IDX.write_text(s, encoding='utf-8')

# --- astra-tools.js: rotas publicas reais + so camera no composer ---
if TOOLS.exists():
    t = TOOLS.read_text(encoding='utf-8')
    t = t.replace('"/v1/astra/tool"', '"/api/pandora-one/astra/tool"')
    t = t.replace('"/v1/astra/camera"', '"/api/pandora-one/astra/camera"')
    t = t.replace('"/v1/openhands/runs?run_id="', '"/api/pandora-one/openhands/runs?run_id="')
    # mount: barra vira so camera (executavel fica na tela OpenHands)
    t = re.sub(r"bar\.innerHTML = '<button type=\"button\" id=\"astra-cam-btn\">.*?</select>';",
               "bar.innerHTML = '<button type=\"button\" id=\"astra-cam-btn\" class=\"tool-button\" title=\"' + t(\"cam\") + '\" aria-label=\"' + t(\"cam\") + '\">📷 ' + t(\"cam\") + '</button>';",
               t, flags=re.S)
    t = re.sub(r"document\.getElementById\(\"astra-exe-btn\"\)\.onclick = function \(\) \{.*?\n    \};",
               "", t, flags=re.S)
    t = t.replace('existing.dataset.wired="1"; document.getElementById("astra-cam-btn").onclick=openCam; document.getElementById("astra-exe-btn").onclick=function(){var input=document.getElementById("prompt-input");var prompt=(input&&input.value.trim())||"";if(!prompt){bubble(lang()==="en"?"Describe the program first, then tap Executable.":"Descreva o programa primeiro, depois toque em Executável.");return;} runTool("executable",prompt,{platform:document.getElementById("astra-exe-plat").value});}; return;',
                  'existing.dataset.wired="1"; var _cb=document.getElementById("astra-cam-btn"); if(_cb)_cb.onclick=openCam; var _eb=document.getElementById("astra-exe-btn"); if(_eb)_eb.remove(); var _ep=document.getElementById("astra-exe-plat"); if(_ep)_ep.remove(); return;')
    TOOLS.write_text(t, encoding='utf-8')
    print('tools patched', '/api/pandora-one/astra/tool' in t, 'astra-exe-btn' in t)

# --- nginx: clonar location openhands para astra ---
import glob
for conf in glob.glob('/etc/nginx/sites-enabled/*') + glob.glob('/etc/nginx/conf.d/*.conf'):
    c = pathlib.Path(conf).read_text(encoding='utf-8', errors='ignore')
    if '/api/pandora-one/openhands' in c and '/api/pandora-one/astra' not in c:
        m = re.search(r'([ \t]*)location\s+[^\{]*\/api\/pandora-one\/openhands[^\{]*\{.*?\n\1\}', c, flags=re.S)
        if m:
            block = m.group(0).replace('/api/pandora-one/openhands', '/api/pandora-one/astra')
            block = block.replace('/v1/openhands', '/v1/astra')
            shutil.copy2(conf, str(bak / pathlib.Path(conf).name))
            pathlib.Path(conf).write_text(c.replace(m.group(0), m.group(0) + '\n' + block), encoding='utf-8')
            print('nginx cloned', conf)
            print(block[:600])
        else:
            print('nginx location regex miss', conf)
    elif '/api/pandora-one/astra' in c:
        print('nginx astra already', conf)

r = subprocess.run(['nginx', '-t'], capture_output=True, text=True)
print('nginx -t', r.returncode, (r.stderr or '')[-300:])
if r.returncode == 0:
    subprocess.run(['systemctl', 'reload', 'nginx'], capture_output=True, text=True)
    print('nginx reloaded')
print('ui8 done backup', bak, 'route in html', '/api/pandora-one/astra/tool' in s)
