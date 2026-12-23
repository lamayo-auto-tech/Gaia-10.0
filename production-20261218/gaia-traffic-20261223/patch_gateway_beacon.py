#!/usr/bin/env python3
"""Patch idempotente do gateway: rota do beacon do contador (2026-12-23).
- STATIC += /gaia-traffic-beacon.js (servido da fonte do portal)
- POST /api/public/traffic-beacon: valida e repassa SO ao contador
  local 127.0.0.1:8097 (sem IP; fingerprint hash do navegador).
  Rota publica sem auth e sem estado alem do contador: isenta do
  check de Origin (a Lambda pode remover o header), com rate-limit.
- Contagem server-side GET desligada p/ nao duplicar: o beacon do
  navegador e a fonte (humano/bot pelo UA real do payload).
Sem overlay, sem alterar aparencia/precos/pagamentos/dominios."""
import pathlib, sys
G = pathlib.Path("/opt/gaia-public-portal/gateway.py")
t = G.read_text(encoding="utf-8")
changed = []
def rep(old, new, label):
    global t
    if new.split("\n")[0].strip() in t and label != "origin":
        return
    if old not in t:
        raise SystemExit(f"trecho nao encontrado: {label}")
    t = t.replace(old, new, 1); changed.append(label)

rep("    '/gaia-experience.js', '/gaia-home-i18n-20261215.js',",
    "    '/gaia-traffic-beacon.js',\n    '/gaia-experience.js', '/gaia-home-i18n-20261215.js',",
    "static-beacon")
rep("    '/api/public/contato', '/api/admin/agent-run',",
    "    '/api/public/contato', '/api/public/traffic-beacon', '/api/admin/agent-run',",
    "post-route")
# Origin: isentar so a rota do beacon
old_origin = """        if method == 'POST' and origin not in PUBLIC_ORIGINS:
            return self.fail(403)"""
new_origin = """        if method == 'POST' and origin not in PUBLIC_ORIGINS and path.path != '/api/public/traffic-beacon':
            return self.fail(403)"""
if "traffic-beacon" not in t.split("if method == 'POST' and origin")[1][:200]:
    rep(old_origin, new_origin, "origin")
# Interceptar apos parse do body/limiter, antes do upstream
anchor = "        if path.path == '/':\n            upstream_port = 18082"
handler = '''        if method == 'POST' and path.path == '/api/public/traffic-beacon':
            # Beacon do contador: repassa whitelist ao servico local.
            try:
                _b = data.get('beacon') if isinstance(data.get('beacon'), dict) else {}
                _payload = {
                    'path': str(data.get('path') or '')[:80],
                    'ua': str(data.get('ua') or '')[:512],
                    'ip': '',
                    'referrer': str(data.get('referrer') or '')[:512],
                    'utm_source': str(data.get('utm_source') or '')[:60],
                    'campaign': str(data.get('campaign') or '')[:60],
                    'lang': 'en' if data.get('lang') == 'en' else 'pt',
                    'device': 'mobile' if data.get('device') == 'mobile' else 'desktop',
                    'beacon': {'fingerprint': str(_b.get('fingerprint') or '')[:128],
                               'webdriver': bool(_b.get('webdriver'))},
                }
                _raw = json.dumps(_payload).encode()
                _c = http.client.HTTPConnection('127.0.0.1', 8097, timeout=2)
                _c.request('POST', '/hit', body=_raw,
                           headers={'Content-Type': 'application/json',
                                    'Content-Length': str(len(_raw))})
                _c.getresponse().read(); _c.close()
            except Exception:
                pass
            self.send_response(204)
            self.send_header('Content-Length', '0')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Connection', 'close')
            self.end_headers()
            return

'''
if "Beacon do contador: repassa" not in t:
    rep(anchor, handler + anchor, "handler")
# Sem duplicar: beacon e a fonte; server-side GET nao conta mais
old_hit = """            if method == 'GET' and r.status == 200:
                _traffic_hit(path.path, path.query, _fwd_ip,
                             self.headers.get('User-Agent', ''),
                             self.headers.get('Referer', ''))"""
new_hit = """            # Beacon 2026-12-23: contagem pelo navegador (humano/bot
            # pelo UA real); server-side desligado p/ nao duplicar."""
if "server-side desligado" not in t:
    rep(old_hit, new_hit, "no-double-count")
if changed:
    G.write_text(t, encoding="utf-8")
print("gateway beacon patch:", ",".join(changed) or "already-applied")
