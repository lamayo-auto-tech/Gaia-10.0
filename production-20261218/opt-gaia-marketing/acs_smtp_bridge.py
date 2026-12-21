#!/usr/bin/env python3
"""GAIA Local SMTP -> Azure Communication Services Email Bridge (127.0.0.1:2525).

Connects Mautic 5 (mailer_dsn = smtp://127.0.0.1:2525) directly to Azure Email
Communication Services (mail.lamayoai.com) using HMAC-SHA256 REST API.

Safety guarantees:
  - Binds ONLY to 127.0.0.1:2525 (never publicly exposed).
  - Enforces permanent SHA-256 suppression (gaia_marketing.suppression) before send.
  - Enforces warm-up pacing (<= 25/min, <= 80/hour) to protect mail.lamayoai.com reputation.
  - Logs masked send telemetry to PostgreSQL gaia_marketing.send_log.
  - Never logs secrets or raw credentials.
"""
from __future__ import annotations

import base64
import email
import email.header
import email.policy
import email.utils
import hashlib
import hmac
import json
import os
import re
import socketserver
import subprocess
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

SMTP_ENV = Path("/etc/gaia-mautic/smtp.env")
BIND_HOST = "127.0.0.1"
BIND_PORT = int(os.environ.get("GAIA_ACS_BRIDGE_PORT", "2525"))
RATE_PER_MIN = int(os.environ.get("GAIA_ACS_RATE_MIN", "25"))
RATE_PER_HOUR = int(os.environ.get("GAIA_ACS_RATE_HOUR", "80"))

_lock = threading.Lock()
_sent_ts: list[float] = []


def _load_env() -> dict[str, str]:
    out: dict[str, str] = {}
    if not SMTP_ENV.exists():
        return out
    for line in SMTP_ENV.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def _parse_acs_conn(conn_str: str) -> tuple[str, str]:
    ep = key = ""
    for part in conn_str.split(";"):
        if part.lower().startswith("endpoint="):
            ep = part.split("=", 1)[1].rstrip("/")
        elif part.lower().startswith("accesskey="):
            key = part.split("=", 1)[1]
    return ep, key


TEST_DOMAINS = {"example.test", "example.com", "example.org", "example.net", "example.invalid", "localhost", "invalid"}
TEST_TLDS = (".test", ".invalid", ".localhost", ".example")
TEST_PREFIXES = ("e2e.", "e2e_", "qa.test.", "test.e2e.")


def _is_test_recipient(addr: str) -> bool:
    em = (addr or "").strip().lower()
    if "@" not in em:
        return True
    local, dom = em.rsplit("@", 1)
    return dom in TEST_DOMAINS or any(dom.endswith(s) for s in TEST_TLDS) or any(local.startswith(p) for p in TEST_PREFIXES)


LOCAL_URL_RE = re.compile(r"https?://(?:127\.0\.0\.1|localhost)(?::\d+)?([^\s\"'<>]*)", re.I)
MAUTIC_R_RE = re.compile(r"^/r/([A-Za-z0-9]+)")


def _lookup_mautic_redirect(redirect_id: str) -> str:
    rid = re.sub(r"[^A-Za-z0-9]", "", redirect_id or "")[:64]
    if not rid:
        return "https://gaia.lamayoai.com/"
    try:
        r = subprocess.run(
            ["mysql", "-N", "-B", "gaia_mautic", "-e", f"SELECT url FROM page_redirects WHERE redirect_id='{rid}' LIMIT 1;"],
            capture_output=True, text=True, timeout=6,
        )
        u = (r.stdout or "").strip()
        if u.startswith("https://") or u.startswith("http://"):
            if "127.0.0.1" not in u and "localhost" not in u:
                return u
    except Exception:
        pass
    return "https://gaia.lamayoai.com/"


def _sanitize_outbound_urls(html_body: str, text_body: str) -> tuple[str, str, int]:
    """Never allow broken 127.0.0.1:8088 / localhost links to leave Pandora 3 in outbound emails."""
    replaced = 0

    def _repl(m: re.Match) -> str:
        nonlocal replaced
        replaced += 1
        path_part = m.group(1) or "/"
        if "/email/unsubscribe" in path_part or "unsubscribe" in path_part.lower():
            return "https://gaia.lamayoai.com/privacidade.html#descadastro"
        if "/email/view" in path_part:
            return "https://gaia.lamayoai.com/"
        rm = MAUTIC_R_RE.match(path_part)
        if rm:
            return _lookup_mautic_redirect(rm.group(1))
        if path_part.startswith("/mtracking.gif"):
            return "https://gaia.lamayoai.com/favicon.ico"
        return "https://gaia.lamayoai.com/"

    new_html = LOCAL_URL_RE.sub(_repl, html_body or "")
    new_text = LOCAL_URL_RE.sub(_repl, text_body or "")
    return new_html, new_text, replaced


def _is_suppressed(addr: str) -> bool:
    eh = hashlib.sha256(addr.strip().lower().encode("utf-8")).hexdigest()
    try:
        r = subprocess.run(
            ["su", "-", "postgres", "-c", f"psql -d gaia_nemisis -t -A -c \"SELECT 1 FROM gaia_marketing.suppression WHERE lower(trim(email_hash))='{eh}' LIMIT 1;\""],
            capture_output=True, text=True, timeout=10,
        )
        return r.stdout.strip() == "1"
    except Exception:
        return False


def _log_send(addr: str, subject: str, status: str, op_id: str) -> None:
    eh = hashlib.sha256(addr.strip().lower().encode("utf-8")).hexdigest()
    sub_s = (subject or "mautic")[:120].replace("'", "''")
    st_s = (status or "queued")[:40].replace("'", "''")
    op_s = (op_id or "")[:80].replace("'", "''")
    loc = "en-US" if any(k in sub_s.lower() for k in ("autonomous", "ai workspace", "english", "usd")) else "pt-BR"
    arm = "gaia_tax" if "tax" in sub_s.lower() or "tribut" in sub_s.lower() else ("pandora_one" if "pandora" in sub_s.lower() else "gaia_nemesis")
    seg = f"{arm.replace('_', '-')}-{'en' if loc == 'en-US' else 'pt'}"
    sql = (
        f"INSERT INTO gaia_marketing.send_log (email_hash, locale, arm, segment, campaign, provider, message_id, status) "
        f"VALUES ('{eh}', '{loc}', '{arm}', '{seg}', '{sub_s}', 'azure_email', '{op_s}', '{st_s}');"
    )
    try:
        subprocess.run(
            ["su", "-", "postgres", "-c", "psql -d gaia_nemisis -t -A"],
            input=sql, text=True, capture_output=True, timeout=10,
        )
    except Exception:
        pass


def _check_rate_limit() -> bool:
    now = time.time()
    with _lock:
        _sent_ts[:] = [t for t in _sent_ts if now - t < 3600]
        last_min = sum(1 for t in _sent_ts if now - t < 60)
        if last_min >= RATE_PER_MIN or len(_sent_ts) >= RATE_PER_HOUR:
            return False
        _sent_ts.append(now)
        return True


def _send_via_acs(sender: str, recipients: list[str], raw_mime: bytes) -> tuple[bool, str]:
    env = _load_env()
    ep, key = _parse_acs_conn(env.get("ACS_CONNECTION_STRING", ""))
    if not ep or not key:
        return False, "ACS_CONNECTION_STRING missing"

    default_sender = env.get("AZURE_EMAIL_FROM") or "contato@mail.lamayoai.com"
    allowed_senders = {s.strip().lower() for s in (env.get("AZURE_ALLOWED_SENDERS") or f"{default_sender},contato@mail.lamayoai.com,donotreply@mail.lamayoai.com").split(",") if s.strip()}
    if not sender or sender.strip().lower() not in allowed_senders:
        sender = default_sender

    msg = email.message_from_bytes(raw_mime, policy=email.policy.default)
    subject = str(msg.get("Subject") or "GAIA NEMISIS")
    html_body = ""
    text_body = ""
    if msg.is_multipart():
        for part in msg.walk():
            ctype = (part.get_content_type() or "").lower()
            if ctype == "text/html" and not html_body:
                try:
                    html_body = part.get_content()
                except Exception:
                    html_body = part.get_payload(decode=True).decode("utf-8", errors="replace")
            elif ctype == "text/plain" and not text_body:
                try:
                    text_body = part.get_content()
                except Exception:
                    text_body = part.get_payload(decode=True).decode("utf-8", errors="replace")
    else:
        ctype = (msg.get_content_type() or "").lower()
        try:
            body_txt = msg.get_content()
        except Exception:
            body_txt = msg.get_payload(decode=True).decode("utf-8", errors="replace")
        if ctype == "text/html":
            html_body = body_txt
        else:
            text_body = body_txt

    if not text_body and html_body:
        text_body = re.sub(r"<[^>]+>", " ", html_body)
        text_body = re.sub(r"\s+", " ", text_body).strip()[:4000]

    html_body, text_body, n_san = _sanitize_outbound_urls(html_body, text_body)
    if n_san:
        print(f"GAIA_ACS_BRIDGE_SANITIZED_LOCAL_URLS={n_san}", flush=True)

    clean_rcpts = []
    for r in recipients:
        r = r.strip().strip("<>").lower()
        if not r or "@" not in r:
            continue
        if _is_test_recipient(r):
            _log_send(r, subject, "test_address_suppressed", "")
            continue
        if _is_suppressed(r):
            _log_send(r, subject, "suppressed_blocked", "")
            continue
        clean_rcpts.append(r)

    if not clean_rcpts:
        return True, "suppressed_skip"

    if not _check_rate_limit():
        return False, "451 Warm-up rate limit reached; retry later"

    payload_obj: dict[str, Any] = {
        "senderAddress": sender,
        "content": {"subject": subject, "plainText": text_body or subject},
        "recipients": {"to": [{"address": r} for r in clean_rcpts]},
    }
    if html_body:
        payload_obj["content"]["html"] = html_body

    body_bytes = json.dumps(payload_obj, ensure_ascii=False).encode("utf-8")
    path_q = "/emails:send?api-version=2023-03-31"
    host = urllib.parse.urlparse(ep).netloc
    ms_date = email.utils.formatdate(usegmt=True)
    content_hash = base64.b64encode(hashlib.sha256(body_bytes).digest()).decode("ascii")
    s2s = f"POST\n{path_q}\n{ms_date};{host};{content_hash}"
    sig = base64.b64encode(hmac.new(base64.b64decode(key), s2s.encode("utf-8"), hashlib.sha256).digest()).decode("ascii")

    req = urllib.request.Request(
        ep + path_q,
        data=body_bytes,
        headers={
            "Content-Type": "application/json",
            "x-ms-date": ms_date,
            "x-ms-content-sha256": content_hash,
            "Authorization": f"HMAC-SHA256 SignedHeaders=x-ms-date;host;x-ms-content-sha256&Signature={sig}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw_r = resp.read().decode("utf-8", errors="replace")
            j = json.loads(raw_r) if raw_r.strip().startswith("{") else {}
            op_id = str(j.get("id") or resp.headers.get("x-ms-request-id") or f"http_{resp.status}")
            for r in clean_rcpts:
                _log_send(r, subject, f"accepted_{resp.status}", op_id)
            return True, op_id
    except urllib.error.HTTPError as he:
        err = he.read().decode("utf-8", errors="replace")[:180]
        for r in clean_rcpts:
            _log_send(r, subject, f"acs_err_{he.code}", err)
        return False, f"ACS HTTP {he.code}: {err}"
    except Exception as exc:
        return False, f"ACS error: {exc}"


class SMTPHandler(socketserver.StreamRequestHandler):
    def _send(self, line: str) -> None:
        self.wfile.write((line + "\r\n").encode("utf-8"))
        self.wfile.flush()

    def handle(self) -> None:
        self._send("220 mail.lamayoai.com GAIA-ACS-Bridge ESMTP")
        mail_from = ""
        rcpt_to: list[str] = []
        while True:
            raw_line = self.rfile.readline(65536)
            if not raw_line:
                break
            line = raw_line.decode("utf-8", errors="replace").strip()
            up = line.upper()
            if up.startswith("EHLO"):
                self._send("250-mail.lamayoai.com")
                self._send("250-SIZE 10485760")
                self._send("250-8BITMIME")
                self._send("250 OK")
            elif up.startswith("HELO"):
                self._send("250 mail.lamayoai.com")
            elif up.startswith("MAIL FROM:"):
                m = re.search(r"<([^>]*)>", line)
                mail_from = m.group(1) if m else line.split(":", 1)[1].strip()
                rcpt_to = []
                self._send("250 OK")
            elif up.startswith("RCPT TO:"):
                m = re.search(r"<([^>]*)>", line)
                addr = m.group(1) if m else line.split(":", 1)[1].strip()
                rcpt_to.append(addr)
                self._send("250 OK")
            elif up == "DATA":
                self._send("354 Start mail input; end with <CRLF>.<CRLF>")
                chunks: list[bytes] = []
                while True:
                    dl = self.rfile.readline(65536)
                    if not dl or dl in (b".\r\n", b".\n"):
                        break
                    if dl.startswith(b".."):
                        dl = dl[1:]
                    chunks.append(dl)
                ok, info = _send_via_acs(mail_from, rcpt_to, b"".join(chunks))
                if ok:
                    self._send(f"250 OK queued {info[:64]}")
                else:
                    self._send(f"451 {info[:140]}")
                mail_from = ""
                rcpt_to = []
            elif up == "RSET":
                mail_from = ""
                rcpt_to = []
                self._send("250 OK")
            elif up == "NOOP":
                self._send("250 OK")
            elif up == "QUIT":
                self._send("221 Bye")
                break
            else:
                self._send("250 OK")


class ThreadedSMTP(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    with ThreadedSMTP((BIND_HOST, BIND_PORT), SMTPHandler) as srv:
        print(f"GAIA ACS SMTP Bridge listening on {BIND_HOST}:{BIND_PORT}", flush=True)
        srv.serve_forever()


if __name__ == "__main__":
    main()
