#!/usr/bin/env python3
"""Patch idempotente do gateway: contador proprio de visitas.

- Libera utm_source/utm_campaign (alem de lang/plan) nas paginas HTML,
  para links de campanha nao retornarem 400.
- Apos resposta 200 GET de pagina contada, dispara hit assincrono
  (thread, timeout curto, erro ignorado) para 127.0.0.1:8097.
  Sem cookie novo, sem alterar HTML/aparencia/precos/pagamentos.
  IP/UA nunca saem do gateway: vai so hash SHA-256 com salt em memoria.
"""
import pathlib
import sys

GATEWAY = pathlib.Path("/opt/gaia-public-portal/gateway.py")

TRAFFIC_BLOCK = '''

# --- Contador proprio de visitas (2026-12-23, igual ao da Shezeni) ---
import secrets as _secrets
_TRAFFIC_SALT = _secrets.token_bytes(32)  # so em memoria; nunca gravado
_TRAFFIC_PATHS = {'/', '/pandora-one', '/pandora-one/', '/cadastro.html',
                  '/cliente.html', '/termos.html', '/privacidade.html'}
_TRAFFIC_BOT_RE = re.compile(
    r"bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|"
    r"telegrambot|discordbot|headless|lighthouse|pingdom|uptimerobot|"
    r"curl/|wget/|python-requests|go-http-client|okhttp|scrapy|semrush|"
    r"ahrefs|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot",
    re.IGNORECASE)
_TRAFFIC_SAFE_RE = re.compile(r"[^a-z0-9._-]+")


def _traffic_clean(value, limit=60):
    v = _TRAFFIC_SAFE_RE.sub("-", (value or "").strip().lower()).strip("-.")
    return v[:limit]


def _traffic_source(referrer, utm_source):
    utm = _traffic_clean(utm_source)
    if utm:
        return utm
    host = (urllib.parse.urlparse(referrer or "").hostname or "").lower()
    if not host:
        return "direct"
    if host in ("gaia.lamayoai.com",):
        return "internal"
    for needle, name in (
            ("google.", "google"), ("bing.", "bing"),
            ("duckduckgo.", "duckduckgo"), ("facebook.", "facebook"),
            ("instagram.", "instagram"), ("threads.", "threads"),
            ("linkedin.", "linkedin"), ("youtube.", "youtube"),
            ("twitter.", "x"), ("x.com", "x"), ("whatsapp.", "whatsapp"),
            ("t.me", "telegram"), ("telegram.", "telegram")):
        if needle in host:
            return name
    return _traffic_clean(host.removeprefix("www.")) or "other"


def _traffic_hit(path, query, client_ip, user_agent, referrer):
    """Hit assincrono; nunca bloqueia nem quebra a resposta."""
    try:
        if path not in _TRAFFIC_PATHS:
            return
        ua = user_agent or ""
        # A Lambda entrega UA/query vazios ao gateway (provado 2026-12-23):
        # sem UA nao da para filtrar bot nem deduplicar visitante; a view
        # conta mesmo assim. Com UA real, bot conhecido nao conta.
        if ua and _TRAFFIC_BOT_RE.search(ua):
            return
        qs = urllib.parse.parse_qs(query or "")
        day = time.strftime("%Y-%m-%d", time.gmtime(time.time() - 3 * 3600))
        payload = {
            "path": path,
            "lang": "en" if qs.get("lang", ["pt"])[0] == "en" else "pt",
            "source": _traffic_source(
                referrer, qs.get("utm_source", [None])[0]),
            "campaign": _traffic_clean(qs.get("utm_campaign", [None])[0]),
            "device": ("mobile" if re.search(
                r"mobi|android|iphone|ipad", ua, re.IGNORECASE)
                else "desktop"),
            # Sem UA/IP real (atras da Lambda) cada view e um visitante
            # indistinguivel: hash unico, visitors == views (declarado).
            "visitor_hash": hashlib.sha256(
                _TRAFFIC_SALT
                + (f"|{day}|{client_ip}|{ua}".encode() if ua
                   else _secrets.token_bytes(16))).hexdigest(),
        }
        raw = json.dumps(payload).encode()

        def _send():
            try:
                conn = http.client.HTTPConnection(
                    "127.0.0.1", 8097, timeout=0.5)
                conn.request("POST", "/hit", body=raw, headers={
                    "Content-Type": "application/json",
                    "Content-Length": str(len(raw))})
                conn.getresponse().read()
                conn.close()
            except Exception:
                pass

        threading.Thread(target=_send, daemon=True).start()
    except Exception:
        pass
# --- fim contador de visitas ---
'''

OLD_QUERY_RE = (
    r"r'(?:lang=(?:pt|en)|plan=[a-z0-9_-]{1,40})"
    r"(?:&(?:lang=(?:pt|en)|plan=[a-z0-9_-]{1,40}))?'")
NEW_QUERY_RE = (
    r"r'(?:lang=(?:pt|en)|plan=[a-z0-9_-]{1,40}"
    r"|utm_source=[a-zA-Z0-9._-]{1,60}"
    r"|utm_campaign=[a-zA-Z0-9._-]{1,60})"
    r"(?:&(?:lang=(?:pt|en)|plan=[a-z0-9_-]{1,40}"
    r"|utm_source=[a-zA-Z0-9._-]{1,60}"
    r"|utm_campaign=[a-zA-Z0-9._-]{1,60}))*'")

HOOK_ANCHOR = "            self.end_headers()\n            if method != 'HEAD':"
HOOK = ("            if method == 'GET' and r.status == 200:\n"
        "                _traffic_hit(path.path, path.query, _fwd_ip,\n"
        "                             self.headers.get('User-Agent', ''),\n"
        "                             self.headers.get('Referer', ''))\n"
        + HOOK_ANCHOR)


def main():
    text = GATEWAY.read_text(encoding="utf-8")
    changed = []
    if "_TRAFFIC_PATHS" in text and "indistinguivel" not in text:
        text = text.replace(
            '        ua = user_agent or ""\n'
            '        if not ua or _TRAFFIC_BOT_RE.search(ua):\n'
            '            return',
            '        ua = user_agent or ""\n'
            '        # A Lambda entrega UA/query vazios ao gateway (provado '
            '2026-12-23):\n'
            '        # sem UA nao da para filtrar bot nem deduplicar '
            'visitante; a view\n'
            '        # conta mesmo assim. Com UA real, bot conhecido nao '
            'conta.\n'
            '        if ua and _TRAFFIC_BOT_RE.search(ua):\n'
            '            return', 1)
        text = text.replace(
            '            "visitor_hash": hashlib.sha256(\n'
            '                _TRAFFIC_SALT\n'
            '                + f"|{day}|{client_ip}|{ua}".encode())'
            '.hexdigest(),',
            '            # Sem UA/IP real (atras da Lambda) cada view e um '
            'visitante\n'
            '            # indistinguivel: hash unico, visitors == views '
            '(declarado).\n'
            '            "visitor_hash": hashlib.sha256(\n'
            '                _TRAFFIC_SALT\n'
            '                + (f"|{day}|{client_ip}|{ua}".encode() if ua\n'
            '                   else _secrets.token_bytes(16)))'
            '.hexdigest(),', 1)
        if "indistinguivel" not in text:
            raise SystemExit("upgrade do bloco traffic falhou")
        changed.append("traffic-block-v2")
    if "_TRAFFIC_PATHS" not in text:
        anchor = "\nclass Limiter:"
        if anchor not in text:
            raise SystemExit("anchor class Limiter nao encontrado")
        text = text.replace(anchor, TRAFFIC_BLOCK + "\nclass Limiter:", 1)
        changed.append("traffic-block")
    if "utm_source=" not in text:
        if OLD_QUERY_RE not in text:
            raise SystemExit("regex de query HTML nao encontrada")
        text = text.replace(OLD_QUERY_RE, NEW_QUERY_RE, 1)
        changed.append("utm-query")
    if "_traffic_hit(path.path" not in text:
        if HOOK_ANCHOR not in text:
            raise SystemExit("anchor end_headers nao encontrado")
        text = text.replace(HOOK_ANCHOR, HOOK, 1)
        changed.append("hit-hook")
    if changed:
        GATEWAY.write_text(text, encoding="utf-8")
    print("gateway patch:", ",".join(changed) or "already-applied")
    return 0


if __name__ == "__main__":
    sys.exit(main())
