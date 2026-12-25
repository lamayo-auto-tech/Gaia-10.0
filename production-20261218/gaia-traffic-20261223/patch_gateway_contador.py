#!/usr/bin/env python3
"""Gateway: contador com identidade real atras da Lambda (2026-12-25,
ordem David). Fail-open total: qualquer erro aqui nunca derruba pagina.
- _traffic_hit recebe IP original (X-Forwarded-For repassado pela
  Lambda) em vez do IP da Lambda; UA/Referer ja vinham dos headers.
- GET com UA de navegador NAO conta server-side: quem conta o humano
  e o beacon JS (prova de navegador real), sem duplicar.
- Googlebot/robos/monitor/sem-UA contam server-side e o servico
  classifica (googlebot/bot/internal/unknown).
Nao altera pagina/visual/cadastro/pagamento/dominio."""
import pathlib, sys
G = pathlib.Path(sys.argv[1] if len(sys.argv) > 1
                 else "/opt/gaia-public-portal/gateway.py")
t = G.read_text(encoding="utf-8")
old = """        if method == 'GET':
            _traffic_hit(path.path, path.query, str(self.client_address[0]), self.headers.get('User-Agent',''), self.headers.get('Referer',''))"""
new = """        if method == 'GET':
            # Contador 2026-12-25 (David): identidade real via Lambda
            # (UA/XFF/Referer); fail-open, nunca derruba a pagina.
            try:
                _tua = self.headers.get('User-Agent', '') or ''
                _tip = str(self.client_address[0])
                _txff = (self.headers.get('X-Forwarded-For', '') or '').split(',')[0].strip()
                if _txff:
                    try:
                        _tip = str(ipaddress.ip_address(_txff))
                    except ValueError:
                        pass
                _is_browser = bool(re.search(
                    r'mozilla/5\\.0.*(chrome|chromium|safari|firefox|edg|opr|vivaldi|brave|arc|samsungbrowser|crios|fxios)',
                    _tua, re.I)) and not re.search(
                    r'bot|crawl|spider|headless|lighthouse|preview', _tua, re.I)
                if not _is_browser:
                    _traffic_hit(path.path, path.query, _tip, _tua,
                                 self.headers.get('Referer', ''))
            except Exception:
                pass"""
if "Contador 2026-12-25 (David)" in t:
    print("gateway contador patch: already-applied")
elif old in t:
    G.write_text(t.replace(old, new, 1), encoding="utf-8")
    print("gateway contador patch: applied")
else:
    raise SystemExit("trecho _traffic_hit nao encontrado")
