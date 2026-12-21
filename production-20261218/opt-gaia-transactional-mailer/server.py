import base64
import email.policy
from email.parser import BytesParser
import http.server
import json
import os
from pathlib import Path
import re
import signal
import socketserver
import http.client
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

TOKEN_URL = "https://oauth2.googleapis.com/token"
SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
REQUIRED_SCOPE = "https://www.googleapis.com/auth/gmail.send"
SOCKET_PATH = os.environ.get("GAIA_MAILER_SOCKET", "/run/gaia-transactional-mailer/mailer.sock")
MAX_BODY_BYTES = 32768


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())


def credentials_dir() -> Path:
    return Path(os.environ.get("CREDENTIALS_DIRECTORY", "/run/credentials/gaia-transactional-mailer.service"))


def load_credentials() -> tuple[dict, dict]:
    cdir = credentials_dir()
    oauth = json.loads((cdir / "gmail-oauth.json").read_text(encoding="utf-8"))
    config = json.loads((cdir / "gmail-config.json").read_text(encoding="utf-8"))
    return oauth, config


def request_json(url: str, data: bytes, headers: dict[str, str]) -> dict:
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with opener.open(req, timeout=10) as resp:
        return json.loads(resp.read(1000000))


def valid_email(value: str) -> bool:
    return (
        isinstance(value, str)
        and 3 <= len(value) <= 254
        and not any(ord(c) < 32 or ord(c) == 127 for c in value)
        and re.fullmatch(r"[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+", value) is not None
    )


def valid_origin(origin: str) -> bool:
    parsed = urllib.parse.urlsplit(origin)
    return (
        parsed.scheme == "https"
        and bool(parsed.hostname)
        and not parsed.username
        and not parsed.password
        and not parsed.query
        and not parsed.fragment
        and parsed.path in ("", "/")
        and parsed.port in (None, 443)
    )


def refresh_oauth(oauth: dict, verify_scope: bool = False) -> str:
    for name in ("client_id", "client_secret", "refresh_token"):
        if not isinstance(oauth.get(name), str) or not oauth[name]:
            raise ValueError("OAuth configuration incomplete")
    payload = urllib.parse.urlencode({
        "client_id": oauth["client_id"],
        "client_secret": oauth["client_secret"],
        "refresh_token": oauth["refresh_token"],
        "grant_type": "refresh_token",
    }).encode("utf-8")
    result = None
    for attempt in range(2):
        try:
            result = request_json(
                TOKEN_URL,
                payload,
                {"Content-Type": "application/x-www-form-urlencoded"},
            )
            break
        except urllib.error.HTTPError as exc:
            if exc.code not in (500, 502, 503, 504) or attempt >= 1:
                raise
            time.sleep(1)
        except (urllib.error.URLError, TimeoutError):
            if attempt >= 1:
                raise
            time.sleep(1)
    access_token = result.get("access_token")
    if not isinstance(access_token, str) or not access_token:
        raise RuntimeError("OAuth refresh rejected")
    if verify_scope:
        scopes = set(str(result.get("scope", "")).split())
        if scopes != {REQUIRED_SCOPE}:
            raise RuntimeError("Unexpected OAuth scope")
    return access_token


TEST_RECIPIENT_DOMAINS = {
    "example.test", "example.com", "example.org", "example.net", "example.invalid",
    "test.local", "localhost", "invalid", "mailinator.com",
}
TEST_RECIPIENT_TLDS = (".test", ".invalid", ".localhost", ".example")
TEST_LOCAL_PREFIXES = ("e2e.", "e2e_", "qa.test.", "test.e2e.", "smoke.test.")


def is_test_recipient(addr: str) -> bool:
    em = (addr or "").strip().lower()
    if not em or "@" not in em:
        return False
    local, dom = em.rsplit("@", 1)
    if dom in TEST_RECIPIENT_DOMAINS or any(dom.endswith(s) for s in TEST_RECIPIENT_TLDS):
        return True
    if any(local.startswith(p) for p in TEST_LOCAL_PREFIXES):
        return True
    return False


def extract_to_address(raw_b64url: str) -> str:
    padded = raw_b64url + "=" * (-len(raw_b64url) % 4)
    raw_bytes = base64.urlsafe_b64decode(padded.encode("ascii"))
    msg = BytesParser(policy=email.policy.default).parsebytes(raw_bytes)
    to_headers = msg.get_all("To", [])
    return str(to_headers[0]).strip() if len(to_headers) == 1 else ""


def validate_raw_mime(raw_b64url: str, purpose: str, origin: str) -> str:
    if not valid_origin(origin):
        raise ValueError("Invalid configured origin")
    if not isinstance(raw_b64url, str) or not 16 <= len(raw_b64url) <= 65536:
        raise ValueError("Invalid raw length")
    if not re.fullmatch(r"[A-Za-z0-9_-]+={0,2}", raw_b64url):
        raise ValueError("Invalid base64url encoding")

    padded = raw_b64url + "=" * (-len(raw_b64url) % 4)
    raw_bytes = base64.urlsafe_b64decode(padded.encode("ascii"))
    if not 16 <= len(raw_bytes) <= 49152:
        raise ValueError("Decoded MIME exceeds limits")

    msg = BytesParser(policy=email.policy.default).parsebytes(raw_bytes)
    for forbidden in ("Cc", "Bcc", "Resent-To", "Resent-Cc", "Resent-Bcc"):
        if msg.get_all(forbidden):
            raise ValueError(f"Forbidden header {forbidden}")

    to_headers = msg.get_all("To", [])
    if len(to_headers) != 1:
        raise ValueError("Exactly one To header required")
    to_value = str(to_headers[0]).strip()
    if not valid_email(to_value):
        raise ValueError("Invalid recipient")

    subj_headers = msg.get_all("Subject", [])
    if len(subj_headers) != 1:
        raise ValueError("Exactly one Subject header required")
    subject = str(subj_headers[0])

    if msg.is_multipart() or msg.get_content_type() != "text/plain":
        raise ValueError("Only single-part text/plain MIME is allowed")

    body = msg.get_content()
    if not isinstance(body, str) or len(body.encode("utf-8")) > 16384:
        raise ValueError("Invalid body")

    base_origin = origin.rstrip("/")
    if purpose == "activation":
        if subject != "GAIA NEMISIS | Confirme sua conta":
            raise ValueError("Invalid activation subject")
        expected = re.escape(base_origin + "/confirmar-email.html#token=") + r"[a-f0-9]{64}(?:\s|$)"
        if not re.search(expected, body):
            raise ValueError("Activation link missing or invalid")
    elif purpose == "recovery":
        if subject != "GAIA NEMISIS | Recuperacao de acesso":
            raise ValueError("Invalid recovery subject")
        expected = re.escape(base_origin + "/recuperar.html#token=") + r"[A-Za-z0-9._~%-]{20,512}(?:\s|$)"
        if not re.search(expected, body):
            raise ValueError("Recovery link missing or invalid")
    else:
        raise ValueError("Unknown purpose")

    return base64.urlsafe_b64encode(raw_bytes).decode("ascii").rstrip("=")


def send_gmail_raw(oauth: dict, canonical_raw: str) -> str:
    token = refresh_oauth(oauth, verify_scope=False)
    result = request_json(
        SEND_URL,
        json.dumps({"raw": canonical_raw}).encode("utf-8"),
        {
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json",
        },
    )
    msg_id = result.get("id")
    if not isinstance(msg_id, str) or not msg_id.strip():
        raise RuntimeError("Gmail did not confirm submission")
    return msg_id.strip()


class MailerHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def address_string(self) -> str:
        return "unix"

    def log_message(self, format, *args):
        pass

    def reply(self, code: int, obj: dict) -> None:
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(raw)
        self.close_connection = True

    def do_GET(self):
        if self.path != "/health":
            return self.reply(404, {"success": False})
        try:
            oauth, config = load_credentials()
            ok = (
                all(isinstance(oauth.get(k), str) and bool(oauth[k]) for k in ("client_id", "client_secret", "refresh_token"))
                and valid_origin(str(config.get("origin", "")))
            )
            if not ok:
                return self.reply(503, {"ok": False, "credentials_loaded": False})
            return self.reply(200, {"ok": True, "credentials_loaded": True})
        except Exception:
            return self.reply(503, {"ok": False, "credentials_loaded": False})

    def do_POST(self):
        if self.path == "/oauth-check":
            try:
                oauth, _ = load_credentials()
                refresh_oauth(oauth, verify_scope=True)
                return self.reply(200, {"ok": True, "scope_verified": True})
            except Exception as exc:
                print(f"GAIA_TX_MAILER_OAUTH_CHECK_ERROR:{type(exc).__name__}", file=sys.stderr, flush=True)
                return self.reply(502, {"ok": False, "error": "oauth_check_failed"})

        if self.path not in ("/send-activation-raw", "/send-recovery-raw"):
            return self.reply(404, {"success": False})

        purpose = "activation" if self.path == "/send-activation-raw" else "recovery"
        try:
            if self.headers.get("Transfer-Encoding"):
                return self.reply(400, {"success": False})
            if self.headers.get_content_type() != "application/json":
                return self.reply(415, {"success": False})
            size = int(self.headers.get("Content-Length", "0"))
            if not 2 <= size <= MAX_BODY_BYTES:
                return self.reply(400, {"success": False})
            self.connection.settimeout(10)
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict) or not isinstance(payload.get("raw"), str):
                return self.reply(400, {"success": False})
        except Exception:
            return self.reply(400, {"success": False})

        try:
            oauth, config = load_credentials()
            canonical_raw = validate_raw_mime(payload["raw"], purpose, str(config.get("origin", "")))
            to_addr = extract_to_address(canonical_raw)
        except ValueError:
            return self.reply(400, {"success": False, "error": "invalid_mime"})
        except Exception:
            return self.reply(503, {"success": False, "error": "credentials_unavailable"})

        if is_test_recipient(to_addr):
            import hashlib
            h = hashlib.sha256(to_addr.lower().encode("utf-8")).hexdigest()[:12]
            dom = to_addr.lower().rsplit("@", 1)[-1]
            print(f"GAIA_TX_MAILER_SUPPRESSED_TEST:{purpose}:{h}:{dom}", flush=True)
            return self.reply(200, {"data": {"id": f"suppressed-test-{h}", "suppressed": True, "reason": "test_address_blocked"}})

        try:
            msg_id = send_gmail_raw(oauth, canonical_raw)
            return self.reply(200, {"data": {"id": msg_id}})
        except urllib.error.HTTPError as exc:
            print(f"GAIA_TX_MAILER_HTTP_ERROR:{exc.code}", file=sys.stderr, flush=True)
            return self.reply(502, {"success": False, "error": "upstream_rejected"})
        except Exception as exc:
            print(f"GAIA_TX_MAILER_SEND_ERROR:{type(exc).__name__}", file=sys.stderr, flush=True)
            return self.reply(502, {"success": False, "error": "upstream_unavailable"})


class UnixMailerServer(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True


def selftest() -> None:
    from email.message import EmailMessage

    origin = "https://example.invalid"
    act_token = "a" * 64
    raw_act = base64.urlsafe_b64encode(
        "\r\n".join([
            "To: qa@example.invalid",
            "Subject: GAIA NEMISIS | Confirme sua conta",
            "MIME-Version: 1.0",
            "Content-Type: text/plain; charset=UTF-8",
            "Content-Transfer-Encoding: base64",
            "",
            base64.b64encode(f"Link:\n{origin}/confirmar-email.html#token={act_token}\n".encode("utf-8")).decode("ascii"),
            "",
        ]).encode("utf-8")
    ).decode("ascii").rstrip("=")
    assert validate_raw_mime(raw_act, "activation", origin)

    rec_msg = EmailMessage()
    rec_msg["To"] = "qa@example.invalid"
    rec_msg["Subject"] = "GAIA NEMISIS | Recuperacao de acesso"
    rec_msg.set_content(f"Acesse:\n{origin}/recuperar.html#token={'b' * 64}\n")
    raw_rec = base64.urlsafe_b64encode(rec_msg.as_bytes()).decode("ascii").rstrip("=")
    assert validate_raw_mime(raw_rec, "recovery", origin)

    # Reject cross-purpose
    for bad_purpose, good_raw in (("recovery", raw_act), ("activation", raw_rec)):
        failed = False
        try:
            validate_raw_mime(good_raw, bad_purpose, origin)
        except ValueError:
            failed = True
        assert failed

    # Reject Bcc injection
    bad_bcc = base64.urlsafe_b64encode(
        "\r\n".join([
            "To: qa@example.invalid",
            "Bcc: attacker@example.invalid",
            "Subject: GAIA NEMISIS | Confirme sua conta",
            "Content-Type: text/plain; charset=UTF-8",
            "",
            f"{origin}/confirmar-email.html#token={act_token}",
        ]).encode("utf-8")
    ).decode("ascii")
    failed = False
    try:
        validate_raw_mime(bad_bcc, "activation", origin)
    except ValueError:
        failed = True
    assert failed

    print("TRANSACTIONAL_MAILER_SELFTEST_OK")


class _UnixHTTPConnection(http.client.HTTPConnection):
    def __init__(self, socket_path: str, timeout: float = 15.0) -> None:
        super().__init__("localhost", timeout=timeout)
        self._socket_path = socket_path

    def connect(self) -> None:
        sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        sock.settimeout(self.timeout)
        sock.connect(self._socket_path)
        self.sock = sock


def check_oauth_cli() -> None:
    oauth_file = credentials_dir() / "gmail-oauth.json"
    if oauth_file.is_file():
        oauth, _ = load_credentials()
        refresh_oauth(oauth, verify_scope=True)
        print(json.dumps({"oauth_refresh_ok": True, "scope_verified": True}))
        return
    conn = _UnixHTTPConnection(SOCKET_PATH, timeout=15.0)
    try:
        conn.request("POST", "/oauth-check", body=b"", headers={"Host": "localhost"})
        resp = conn.getresponse()
        body = json.loads(resp.read(65536).decode("utf-8"))
        if resp.status != 200 or body.get("ok") is not True or body.get("scope_verified") is not True:
            raise RuntimeError(f"OAuth check failed with status {resp.status}")
    finally:
        conn.close()
    print(json.dumps({"oauth_refresh_ok": True, "scope_verified": True}))


def main() -> None:
    if "--selftest" in sys.argv:
        selftest()
        return
    if "--check-oauth" in sys.argv:
        check_oauth_cli()
        return

    sock_path = Path(SOCKET_PATH)
    sock_path.parent.mkdir(parents=True, exist_ok=True)
    if sock_path.exists():
        sock_path.unlink()

    srv = UnixMailerServer(str(sock_path), MailerHandler)
    os.chmod(sock_path, 0o660)

    def _shutdown(_signum, _frame):
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)

    try:
        srv.serve_forever()
    finally:
        srv.server_close()
        if sock_path.exists():
            sock_path.unlink()


if __name__ == "__main__":
    main()
