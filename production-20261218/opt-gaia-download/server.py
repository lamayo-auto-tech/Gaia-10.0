import json
import os
import re
import socketserver
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler
from policy import download, list_downloads

SOCKET = "/run/gaia-download/broker.sock"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())


def identity(token):
    request = urllib.request.Request(
        "http://127.0.0.1:3101/auth/me",
        headers={"Authorization": token, "Accept": "application/json"},
    )
    try:
        with opener.open(request, timeout=8) as response:
            data = json.loads(response.read(16384))
    except urllib.error.HTTPError as error:
        if error.code in (401, 403):
            return None
        raise

    info = data.get("data", {})
    subject = info.get("account_subject")
    if (
        data.get("success") is not True
        or info.get("email_verified") is not True
        or not isinstance(subject, str)
        or not re.fullmatch(r"[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}", subject, re.I)
    ):
        return None
    return subject.lower()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(25)

    def reply(self, status, data, mime="application/json", filename=None):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode("utf-8")

        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        if mime == "application/zip":
            safe = re.sub(r"[^a-zA-Z0-9._-]+", "-", str(filename or "gaia-entrega.zip")).strip("-") or "gaia-entrega.zip"
            self.send_header("Content-Disposition", f'attachment; filename="{safe}"')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get("Host") != "gaia-download":
            return self.reply(403, {"success": False})

        if self.path == "/health":
            return self.reply(200, {"status": "online"})

        token = self.headers.get("Authorization", "")
        if not re.fullmatch(r"Bearer [A-Za-z0-9._-]{20,4096}", token):
            return self.reply(401, {"success": False, "code": "UNAUTHORIZED"})

        try:
            subject = identity(token)
        except Exception:
            return self.reply(503, {"success": False, "code": "AUTH_UNAVAILABLE"})

        if not subject:
            return self.reply(403, {"success": False, "code": "FORBIDDEN"})

        if self.path == "/list":
            return self.reply(200, {"success": True, "data": list_downloads(subject, token=token)})

        match = re.fullmatch(r"/file/([a-f0-9]{64})", self.path)
        if not match:
            return self.reply(404, {"success": False, "code": "NOT_FOUND"})

        key = match.group(1)
        try:
            data, fname = download(key, subject, token=token)
            return self.reply(200, data, "application/zip", fname)
        except FileNotFoundError:
            return self.reply(404, {"success": False, "code": "NOT_FOUND"})
        except ValueError as exc:
            reason = str(exc)
            denied_codes = {
                "ACCOUNT_MISMATCH": "ACCOUNT_MISMATCH",
                "ACCOUNT_LINK_INVALID": "ACCOUNT_LINK_INVALID",
                "DOWNLOAD_NOT_AUTHORIZED": "DOWNLOAD_NOT_AUTHORIZED",
                "DOWNLOAD_GRANT_EXPIRED": "DOWNLOAD_GRANT_EXPIRED",
                "PAYMENT_NOT_ELIGIBLE": "PAYMENT_NOT_ELIGIBLE",
                "PAYMENT_ACCOUNT_MISMATCH": "PAYMENT_ACCOUNT_MISMATCH",
                "ORDER_NOT_APPROVED": "ORDER_NOT_APPROVED",
                "PRODUCTION_NOT_AUTHORIZED": "PRODUCTION_NOT_AUTHORIZED",
                "EDITORIAL_DECISION_INVALID": "EDITORIAL_DECISION_INVALID",
                "SKU_MISMATCH": "SKU_MISMATCH",
                "ORDER_NOT_FOUND": "PAYMENT_NOT_ELIGIBLE",
            }
            code = denied_codes.get(reason, "ACCESS_DENIED")
            return self.reply(403, {"success": False, "code": code})
        except Exception:
            return self.reply(503, {"success": False, "code": "DOWNLOAD_ERROR"})


class Server(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True
    semaphore = threading.BoundedSemaphore(4)

    def process_request(self, request, address):
        if not self.semaphore.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, address)
        except Exception:
            self.semaphore.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.semaphore.release()


if os.path.exists(SOCKET):
    os.unlink(SOCKET)

with Server(SOCKET, Handler) as server:
    os.chmod(SOCKET, 0o660)
    server.serve_forever()
