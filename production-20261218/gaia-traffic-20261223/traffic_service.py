#!/usr/bin/env python3
"""Contador proprio de visitas do Gaia (igual ao da Shezeni).

Sem cookie, sem terceiros, IP/UA nunca gravados. Agregado diario em
SQLite: dia/pagina/idioma/origem/campanha/dispositivo, views +
visitantes. Visitante do dia = hash SHA-256 calculado no gateway com
salt aleatorio so em memoria do processo do gateway; aqui chega so o
hash, apagado apos 2 dias. Servico escuta apenas 127.0.0.1:8097;
leitura da metrica e local (ponte/SSH), sem exposicao publica.
"""
import json
import os
import re
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

LOCAL_TZ = timezone(timedelta(hours=-3), "America/Sao_Paulo")
TRACKED_PATHS = {"/", "/pandora-one", "/pandora-one/", "/cadastro.html",
                 "/cliente.html", "/termos.html", "/privacidade.html"}
DB_PATH = os.environ.get("GAIA_TRAFFIC_DB",
                         "/var/lib/gaia-traffic/traffic.db")
_SAFE_RE = re.compile(r"[^a-z0-9._-]+")
_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS traffic_daily(
  day TEXT NOT NULL, path TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'pt',
  source TEXT NOT NULL DEFAULT 'direct', campaign TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT 'desktop',
  views INTEGER NOT NULL DEFAULT 0, visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, path, lang, source, campaign, device));
CREATE TABLE IF NOT EXISTS traffic_seen(
  day TEXT NOT NULL, visitor_hash TEXT NOT NULL,
  path TEXT NOT NULL, source TEXT NOT NULL,
  PRIMARY KEY(day, visitor_hash, path, source));
CREATE INDEX IF NOT EXISTS idx_traffic_daily_day ON traffic_daily(day);
"""


def _clean(value, limit=60):
    v = _SAFE_RE.sub("-", str(value or "").strip().lower()).strip("-.")
    return v[:limit]


def _conn():
    conn = sqlite3.connect(DB_PATH, timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.executescript(SCHEMA)
    return conn


def record_hit(payload):
    path = payload.get("path")
    if path not in TRACKED_PATHS:
        return False
    visitor_hash = str(payload.get("visitor_hash") or "")
    if not re.fullmatch(r"[a-f0-9]{64}", visitor_hash):
        return False
    day = datetime.now(LOCAL_TZ).date()
    day_s = day.isoformat()
    lang = "en" if payload.get("lang") == "en" else "pt"
    source = _clean(payload.get("source")) or "direct"
    campaign = _clean(payload.get("campaign"))
    device = "mobile" if payload.get("device") == "mobile" else "desktop"
    with _lock:
        conn = _conn()
        try:
            cur = conn.execute(
                "INSERT OR IGNORE INTO traffic_seen"
                "(day,visitor_hash,path,source) VALUES(?,?,?,?)",
                (day_s, visitor_hash, path, source))
            new_visitor = 1 if cur.rowcount else 0
            conn.execute(
                "INSERT INTO traffic_daily(day,path,lang,source,campaign,"
                "device,views,visitors) VALUES(?,?,?,?,?,?,1,?) "
                "ON CONFLICT(day,path,lang,source,campaign,device) "
                "DO UPDATE SET views=views+1, "
                "visitors=visitors+excluded.visitors",
                (day_s, path, lang, source, campaign, device, new_visitor))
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
        total = conn.execute(
            "SELECT COALESCE(SUM(views),0) views, "
            "COALESCE(SUM(visitors),0) visitors FROM traffic_daily "
            "WHERE day>=?", (since,)).fetchone()
        today_row = conn.execute(
            "SELECT COALESCE(SUM(views),0) views, "
            "COALESCE(SUM(visitors),0) visitors FROM traffic_daily "
            "WHERE day=?", (today,)).fetchone()
        return {
            "days": days, "since": since, "today": today,
            "views": total["views"], "visitors": total["visitors"],
            "today_views": today_row["views"],
            "today_visitors": today_row["visitors"],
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
                        "salt em memoria do gateway; bots excluidos"),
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
            return self._json(200, {"status": "ok"})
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
            if not 2 <= size <= 4096:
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
