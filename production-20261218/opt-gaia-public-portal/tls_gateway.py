import os,ssl
from pathlib import Path
from gateway import Server,Handler
ip='172.31.14.15'
credentials=Path(os.environ['CREDENTIALS_DIRECTORY'])
ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.minimum_version=ssl.TLSVersion.TLSv1_2
ctx.load_cert_chain(credentials/'tls.crt',credentials/'tls.key')
# Handshake per request in the worker thread; avoid blocking the accept loop.
class TLSHandler(Handler):
    def setup(self):
        self.request.settimeout(10)
        self.request=ctx.wrap_socket(self.request,server_side=True)
        super().setup()
with Server((ip,8444),TLSHandler) as srv:
    srv.serve_forever()
