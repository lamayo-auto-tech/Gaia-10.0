import hashlib, http.client, ipaddress, json, re, threading, time, urllib.parse, logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

PUBLIC = 'https://gaia.lamayoai.com'
PUBLIC_ORIGINS = frozenset((PUBLIC, 'https://igmixxbch2.execute-api.us-east-1.amazonaws.com'))
STATIC = {'/assets/gaia-inline-1.js','/assets/gaia-inline-2.js','/gaia-mobile-lite.js','/gaia-lang-pref.js','/assets/index-DYuQTR4L.js','/assets/index-BKx4-C4F.css',
    '/cliente.html', '/gaia-planos-cliente-20261215.js','/auth-app.js', '/cliente.js', '/cliente.css',
    '/recuperar.html', '/recuperar.js',
    '/gaia-nexus.css', '/gaia-nexus.js',
    '/auth/google/callback','/auth/google/callback','/cadastro.html','/termos.html','/privacidade.html', '/cadastro.css', '/cadastro.js',
    '/confirmar-email.html', '/confirmar-email.js',
    '/admin.html', '/admin.css', '/admin.js',
    '/gaia-experience.js', '/gaia-home-i18n-20261215.js', '/pandora-one-real-20261215.png', '/gaia-experience.css', '/gaia-experience-worker.js',
}
PRIVATE_GET = {
    '/auth/me', '/api/portal/resumo', '/api/portal/detalhes',
    '/api/portal/entregas', '/api/portal/pedidos', '/api/portal/assinatura',
    '/api/admin/overview','/api/admin/expansion','/api/admin/expansion.csv', '/api/admin/users', '/api/client/admin/users', '/api/portal/lgpd/export',
}
POST_ROUTES = {
    '/auth/google',
    '/auth/login', '/auth/logout', '/auth/register', '/auth/verify-email',
    '/auth/resend-verification', '/auth/forgot-password', '/auth/reset-password',
    '/api/portal/chamados', '/api/portal/contratacao', '/api/portal/briefings',
    '/api/portal/reivindicar-pedido', '/api/portal/workspace',
    '/api/public/contato', '/api/admin/agent-run', '/api/admin/users/delete', '/api/portal/lgpd/delete',
}
AUTH_POST = {
    '/api/portal/chamados', '/api/portal/contratacao', '/api/portal/briefings',
    '/api/portal/reivindicar-pedido', '/api/portal/workspace', '/api/admin/agent-run', '/api/admin/users/delete', '/api/portal/lgpd/delete',
}
BEARER_RE = re.compile(r'Bearer [A-Za-z0-9._-]{20,4096}')
COOKIE_RE = re.compile(r'(?:^|;\s*)gaia_auth_session=([A-Za-z0-9._-]{20,4096})(?:;|$)')
DOWNLOAD_FILE_RE = re.compile(r'/api/portal/entregas/[a-f0-9]{64}')

# Pandora One: rotas explicitamente permitidas, sem proxy generico.
PANDORA_STATIC = {
    '/pandora-one/icon-512.png': '/icon-512.png',
    '/pandora-one/icon-192.png': '/icon-192.png',
    '/pandora-one/sw.js': '/sw.js',
    '/pandora-one/manifest.webmanifest': '/manifest.webmanifest',
    '/': '/',
    '/favicon.ico': '/favicon.ico',
    '/apple-touch-icon.png': '/apple-touch-icon.png',
    '/pandora-one/icon-maskable-512.png': '/icon-maskable-512.png',
    '/manifest.webmanifest': '/manifest.webmanifest',
    '/sw.js': '/sw.js',
    '/pandora-one': '/',
    '/pandora-one/': '/',
    '/pandora-one/style.css': '/style.css',
    '/pandora-one/app.js': '/app.js',
    '/pandora-one/openhands-ui.js': '/openhands-ui.js',
}
PANDORA_API = {
    '/api/pandora-one/session': ('GET', '/v1/session'),
    '/api/pandora-one/conversations': ('GET', '/v1/conversations'),
    '/api/pandora-one/projects': ('GET', '/v1/projects'),
    '/api/pandora-one/conversations/new': ('POST', '/v1/conversations/new'),
    '/api/pandora-one/conversations/history': ('POST', '/v1/conversations/history'),
    '/api/pandora-one/conversations/rename': ('POST', '/v1/conversations/rename'),
    '/api/pandora-one/conversations/delete': ('POST', '/v1/conversations/delete'),
    '/api/pandora-one/chat': ('POST', '/v1/chat'),
    '/api/pandora-one/chat/status': ('POST', '/v1/chat/status'),
    '/api/pandora-one/antigravity/plan': ('POST', '/v1/antigravity/plan'),
    '/api/pandora-one/antigravity/status': ('POST', '/v1/antigravity/status'),
    '/api/pandora-one/control/status': ('GET', '/v1/control/status'),
    '/api/pandora-one/developer': ('POST', '/v1/developer'),
    '/api/pandora-one/developer/status': ('POST', '/v1/developer/status'),
    '/api/pandora-one/developer/execute': ('POST', '/v1/developer/execute'),
    '/api/pandora-one/developer/selfdev': ('POST', '/v1/developer/selfdev'),
    '/api/pandora-one/developer/admin-run': ('POST', '/v1/developer/admin-run'),
    '/api/pandora-one/developer/admin-run/status': ('POST', '/v1/developer/admin-run/status'),
    '/api/pandora-one/developer/admin-run/cancel': ('POST', '/v1/developer/admin-run/cancel'),
    '/api/pandora-one/developer/desktop': ('POST', '/v1/developer/desktop'),
    '/api/pandora-one/guardian/report': ('GET', '/v1/guardian/report'),
    '/api/pandora-one/voice/transcribe': ('POST', '/v1/voice/transcribe'),
    '/api/pandora-one/voice/tts': ('POST', '/v1/voice/tts'),
    '/api/pandora-one/files/upload': ('POST', '/v1/files/upload'),
    '/api/pandora-one/creative/generate': ('POST', '/v1/creative/generate'),
    '/api/pandora-one/creative/status': ('POST', '/v1/creative/status'),
    '/api/pandora-one/openhands/run': ('POST', '/v1/openhands/run'),
    '/api/pandora-one/openhands/runs': ('GET', '/v1/openhands/runs'),
    '/api/pandora-one/video/queue': ('POST', '/v1/video/queue'),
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

    def log_message(self, format, *args):
        logging.info("portal client=%s %s", self.client_address[0], format % args)

    def fail(self, code):
        raw = json.dumps({'success': False}).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Connection', 'close')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(raw)
        self.close_connection = True

    def _handle_alias(self, method):
        parsed = urllib.parse.urlsplit(self.path)
        _alias = {
            '/planos.html': '/planos',
            '/planos/': '/planos',
            '/assinaturas.html': '/assinaturas',
            '/login': '/cliente.html',
            '/login.html': '/cliente.html',
            '/cliente': '/cliente.html',
            '/cadastro': '/cadastro.html',
            '/admin': '/admin.html',
            '/termos': '/termos.html',
            '/privacidade': '/privacidade.html',
            '/checkout': '/contratar',
        }.get(parsed.path)
        if _alias:
            loc = _alias + ('?' + parsed.query if parsed.query else '')
            self.send_response(302)
            self.send_header('Location', loc)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return True
        return False

    def do_HEAD(self):
        if self._handle_alias('HEAD'):
            return
        self.proxy('HEAD')

    def do_GET(self):
        if self._handle_alias('GET'):
            return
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
        _HTML_LANG_PATHS = {'/', '/planos', '/assinaturas', '/contratar', '/pandora-one', '/pandora-one/', '/cliente.html', '/cadastro.html', '/admin.html', '/termos.html', '/privacidade.html', '/recuperar.html', '/confirmar-email.html'}
        if path.query and path.path != '/auth/google/callback' and not (path.path in (STATIC | set(PANDORA_STATIC)) and re.fullmatch(r'v=[a-zA-Z0-9._-]{1,80}', path.query)) and not (path.path in _HTML_LANG_PATHS and re.fullmatch(r'(?:lang=(?:pt|en)|plan=[a-z0-9_-]{1,40})(?:&(?:lang=(?:pt|en)|plan=[a-z0-9_-]{1,40}))?', path.query)) and not (path.path in ('/api/admin/users', '/api/client/admin/users') and re.fullmatch(r'((search=[A-Za-z0-9@._%+-]{0,120}|limit=[0-9]{1,3}|offset=[0-9]{1,6})&?){0,3}', path.query)):
            return self.fail(400)
        if method in ('GET', 'HEAD') and path.path not in (STATIC | PRIVATE_GET | PANDORA_GET | set(PANDORA_STATIC)) and not is_download_file:
            return self.fail(405)
        if method == 'POST' and path.path not in (POST_ROUTES | PANDORA_POST):
            return self.fail(405)

        origin = self.headers.get('Origin')
        if origin and origin not in PUBLIC_ORIGINS:
            return self.fail(403)
        if method == 'POST' and origin not in PUBLIC_ORIGINS:
            return self.fail(403)

        headers = {'Host': '127.0.0.1:8092', 'Accept': 'application/json,text/html,application/zip,*/*'}
        _fwd_ip = str(self.client_address[0])
        _xff = self.headers.get('X-Forwarded-For', '')
        if _xff:
            _cand = _xff.split(',')[0].strip()
            try:
                _fwd_ip = str(ipaddress.ip_address(_cand))
            except ValueError:
                pass
        headers['X-Gaia-Client-IP'] = _fwd_ip
        if origin:
            headers['Origin'] = 'http://127.0.0.1:8092'
        if self.headers.get('Cookie'):
            headers['Cookie'] = self.headers.get('Cookie')

        token = self._resolve_bearer()
        guest_ok = path.path in ('/api/pandora-one/session','/api/pandora-one/chat','/api/pandora-one/chat/status','/api/pandora-one/conversations/new','/api/pandora-one/developer','/api/pandora-one/developer/status','/api/pandora-one/antigravity/plan','/api/pandora-one/antigravity/status','/api/pandora-one/voice/tts')
        needs_auth = not guest_ok and (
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
                    max_size = 8_000_000 if path.path == '/api/pandora-one/files/upload' else 2_100_000 if path.path == '/api/pandora-one/voice/transcribe' else 262_144 if path.path.startswith('/api/pandora-one/developer') else 32768
                    if not 2 <= size <= max_size:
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

            post_limit = 10 if path.path in ('/api/pandora-one/voice/transcribe','/api/pandora-one/files/upload') else 5 if path.path == '/api/pandora-one/creative/generate' else 600 if path.path in ('/api/pandora-one/chat/status','/api/pandora-one/developer/status','/api/pandora-one/antigravity/status') else 120
            if not limiter.allow(('post', path.path), post_limit, 60):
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

        if path.path == '/':
            upstream_port = 18082
            upstream_path = '/tax/experiencia/'
        elif path.path.startswith('/assets/') or path.path in ('/gaia-mobile-lite.js','/gaia-lang-pref.js'):
            upstream_port = 8092
            upstream_path = path.path
        elif is_pandora_static:
            upstream_port = 18742
            upstream_path = PANDORA_STATIC[path.path]
        elif pandora_route:
            upstream_port = 18741
            upstream_path = pandora_route[1]
        elif path.path in ('/api/admin/users','/api/client/admin/users','/api/admin/users/delete','/api/admin/expansion','/api/admin/expansion.csv','/api/portal/lgpd/export','/api/portal/lgpd/delete'):
            upstream_port = 8093
            upstream_path = path.path + ('?' + path.query if path.query else '')
        else:
            upstream_port = 8092
            upstream_path = path.path + ('?' + path.query if path.query else '')

        headers['Host'] = f'127.0.0.1:{upstream_port}'
        if origin:
            headers['Origin'] = f'http://127.0.0.1:{upstream_port}'

        upstream_timeout = 1000 if path.path == '/api/pandora-one/chat' else 130 if path.path == '/api/pandora-one/voice/transcribe' else 65 if path.path == '/api/pandora-one/voice/tts' else 95 if path.path == '/api/pandora-one/developer/desktop' else 70 if path.path == '/api/pandora-one/files/upload' else 90 if path.path == '/api/pandora-one/openhands/run' else 45 if path.path == '/api/pandora-one/developer/admin-run' else 25
        conn = http.client.HTTPConnection('127.0.0.1', upstream_port, timeout=upstream_timeout)
        try:
            upstream_method = 'GET' if method == 'HEAD' else method
            conn.request(upstream_method, upstream_path, body=body, headers=headers)
            r = conn.getresponse()
            max_bytes = 4000000 if (is_download_file or path.path == '/api/pandora-one/voice/tts') else 2000000
            raw = r.read(max_bytes + 1)
            if len(raw) > max_bytes or 300 <= r.status < 400 or r.status >= 500:
                logging.error("pandora_upstream_failure route=%s upstream_status=%s response_bytes=%s", path.path if path.path.startswith('/api/pandora-one/') else 'non-pandora', r.status, len(raw))
                return self.fail(503)
            mime = r.getheader('Content-Type', 'application/octet-stream')
            base_mime = mime.split(';')[0].lower().strip()
            allowed = {'text/html', 'text/css', 'text/csv', 'application/javascript', 'text/javascript', 'application/json', 'application/manifest+json', 'image/png', 'image/x-icon', 'image/vnd.microsoft.icon', 'image/svg+xml'}
            if is_download_file and r.status == 200:
                allowed = {'application/zip'}
            if base_mime not in allowed:
                return self.fail(502)
            if path.path not in STATIC and not is_pandora_static and not is_download_file and not mime.lower().startswith('application/json') and not (path.path == '/api/admin/expansion.csv' and base_mime == 'text/csv'):
                return self.fail(502)

            # Canonical cache & security headers (no runtime HTML/JS overlay injection)
            is_versioned_asset = (
                base_mime in {'text/css', 'application/javascript', 'text/javascript', 'image/png', 'image/svg+xml', 'image/x-icon'}
                and bool(re.fullmatch(r'v=[a-zA-Z0-9._-]{1,80}', path.query or ''))
            )
            cache_ctrl = (
                'private, no-store' if is_download_file
                else 'public, max-age=31536000, immutable' if is_versioned_asset
                else 'no-store'
            )
            is_pandora_route = path.path.startswith('/pandora-one')
            perm_policy = (
                'camera=(), microphone=(self), geolocation=(), payment=()'
                if is_pandora_route
                else 'camera=(), microphone=(), geolocation=(), payment=()'
            )
            self.send_response(r.status)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(raw)))
            self.send_header('Cache-Control', cache_ctrl)
            self.send_header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
            self.send_header('Permissions-Policy', perm_policy)
            self.send_header('Connection', 'close')
            if path.path in ('/sw.js', '/pandora-one/sw.js'):
                self.send_header('Service-Worker-Allowed', '/')

            disp = r.getheader('Content-Disposition')
            if is_download_file and disp:
                self.send_header('Content-Disposition', disp)

            for sc in r.headers.get_all('Set-Cookie', []):
                if '; Secure' not in sc:
                    sc = sc + '; Secure'
                self.send_header('Set-Cookie', sc)

            csp = r.getheader('Content-Security-Policy')
            if csp and path.path in ('/planos','/assinaturas','/tax','/tax/app','/cliente.html','/cadastro.html') and "script-src 'self'" not in csp:
                csp = csp.replace('script-src ', "script-src 'self' ", 1)
            if csp:
                self.send_header('Content-Security-Policy', csp)
            elif mime.lower().startswith('text/html'):
                self.send_header(
                    'Content-Security-Policy',
                    "default-src 'self'; frame-src 'self' https://accounts.google.com; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; script-src 'self' https://accounts.google.com; style-src 'self' 'unsafe-inline' https://accounts.google.com; connect-src 'self' https://accounts.google.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
                )
            self.end_headers()
            if method != 'HEAD':
                self.wfile.write(raw)
        except (OSError, http.client.HTTPException):
            logging.exception("portal_upstream_connection_failed route=%s", path.path if path.path.startswith('/api/pandora-one/') else 'non-pandora')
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
