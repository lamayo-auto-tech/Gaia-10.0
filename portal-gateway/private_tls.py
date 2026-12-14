import os,ssl,sys
from gateway import Server,Handler
context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.minimum_version=ssl.TLSVersion.TLSv1_2
credentials=os.environ['CREDENTIALS_DIRECTORY']
context.load_cert_chain(credentials+'/cert.pem',credentials+'/key.pem')
class TLS(Server):
    def get_request(self):
        sock,addr=super().get_request();sock.settimeout(8)
        try:return context.wrap_socket(sock,server_side=True),addr
        except Exception:sock.close();raise
with TLS((sys.argv[1],8445),Handler) as srv:srv.serve_forever()
