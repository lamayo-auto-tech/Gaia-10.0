#!/usr/bin/env python3
"""Stripe live webhook endpoint on Pandora. Signature-verified, idempotent queue."""
import hashlib, hmac, json, os, re, sqlite3, subprocess, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("STRIPE_WEBHOOK_HOST", "127.0.0.1")
PORT = int(os.environ.get("STRIPE_WEBHOOK_PORT", "8095"))
PATH = "/api/webhooks/stripe-live"
ENROLL_PATH = "/api/webhooks/stripe-live/enroll"
ENROLL_TOKEN_FILE = os.environ.get("STRIPE_ENROLL_TOKEN_FILE", "/etc/gaia-stripe-intl-live/enroll-token")
ENV_FILE = "/etc/gaia-stripe-intl-live.env"
STATE_DB = os.environ.get("STRIPE_STATE_DB", "/var/lib/gaia-stripe-intl-live/state.sqlite3")
SECRET_FILE = os.environ.get("STRIPE_WEBHOOK_SECRET_FILE", "/etc/gaia-stripe-intl-live/webhook-secret")
ALLOWED = {"checkout.session.completed","invoice.paid","invoice.payment_failed","customer.subscription.updated","customer.subscription.deleted","charge.refunded","charge.dispute.created"}

def enabled():
    return os.environ.get("STRIPE_INTL_ENABLED", "false").lower() == "true"

def secret():
    try:
        with open(SECRET_FILE) as f: return f.read().strip()
    except OSError:
        return ""

def queue_db():
    os.makedirs(os.path.dirname(STATE_DB), exist_ok=True)
    c = sqlite3.connect(STATE_DB, timeout=10)
    c.execute("pragma journal_mode=WAL"); c.execute("pragma busy_timeout=10000")
    c.execute("""create table if not exists webhook_events(
      event_id text primary key, type text, livemode integer, payload text,
      status text, result text, attempts integer default 0,
      received_at integer, processed_at integer)""")
    c.commit(); return c

def verify(raw, header, sec):
    if not sec or not header: return False
    ts = None; sigs = []
    for part in header.split(","):
        if "=" not in part: continue
        k, v = part.strip().split("=", 1)
        if k == "t": ts = v
        elif k == "v1": sigs.append(v)
    if not ts or not sigs: return False
    try:
        if abs(time.time() - int(ts)) > 300: return False
    except ValueError:
        return False
    expected = hmac.new(sec.encode(), ts.encode() + b"." + raw, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, s) for s in sigs)

class H(BaseHTTPRequestHandler):
    server_version = "gaia-stripe-live/1"
    def log_message(self, fmt, *args): pass
    def reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path == "/healthz":
            return self.reply(200, {"ok": True, "enabled": enabled(), "secret_configured": bool(secret())})
        return self.reply(404, {"error": "not_found"})
    def enroll(self):
        try:
            lines = open(ENROLL_TOKEN_FILE).read().strip().splitlines()
            token, expiry = lines[0].strip(), int(lines[1].strip())
        except Exception:
            return self.reply(404, {"error": "not_found"})
        if time.time() > expiry:
            try: os.unlink(ENROLL_TOKEN_FILE)
            except OSError: pass
            return self.reply(410, {"error": "enroll_expired"})
        given = self.headers.get("X-Enroll-Token", "")
        if not hmac.compare_digest(given, token):
            print(json.dumps({"result": "enroll_bad_token"}), flush=True)
            return self.reply(403, {"error": "forbidden"})
        try: length = int(self.headers.get("Content-Length") or 0)
        except ValueError: length = 0
        if length <= 0 or length > 8192: return self.reply(400, {"error": "bad_length"})
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw)
            sec = data.get("signing_secret") or data.get("secret") or data.get("whsec") or ""
        except Exception:
            sec = raw.decode(errors="ignore").strip()
        if not re.fullmatch(r"whsec_[A-Za-z0-9_\-]{16,}", sec or ""):
            return self.reply(400, {"error": "bad_secret_format"})
        tmp = SECRET_FILE + ".tmp"
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try: os.write(fd, (sec + "\n").encode())
        finally: os.close(fd)
        os.chmod(tmp, 0o600); os.replace(tmp, SECRET_FILE); os.chmod(SECRET_FILE, 0o600)
        try: os.unlink(ENROLL_TOKEN_FILE)
        except OSError: pass
        try:
            env = open(ENV_FILE).read()
            env = re.sub(r"^STRIPE_INTL_ENABLED=.*$", "STRIPE_INTL_ENABLED=true", env, flags=re.M)
            open(ENV_FILE, "w").write(env); os.chmod(ENV_FILE, 0o600)
        except OSError:
            pass
        print(json.dumps({"result": "enrolled"}), flush=True)
        try:
            subprocess.Popen(["systemd-run", "--on-active=2s", "--unit=gaia-stripe-enroll-restart", "/bin/systemctl", "restart", "gaia-stripe-intl-live-webhook.service"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            subprocess.Popen(["systemd-run", "--on-active=4s", "--unit=gaia-stripe-enroll-processor", "/bin/systemctl", "start", "gaia-stripe-intl-live.service"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except Exception:
            pass
        return self.reply(200, {"ok": True})
    def do_POST(self):
        if self.path == ENROLL_PATH:
            return self.enroll()
        if self.path != PATH: return self.reply(404, {"error": "not_found"})
        if not enabled(): return self.reply(503, {"error": "disabled"})
        sec = secret()
        if not sec: return self.reply(503, {"error": "secret_not_configured"})
        try: length = int(self.headers.get("Content-Length") or 0)
        except ValueError: length = 0
        if length <= 0 or length > 1048576: return self.reply(400, {"error": "bad_length"})
        raw = self.rfile.read(length)
        if not verify(raw, self.headers.get("Stripe-Signature", ""), sec):
            print(json.dumps({"result": "invalid_signature"}), flush=True)
            return self.reply(400, {"error": "invalid_signature"})
        try: event = json.loads(raw)
        except Exception: return self.reply(400, {"error": "invalid_json"})
        if event.get("livemode") is not True: return self.reply(400, {"error": "livemode_required"})
        etype = event.get("type"); eid = event.get("id")
        if etype not in ALLOWED:
            print(json.dumps({"event_id": eid, "type": etype, "result": "ignored_type"}), flush=True)
            return self.reply(200, {"received": True, "ignored": True})
        if not eid or not isinstance(eid, str): return self.reply(400, {"error": "missing_event_id"})
        c = queue_db()
        cur = c.execute("insert or ignore into webhook_events(event_id,type,livemode,payload,status,received_at) values(?,?,1,?,'queued',?)",
                        (eid, etype, raw.decode(), int(time.time())))
        c.commit(); dup = cur.rowcount == 0; c.close()
        print(json.dumps({"event_id": eid, "type": etype, "result": "duplicate" if dup else "queued"}), flush=True)
        return self.reply(200, {"received": True, "duplicate": dup})

if __name__ == "__main__":
    queue_db().close()
    print(json.dumps({"result": "listening", "host": HOST, "port": PORT, "enabled": enabled()}), flush=True)
    ThreadingHTTPServer((HOST, PORT), H).serve_forever()
