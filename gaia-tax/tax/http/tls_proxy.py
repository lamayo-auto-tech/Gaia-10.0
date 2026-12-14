"""Proxy TLS 1.2+ dedicado para GAIA TAX em 172.31.14.15:8446 -> 127.0.0.1:18082."""
import http.client
import os
import signal
import ssl
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

BIND_IP = os.environ.get("GAIA_TAX_TLS_BIND", "172.31.14.15")
BIND_PORT = int(os.environ.get("GAIA_TAX_TLS_PORT", "8446"))
UPSTREAM_HOST = "127.0.0.1"
UPSTREAM_PORT = int(os.environ.get("GAIA_TAX_PORT", "18082"))
MAX_BODY_BYTES = 6 * 1024 * 1024

HOP_BY_HOP = frozenset({
    "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
    "te", "trailers", "transfer-encoding", "upgrade", "content-length", "host",
})


class TLSServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, server_address: tuple[str, int], handler_cls: Any, ssl_ctx: ssl.SSLContext):
        self._ssl_ctx = ssl_ctx
        super().__init__(server_address, handler_cls)

    def get_request(self):
        sock, addr = super().get_request()
        sock.settimeout(26)
        try:
            return self._ssl_ctx.wrap_socket(sock, server_side=True), addr
        except Exception:
            sock.close()
            raise


class ProxyHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        pass

    def _forward(self, method: str) -> None:
        clen = int(self.headers.get("Content-Length") or "0")
        if clen < 0 or clen > MAX_BODY_BYTES:
            self.send_response(413)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        body = self.rfile.read(clen) if clen > 0 else b""
        fwd_hdrs = {
            k: v for k, v in self.headers.items()
            if k.lower() not in HOP_BY_HOP
        }
        conn = http.client.HTTPConnection(UPSTREAM_HOST, UPSTREAM_PORT, timeout=24)
        try:
            conn.request(method, self.path, body=(body if clen > 0 else None), headers=fwd_hdrs)
            resp = conn.getresponse()
            data = resp.read(MAX_BODY_BYTES + 1)
            if len(data) > MAX_BODY_BYTES:
                self.send_response(502)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_response(resp.status)
            for k, v in resp.getheaders():
                if k.lower() not in HOP_BY_HOP:
                    self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if method != "HEAD":
                self.wfile.write(data)
        except Exception:
            self.send_response(503)
            self.send_header("Content-Type", "application/json")
            msg = b'{"error":"TAX_UPSTREAM_UNAVAILABLE"}'
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            if method != "HEAD":
                self.wfile.write(msg)
        finally:
            conn.close()

    def do_GET(self) -> None:
        self._forward("GET")

    def do_POST(self) -> None:
        self._forward("POST")

    def do_HEAD(self) -> None:
        self._forward("HEAD")

    def do_OPTIONS(self) -> None:
        self._forward("OPTIONS")


def main() -> None:
    cred_dir = os.environ["CREDENTIALS_DIRECTORY"]
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(f"{cred_dir}/cert", f"{cred_dir}/key")
    srv = TLSServer((BIND_IP, BIND_PORT), ProxyHandler, ctx)

    def _stop(_sig: int, _frame: Any) -> None:
        srv.shutdown()

    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    print(f"[gaia-tax-tls-proxy] listening on https://{BIND_IP}:{BIND_PORT} -> http://{UPSTREAM_HOST}:{UPSTREAM_PORT}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
