#!/usr/bin/env python3
"""Contador proprio de visitas do Gaia v3 (2026-12-23).

Separa views em human / bot / internal / unknown:
- human: UA de navegador real (ou beacon de navegador, quando houver);
- bot: UA conhecido de crawler/ferramenta (curl, headless, GPTBot...);
- internal: monitoramento conhecido (UptimeRobot, healthcheck...) ou
  origem loopback;
- unknown: sem UA (a Lambda entrega UA/IP/query vazios ao gateway,
  provado 2026-12-23) — nao da para provar humano nem bot nessa camada.

Privacidade: IP/UA nunca gravados nem logados. Visitante unico do dia
= SHA-256(salt_diario | IP | UA), salt aleatorio por dia em arquivo
0600 ao lado do banco, apagado apos 2 dias (rotacao diaria: o mesmo
visitante gera hash diferente a cada dia). Sem cookie, sem terceiros.
Servico escuta apenas 127.0.0.1:8097; leitura local, sem exposicao.
"""
import hashlib
import json
import os
import re
import secrets
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs, urlparse

LOCAL_TZ = timezone(timedelta(hours=-3), "America/Sao_Paulo")
TRACKED_PATHS = {"/", "/pandora-one", "/pandora-one/", "/cadastro.html",
                 "/cliente.html", "/termos.html", "/privacidade.html"}
DB_PATH = os.environ.get("GAIA_TRAFFIC_DB",
                         "/var/lib/gaia-traffic/traffic.db")
_SAFE_RE = re.compile(r"[^a-z0-9._-]+")
_lock = threading.Lock()
KINDS = ("human", "googlebot", "bot", "internal", "unknown")

_BOT_RE = re.compile(
    r"bot|crawl|spider|slurp|bingpreview|facebookexternalhit|whatsapp|"
    r"telegrambot|discordbot|headless|lighthouse|curl/|wget/|"
    r"python-requests|python-urllib|go-http-client|okhttp|scrapy|"
    r"semrush|ahrefs|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|"
    r"ccbot|anthropic|openai|meta-externalagent|amazonbot|applebot|"
    r"yandex|baiduspider|duckduckbot|archive\.org|ia_archiver|"
    r"phantomjs|selenium|puppeteer|playwright|axios|node-fetch|"
    r"libwww|httpclient|java/|zgrab|masscan|nmap|nikto|sqlmap",
    re.IGNORECASE)
_INTERNAL_RE = re.compile(
    r"uptimerobot|pingdom|statuscake|healthcheck|health-check|"
    r"gaia-monitor|gaia-worker|muse-monitor|kube-probe|"
    r"googlehc|elb-healthchecker|datadog|newrelic|site24x7|"
    r"betteruptime|freshping|monitis|wormly|gaia-readiness|"
    r"readiness|public-readiness|site-monitor|uptime-check",
    re.IGNORECASE)
_BROWSER_RE = re.compile(
    r"mozilla/5\.0.*(chrome|chromium|safari|firefox|edg|opr|vivaldi|"
    r"brave|arc|SamsungBrowser|CriOS|FxiOS)",
    re.IGNORECASE)

SCHEMA = """
CREATE TABLE IF NOT EXISTS traffic_daily(
  day TEXT NOT NULL, path TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'pt',
  source TEXT NOT NULL DEFAULT 'direct', campaign TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT 'desktop',
  kind TEXT NOT NULL DEFAULT 'unknown',
  views INTEGER NOT NULL DEFAULT 0, visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, path, lang, source, campaign, device, kind));
CREATE TABLE IF NOT EXISTS traffic_seen(
  day TEXT NOT NULL, visitor_hash TEXT NOT NULL,
  path TEXT NOT NULL, source TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'unknown',
  PRIMARY KEY(day, visitor_hash, path, source, kind));
CREATE INDEX IF NOT EXISTS idx_traffic_daily_day ON traffic_daily(day);
"""


def _clean(value, limit=60):
    v = _SAFE_RE.sub("-", str(value or "").strip().lower()).strip("-.")
    return v[:limit]


def _migrate(conn):
    """v2 -> v3: adiciona kind preservando linhas (viram unknown)."""
    for table, ddl in (
            ("traffic_daily",
             "CREATE TABLE traffic_daily_v3("
             "day TEXT NOT NULL, path TEXT NOT NULL,"
             "lang TEXT NOT NULL DEFAULT 'pt',"
             "source TEXT NOT NULL DEFAULT 'direct',"
             "campaign TEXT NOT NULL DEFAULT '',"
             "device TEXT NOT NULL DEFAULT 'desktop',"
             "kind TEXT NOT NULL DEFAULT 'unknown',"
             "views INTEGER NOT NULL DEFAULT 0,"
             "visitors INTEGER NOT NULL DEFAULT 0,"
             "PRIMARY KEY(day,path,lang,source,campaign,device,kind))"),
            ("traffic_seen",
             "CREATE TABLE traffic_seen_v3("
             "day TEXT NOT NULL, visitor_hash TEXT NOT NULL,"
             "path TEXT NOT NULL, source TEXT NOT NULL,"
             "kind TEXT NOT NULL DEFAULT 'unknown',"
             "PRIMARY KEY(day,visitor_hash,path,source,kind))")):
        cols = [r[1] for r in conn.execute(f"PRAGMA table_info({table})")]
        if cols and "kind" not in cols:
            conn.execute(ddl)
            common = ",".join(cols)
            conn.execute(
                f"INSERT OR IGNORE INTO {table}_v3({common},kind) "
                f"SELECT {common},'unknown' FROM {table}")
            conn.execute(f"DROP TABLE {table}")
            conn.execute(f"ALTER TABLE {table}_v3 RENAME TO {table}")


def _conn():
    conn = sqlite3.connect(DB_PATH, timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    _migrate(conn)
    conn.executescript(SCHEMA)
    return conn


def _daily_salt(day):
    """Salt aleatorio do dia (arquivo 0600); rotacao diaria."""
    base = os.path.dirname(DB_PATH) or "."
    path = os.path.join(base, f"salt-{day.isoformat()}")
    try:
        with open(path, "rb") as fh:
            salt = fh.read()
        if len(salt) >= 32:
            return salt
    except OSError:
        pass
    salt = secrets.token_bytes(32)
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as fh:
            fh.write(salt)
    except FileExistsError:
        with open(path, "rb") as fh:
            salt = fh.read()
    except OSError:
        pass
    for old in os.listdir(base) if os.path.isdir(base) else []:
        if old.startswith("salt-") and old < (
                f"salt-{(day - timedelta(days=2)).isoformat()}"):
            try:
                os.unlink(os.path.join(base, old))
            except OSError:
                pass
    return salt


def classify(ua, ip, beacon=None):
    ua = ua or ""
    if ip in ("127.0.0.1", "::1") or _INTERNAL_RE.search(ua):
        return "internal"
    if "googlebot" in ua.lower() or "google-inspectiontool" in ua.lower():
        return "googlebot"
    if beacon:
        if beacon.get("webdriver") or _BOT_RE.search(ua):
            return "bot"
        if ua and _BROWSER_RE.search(ua):
            return "human"
        return "unknown"
    if not ua:
        return "unknown"
    if _BOT_RE.search(ua):
        return "bot"
    if _BROWSER_RE.search(ua):
        return "human"
    return "bot"


def _source(referrer, utm_source):
    utm = _clean(utm_source)
    if utm:
        return utm
    host = (urlparse(referrer or "").hostname or "").lower()
    if not host:
        return "direct"
    if host == "gaia.lamayoai.com":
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
    return _clean(host.removeprefix("www.")) or "other"


def record_hit(payload):
    path = payload.get("path")
    if path not in TRACKED_PATHS:
        return False
    day = datetime.now(LOCAL_TZ).date()
    day_s = day.isoformat()
    ua = str(payload.get("ua") or "")[:512]
    ip = str(payload.get("ip") or "")[:64]
    beacon = payload.get("beacon") if isinstance(
        payload.get("beacon"), dict) else None
    kind = classify(ua, ip, beacon)
    if payload.get("kind") in KINDS and not ua and not beacon:
        kind = payload["kind"]
    ident = ""
    if beacon and beacon.get("fingerprint"):
        ident = "fp|" + str(beacon["fingerprint"])[:128]
    elif ua:
        # Sem UA o IP e o da Lambda: nao deduplicar por ele.
        ident = f"{ip}|{ua}"
    if ident:
        visitor_hash = hashlib.sha256(
            _daily_salt(day) + b"|" + day_s.encode()
            + b"|" + ident.encode()).hexdigest()
    else:
        visitor_hash = hashlib.sha256(secrets.token_bytes(16)).hexdigest()
    lang = "en" if payload.get("lang") == "en" else "pt"
    source = _clean(payload.get("source")) or _source(
        payload.get("referrer"), payload.get("utm_source"))
    campaign = _clean(payload.get("campaign"))
    device = ("mobile" if payload.get("device") == "mobile"
              or re.search(r"mobi|android|iphone|ipad", ua, re.I)
              else "desktop")
    with _lock:
        conn = _conn()
        try:
            cur = conn.execute(
                "INSERT OR IGNORE INTO traffic_seen"
                "(day,visitor_hash,path,source,kind) VALUES(?,?,?,?,?)",
                (day_s, visitor_hash, path, source, kind))
            new_visitor = 1 if cur.rowcount else 0
            conn.execute(
                "INSERT INTO traffic_daily(day,path,lang,source,campaign,"
                "device,kind,views,visitors) VALUES(?,?,?,?,?,?,?,1,?) "
                "ON CONFLICT(day,path,lang,source,campaign,device,kind) "
                "DO UPDATE SET views=views+1, "
                "visitors=visitors+excluded.visitors",
                (day_s, path, lang, source, campaign, device, kind,
                 new_visitor))
            conn.execute("DELETE FROM traffic_seen WHERE day<?",
                         ((day - timedelta(days=2)).isoformat(),))
            conn.commit()
        finally:
            conn.close()
    return True


def summary(days=30):
    days = max(1, min(int(days), 365))
    since = (datetime.now(LOCAL_TZ).date()
             - timedelta(days=days - 1)).isoformat()
    today = datetime.now(LOCAL_TZ).date().isoformat()
    conn = _conn()
    try:
        def agg(where, args, group):
            return [dict(r) for r in conn.execute(
                f"SELECT {group} AS k, SUM(views) views, "
                f"SUM(visitors) visitors FROM traffic_daily "
                f"WHERE {where} GROUP BY {group} ORDER BY views DESC",
                args)]

        def kinds(where, args):
            rows = {r["k"]: r for r in agg(where, args, "kind")}
            return {k: {"views": rows.get(k, {}).get("views", 0),
                        "visitors": rows.get(k, {}).get("visitors", 0)}
                    for k in KINDS}
        total = conn.execute(
            "SELECT COALESCE(SUM(views),0) views, "
            "COALESCE(SUM(visitors),0) visitors FROM traffic_daily "
            "WHERE day>=?", (since,)).fetchone()
        today_row = conn.execute(
            "SELECT COALESCE(SUM(views),0) views, "
            "COALESCE(SUM(visitors),0) visitors FROM traffic_daily "
            "WHERE day=?", (today,)).fetchone()
        return {
            "version": 4,
            "days": days, "since": since, "today": today,
            "views": total["views"], "visitors": total["visitors"],
            "today_views": today_row["views"],
            "today_visitors": today_row["visitors"],
            "by_kind": kinds("day>=?", (since,)),
            "today_by_kind": kinds("day=?", (today,)),
            "by_day": agg("day>=?", (since,), "day"),
            "by_path": agg("day>=?", (since,), "path"),
            "by_source": agg("day>=?", (since,), "source"),
            "by_campaign": agg("day>=? AND campaign<>''",
                               (since,), "campaign"),
            "by_device": agg("day>=?", (since,), "device"),
            "by_lang": agg("day>=?", (since,), "lang"),
            "tracked_paths": sorted(TRACKED_PATHS),
            "privacy": ("contador proprio sem cookie/terceiros; IP/UA "
                        "nunca gravados; visitante=dia via hash com "
                        "salt diario rotativo; human/googlebot/bot/"
                        "internal/unknown separados; human=beacon JS; "
                        "unknown=sem UA identificavel"),
        }
    finally:
        conn.close()


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def _json(self, code, obj):
        raw = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(raw)
        self.close_connection = True

    def do_GET(self):
        parsed = urlsplit(self.path)
        if parsed.path == "/healthz":
            return self._json(200, {"status": "ok", "version": 4})
        if parsed.path == "/summary":
            try:
                days = int(parse_qs(parsed.query).get("days", ["30"])[0])
            except ValueError:
                days = 30
            return self._json(200, summary(days))
        return self._json(404, {"success": False})

    def do_POST(self):
        if urlsplit(self.path).path != "/hit":
            return self._json(404, {"success": False})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 2 <= size <= 8192:
                return self._json(400, {"success": False})
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                return self._json(400, {"success": False})
        except Exception:
            return self._json(400, {"success": False})
        return self._json(200, {"recorded": record_hit(payload)})


if __name__ == "__main__":
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    _conn().close()
    ThreadingHTTPServer(("127.0.0.1", 8097), Handler).serve_forever()
