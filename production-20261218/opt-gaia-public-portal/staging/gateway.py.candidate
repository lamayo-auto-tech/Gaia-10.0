import hashlib, http.client, json, re, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PUBLIC = 'https://gaia.lamayoai.com'
PUBLIC_ORIGINS = frozenset((PUBLIC, 'https://igmixxbch2.execute-api.us-east-1.amazonaws.com'))
STATIC = {
    '/cliente.html', '/cliente.js', '/cliente.css',
    '/recuperar.html', '/recuperar.js',
    '/gaia-nexus.css', '/gaia-nexus.js',
    '/cadastro.html', '/cadastro.css', '/cadastro.js',
    '/confirmar-email.html', '/confirmar-email.js',
    '/admin.html', '/admin.css', '/admin.js',
}
PRIVATE_GET = {
    '/auth/me', '/api/portal/resumo', '/api/portal/detalhes',
    '/api/portal/entregas', '/api/portal/pedidos', '/api/portal/assinatura',
    '/api/admin/overview',
}
POST_ROUTES = {
    '/auth/login', '/auth/logout', '/auth/register', '/auth/verify-email',
    '/auth/resend-verification', '/auth/forgot-password', '/auth/reset-password',
    '/api/portal/chamados', '/api/portal/contratacao', '/api/portal/briefings',
    '/api/portal/reivindicar-pedido', '/api/portal/workspace',
    '/api/public/contato', '/api/admin/agent-run',
}
AUTH_POST = {
    '/api/portal/chamados', '/api/portal/contratacao', '/api/portal/briefings',
    '/api/portal/reivindicar-pedido', '/api/portal/workspace', '/api/admin/agent-run',
}
BEARER_RE = re.compile(r'Bearer [A-Za-z0-9._-]{20,4096}')
COOKIE_RE = re.compile(r'(?:^|;\s*)gaia_auth_session=([A-Za-z0-9._-]{20,4096})(?:;|$)')
DOWNLOAD_FILE_RE = re.compile(r'/api/portal/entregas/[a-f0-9]{64}')

# Pandora One: rotas explicitamente permitidas, sem proxy generico.
PANDORA_STATIC = {
    '/pandora-one': '/',
    '/pandora-one/': '/',
    '/pandora-one/style.css': '/style.css',
    '/pandora-one/app.js': '/app.js',
}
PANDORA_API = {
    '/api/pandora-one/session': ('GET', '/v1/session'),
    '/api/pandora-one/chat': ('POST', '/v1/chat'),
    '/api/pandora-one/control/status': ('GET', '/v1/control/status'),
}
PANDORA_GET = {p for p, (m, _) in PANDORA_API.items() if m == 'GET'}
PANDORA_POST = {p for p, (m, _) in PANDORA_API.items() if m == 'POST'}


class Limiter:
    def __init__(self):
        self.lock = threading.Lock()
        self.rows = {}

    def allow(self, key, limit, window):
        now = time.monotonic()
        with self.lock:
            self.rows = {k: v for k, v in self.rows.items() if now - v[0] < v[2]}
            start, n, w = self.rows.get(key, (now, 0, window))
            if n >= limit:
                return False
            if len(self.rows) >= 4096 and key not in self.rows:
                return False
            self.rows[key] = (start, n + 1, w)
            return True


limiter = Limiter()


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def setup(self):
        super().setup()
        self.connection.settimeout(25)

    def log_message(self, *a):
        pass

    def fail(self, code):
        raw = json.dumps({'success': False}).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Connection', 'close')
        self.end_headers()
        self.wfile.write(raw)
        self.close_connection = True

    def do_GET(self):
        self.proxy('GET')

    def do_POST(self):
        self.proxy('POST')

    def _resolve_bearer(self):
        tok = self.headers.get('Authorization', '')
        if BEARER_RE.fullmatch(tok):
            return tok
        cookie = self.headers.get('Cookie', '')
        m = COOKIE_RE.search(cookie)
        if m:
            return 'Bearer ' + m.group(1)
        return ''

    def proxy(self, method):
        self.close_connection = True
        path = urllib.parse.urlsplit(self.path)
        if path.scheme or path.netloc or path.fragment:
            return self.fail(404)

        is_download_file = (method == 'GET' and bool(DOWNLOAD_FILE_RE.fullmatch(path.path)))
        is_pandora_static = path.path in PANDORA_STATIC
        pandora_route = PANDORA_API.get(path.path)
        if path.path not in (STATIC | PRIVATE_GET | POST_ROUTES | set(PANDORA_STATIC) | set(PANDORA_API)) and not is_download_file:
            return self.fail(404)
        if path.query and not (path.path in STATIC and re.fullmatch(r'v=[a-zA-Z0-9._-]{1,80}', path.query)):
            return self.fail(400)
        if method == 'GET' and path.path not in (STATIC | PRIVATE_GET | PANDORA_GET | set(PANDORA_STATIC)) and not is_download_file:
            return self.fail(405)
        if method == 'POST' and path.path not in (POST_ROUTES | PANDORA_POST):
            return self.fail(405)

        origin = self.headers.get('Origin')
        if origin and origin not in PUBLIC_ORIGINS:
            return self.fail(403)
        if method == 'POST' and origin not in PUBLIC_ORIGINS:
            return self.fail(403)

        headers = {'Host': '127.0.0.1:8092', 'Accept': 'application/json,text/html,application/zip,*/*'}
        if origin:
            headers['Origin'] = 'http://127.0.0.1:8092'
        if self.headers.get('Cookie'):
            headers['Cookie'] = self.headers.get('Cookie')

        token = self._resolve_bearer()
        needs_auth = (
            path.path in PRIVATE_GET
            or path.path in AUTH_POST
            or path.path in PANDORA_GET
            or path.path in PANDORA_POST
            or is_download_file
        )
        if needs_auth:
            if not token:
                return self.fail(401)
            headers['Authorization'] = token
        elif token:
            headers['Authorization'] = token

        body = None
        if method == 'POST':
            try:
                if self.headers.get('Transfer-Encoding') or len(self.headers.get_all('Content-Length', [])) > 1:
                    return self.fail(400)
                size = int(self.headers.get('Content-Length', '0'))
                if path.path == '/auth/logout' and size == 0:
                    body = b'{}'
                else:
                    if self.headers.get_content_type() != 'application/json':
                        return self.fail(415)
                    if not 2 <= size <= 32768:
                        return self.fail(400)
                    body = self.rfile.read(size)
                    if len(body) != size:
                        return self.fail(400)
                    data = json.loads(body)
                    if not isinstance(data, dict):
                        return self.fail(400)
            except Exception:
                return self.fail(400)
            headers['Content-Type'] = 'application/json'

            if not limiter.allow(('post', path.path), 60, 60):
                return self.fail(429)
            if path.path == '/api/public/contato' and not limiter.allow(('post', '/api/public/contato'), 10, 600):
                return self.fail(429)
            if path.path in ('/auth/login', '/auth/forgot-password', '/auth/register', '/auth/resend-verification', '/api/public/contato'):
                email = (locals().get('data') or {}).get('email')
                if isinstance(email, str) and 1 <= len(email) <= 254:
                    key = hashlib.sha256(email.strip().casefold().encode()).hexdigest()
                    if not limiter.allow((path.path, key), 10, 600):
                        return self.fail(429)
            elif path.path == '/auth/verify-email':
                tok = (locals().get('data') or {}).get('token')
                if isinstance(tok, str) and 20 <= len(tok) <= 512:
                    key = hashlib.sha256(tok.encode()).hexdigest()
                    if not limiter.allow((path.path, key), 10, 600):
                        return self.fail(429)
            elif path.path == '/api/portal/reivindicar-pedido':
                key = hashlib.sha256(token.encode()).hexdigest()
                if not limiter.allow(('claim', key), 12, 600):
                    return self.fail(429)

        if is_pandora_static:
            upstream_port = 18742
            upstream_path = PANDORA_STATIC[path.path]
        elif pandora_route:
            upstream_port = 18741
            upstream_path = pandora_route[1]
        else:
            upstream_port = 8092
            upstream_path = path.path + ('?' + path.query if path.query else '')

        headers['Host'] = f'127.0.0.1:{upstream_port}'
        if origin:
            headers['Origin'] = f'http://127.0.0.1:{upstream_port}'

        upstream_timeout = 130 if path.path == '/api/pandora-one/chat' else 25
        conn = http.client.HTTPConnection('127.0.0.1', upstream_port, timeout=upstream_timeout)
        try:
            conn.request(method, upstream_path, body=body, headers=headers)
            r = conn.getresponse()
            max_bytes = 4000000 if is_download_file else 2000000
            raw = r.read(max_bytes + 1)
            if len(raw) > max_bytes or 300 <= r.status < 400 or r.status >= 500:
                return self.fail(503)
            mime = r.getheader('Content-Type', 'application/octet-stream')
            base_mime = mime.split(';')[0].lower().strip()
            allowed = {'text/html', 'text/css', 'application/javascript', 'text/javascript', 'application/json'}
            if is_download_file and r.status == 200:
                allowed = {'application/zip'}
            if base_mime not in allowed:
                return self.fail(502)
            if path.path not in STATIC and not is_pandora_static and not is_download_file and not mime.lower().startswith('application/json'):
                return self.fail(502)

            self.send_response(r.status)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(raw)))
            self.send_header('Cache-Control', 'private, no-store' if is_download_file else 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('Connection', 'close')

            disp = r.getheader('Content-Disposition')
            if is_download_file and disp:
                self.send_header('Content-Disposition', disp)

            for sc in r.headers.get_all('Set-Cookie', []):
                if '; Secure' not in sc:
                    sc = sc + '; Secure'
                self.send_header('Set-Cookie', sc)

            csp = r.getheader('Content-Security-Policy')
            if csp:
                self.send_header('Content-Security-Policy', csp)
            elif mime.lower().startswith('text/html'):
                self.send_header(
                    'Content-Security-Policy',
                    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
                )
            self.end_headers()
            self.wfile.write(raw)
        except (OSError, http.client.HTTPException):
            try:
                self.fail(502)
            except OSError:
                pass
        finally:
            conn.close()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    slots = threading.BoundedSemaphore(12)

    def process_request(self, req, address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(req)
            return
        try:
            super().process_request(req, address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, req, address):
        try:
            super().process_request_thread(req, address)
        finally:
            self.slots.release()


if __name__ == '__main__':
    with Server(('127.0.0.1', 8094), Handler) as srv:
        srv.serve_forever()
