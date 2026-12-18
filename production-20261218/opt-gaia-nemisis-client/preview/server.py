# GAIA_PORTAL_PREVIEW_V2
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
import http.client
import json
import mimetypes
import re
import socket

ROOT = Path("/opt/gaia-nemisis-client/current").resolve()
BEARER_RE = re.compile(r"Bearer [A-Za-z0-9._-]{20,4096}")
COOKIE_RE = re.compile(r"(?:^|;\s*)gaia_auth_session=([A-Za-z0-9._-]{20,4096})(?:;|$)")


def extract_bearer(headers):
    auth = headers.get("Authorization", "")
    if BEARER_RE.fullmatch(auth):
        return auth
    cookie = headers.get("Cookie", "")
    m = COOKIE_RE.search(cookie)
    if m:
        return "Bearer " + m.group(1)
    return ""


def check_token_status(token):
    conn = http.client.HTTPConnection("127.0.0.1", 8093, timeout=10)
    try:
        conn.request("GET", "/internal/token-status", headers={"Host": "127.0.0.1:8093", "Authorization": token, "Accept": "application/json"})
        resp = conn.getresponse()
        resp.read(16384)
        return resp.status
    except Exception:
        return 503
    finally:
        conn.close()


class UnixDownloadConnection(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect("/run/gaia-download/broker.sock")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def send_content(self, status, data, content_type, head, extra_headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "same-origin")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        if content_type.startswith("text/html"):
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self' https://accounts.google.com; style-src 'self' 'unsafe-inline' https://accounts.google.com; "
                "img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; "
                "font-src 'self' data:; connect-src 'self' https://accounts.google.com; "
                "frame-src 'self' https://accounts.google.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
            )
        self.end_headers()
        if not head:
            self.wfile.write(data)

    def _check_host_origin(self):
        host = self.headers.get("Host", "")
        if host not in ("127.0.0.1:8092", "localhost:8092"):
            self.send_error(403)
            return False
        origin = self.headers.get("Origin")
        if origin and origin != "http://" + host:
            self.send_error(403)
            return False
        return True

    def do_GET(self):
        self.serve(False)

    def do_HEAD(self):
        self.serve(True)

    def serve(self, head):
        parts = urlsplit(self.path)
        route = unquote(parts.path)

        if route == "/preview-health":
            return self.send_content(200, b'{"status":"online","mode":"local-preview"}', "application/json", head)

        if route == "/auth/google/callback":
            return self.send_content(200, b"<!doctype html><meta charset=utf-8><title>Login Google Gaia</title><body style=font-family:sans-serif;background:#0b0b12;color:#fff;padding:40px><h1>Login Google recebido</h1><p>Conta Google validada pelo provedor. Continue na area do cliente.</p><a style=color:#f5b301 href=/cliente.html>Ir para area do cliente</a>", "text/html; charset=utf-8", head)
        if route == "/auth/me":
            if head or parts.query:
                return self.send_error(400)
            if not self._check_host_origin():
                return
            token = extract_bearer(self.headers)
            if not token:
                return self.send_content(401, b'{"success":false}', "application/json", False)
            st = check_token_status(token)
            if st in (401, 403, 503) and st != 200:
                if st == 503:
                    return self.send_error(503)
                return self.send_content(st, b'{"success":false}', "application/json", False)
            upstream = http.client.HTTPConnection("127.0.0.1", 3101, timeout=10)
            try:
                upstream.request("GET", "/auth/me", headers={"Accept": "application/json", "Authorization": token})
                response = upstream.getresponse()
                body = response.read(16385)
                if len(body) > 16384 or response.status not in (200, 401, 403):
                    return self.send_error(502)
                if not response.getheader("Content-Type", "").startswith("application/json"):
                    return self.send_error(502)
                return self.send_content(response.status, body, "application/json", False)
            except Exception:
                return self.send_error(502)
            finally:
                upstream.close()

        if route == "/api/portal/entregas" or route.startswith("/api/portal/entregas/"):
            if head or parts.query:
                return self.send_error(400)
            if not self._check_host_origin():
                return
            token = extract_bearer(self.headers)
            if not token:
                return self.send_content(401, b'{"success":false,"code":"UNAUTHORIZED"}', "application/json", False)
            st = check_token_status(token)
            if st != 200:
                return self.send_content(401 if st == 401 else st, b'{"success":false,"code":"UNAUTHORIZED"}', "application/json", False)
            if route == "/api/portal/entregas":
                broker_route = "/list"
            else:
                key = route.rsplit("/", 1)[-1]
                if not re.fullmatch(r"[a-f0-9]{64}", key):
                    return self.send_content(404, b'{"success":false,"code":"NOT_FOUND"}', "application/json", False)
                broker_route = "/file/" + key

            conn = UnixDownloadConnection("gaia-download", timeout=45)
            started = False
            try:
                conn.request("GET", broker_route, headers={"Authorization": token, "Host": "gaia-download"})
                resp = conn.getresponse()
                size = int(resp.getheader("Content-Length", "-1"))
                mime = resp.getheader("Content-Type", "")
                if resp.status == 200 and mime == "application/zip":
                    if not 1 <= size <= 4000000:
                        return self.send_error(502)
                    disp = resp.getheader("Content-Disposition") or 'attachment; filename="gaia-entrega.zip"'
                    self.send_response(200)
                    self.send_header("Content-Type", "application/zip")
                    self.send_header("Content-Disposition", disp)
                    self.send_header("Content-Length", str(size))
                    self.send_header("Cache-Control", "private, no-store")
                    self.send_header("X-Content-Type-Options", "nosniff")
                    self.end_headers()
                    started = True
                    remaining = size
                    while remaining:
                        chunk = resp.read(min(65536, remaining))
                        if not chunk:
                            self.close_connection = True
                            return
                        try:
                            self.wfile.write(chunk)
                        except (BrokenPipeError, ConnectionResetError):
                            self.close_connection = True
                            return
                        remaining -= len(chunk)
                    return

                if not 0 <= size <= 65536 or not mime.startswith("application/json") or resp.status not in (200, 401, 403, 404, 503):
                    return self.send_error(502)
                body = resp.read(size + 1)
                if len(body) != size:
                    return self.send_error(502)
                return self.send_content(resp.status, body, "application/json", False)
            except Exception:
                if not started:
                    return self.send_error(502)
                self.close_connection = True
                return
            finally:
                conn.close()

        if route in ("/api/portal/resumo", "/api/portal/detalhes", "/api/portal/pedidos", "/api/portal/assinatura", "/api/admin/overview"):
            if head or parts.query:
                return self.send_error(400)
            return self.portal_proxy("GET", route, True)

        if route.startswith(("/api/", "/auth/", "/keys/", "/financeiro/", "/campaigns/")):
            return self.send_content(503, b"Backend not connected in local preview.", "text/plain", head)

        target = (ROOT / route.lstrip("/")).resolve()
        if not target.is_relative_to(ROOT):
            return self.send_error(403)
        if not target.is_file():
            if route.startswith("/assets/") or "." in Path(route).name:
                return self.send_error(404)
            target = ROOT / "index.html"
        content_type = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        if target.suffix == ".js":
            content_type = "application/javascript; charset=utf-8"
        elif target.suffix == ".css":
            content_type = "text/css; charset=utf-8"
        elif target.suffix == ".html":
            content_type = "text/html; charset=utf-8"
        return self.send_content(200, target.read_bytes(), content_type, head)

    def portal_proxy(self, method, route, require_auth=True):
        if not self._check_host_origin():
            return
        headers = {"Accept": "application/json", "Host": "127.0.0.1:8093"}
        token = extract_bearer(self.headers)
        if require_auth:
            if not token:
                return self.send_content(401, b'{"success":false}', "application/json", False)
            headers["Authorization"] = token
        elif token:
            headers["Authorization"] = token

        body = None
        if method == "POST":
            try:
                if self.headers.get("Transfer-Encoding"):
                    raise ValueError()
                size = int(self.headers.get("Content-Length", "0"))
                if route == "/auth/logout" and size == 0:
                    body = b"{}"
                    headers["Content-Type"] = "application/json"
                else:
                    if self.headers.get_content_type() != "application/json":
                        return self.send_error(415)
                    if not 2 <= size <= 32768:
                        raise ValueError()
                    self.connection.settimeout(15)
                    body = self.rfile.read(size)
                    if len(body) != size:
                        raise ValueError()
                    headers["Content-Type"] = "application/json"
            except Exception:
                return self.send_error(400)

        conn = http.client.HTTPConnection("127.0.0.1", 8093, timeout=22)
        try:
            conn.request(method, route, body=body, headers=headers)
            resp = conn.getresponse()
            raw = resp.read(1000001)
            if len(raw) > 1000000 or not resp.getheader("Content-Type", "").startswith("application/json"):
                return self.send_error(502)
            extra = []
            if route == "/auth/logout" and resp.status == 200:
                extra.append(("Set-Cookie", "gaia_auth_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"))
            return self.send_content(resp.status, raw, "application/json", False, extra)
        except Exception:
            return self.send_error(502)
        finally:
            conn.close()

    def do_POST(self):
        parts = urlsplit(self.path)
        route = parts.path
        if parts.query:
            return self.send_error(400)

        if route == "/auth/logout":
            return self.portal_proxy("POST", route, False)

        if route in ("/api/portal/chamados", "/api/portal/contratacao", "/api/portal/briefings", "/api/portal/reivindicar-pedido", "/api/portal/workspace", "/api/admin/agent-run", "/api/public/contato"):
            return self.portal_proxy("POST", route, route != "/api/public/contato")

        if route not in ("/auth/login", "/auth/google", "/auth/register", "/auth/verify-email", "/auth/resend-verification", "/auth/forgot-password", "/auth/reset-password"):
            return self.send_error(403)

        if not self._check_host_origin():
            return

        if self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        if self.headers.get("Transfer-Encoding"):
            return self.send_error(400)
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self.send_error(400)
        if not 2 <= length <= 16384:
            return self.send_error(413)

        self.connection.settimeout(15)
        try:
            data = self.rfile.read(length)
            obj = json.loads(data)
            if not isinstance(obj, dict):
                return self.send_error(400)
        except Exception:
            return self.send_error(400)

        connection = http.client.HTTPConnection("127.0.0.1", 3101, timeout=15)
        try:
            connection.request("POST", route, body=data, headers={"Content-Type": "application/json", "Accept": "application/json"})
            result = connection.getresponse()
            status = result.status
            body = result.read(262145)
            response_type = result.getheader("Content-Type", "application/json")
            if len(body) > 262144:
                return self.send_error(502)
            if (status >= 500 and not (status == 503 and route in ("/auth/forgot-password", "/auth/register", "/auth/resend-verification"))) or 300 <= status < 400:
                return self.send_error(502)
            if not response_type.lower().startswith("application/json"):
                return self.send_error(502)

            extra = []
            if route in ("/auth/login","/auth/google") and status == 200:
                try:
                    parsed = json.loads(body)
                    tok = parsed.get("token") or (parsed.get("data") or {}).get("token") or parsed.get("accessToken")
                    if isinstance(tok, str) and re.fullmatch(r"[A-Za-z0-9._-]{20,4096}", tok):
                        extra.append(("Set-Cookie", f"gaia_auth_session={tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800"))
                except Exception:
                    pass
            return self.send_content(status, body, response_type, False, extra)
        except Exception:
            return self.send_error(502)
        finally:
            connection.close()


ProjectSupportHandler = Handler
ThreadingHTTPServer(("127.0.0.1", 8092), ProjectSupportHandler).serve_forever()
