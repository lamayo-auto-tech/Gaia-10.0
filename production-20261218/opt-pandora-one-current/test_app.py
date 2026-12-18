import unittest,tempfile,json,base64,hmac
from pathlib import Path
import app
S=b"local-test-only"
def enc(b): return base64.urlsafe_b64encode(b).decode().rstrip("=")
def token(c):
    a=enc(json.dumps({"alg":"HS256","typ":"JWT"}).encode()); b=enc(json.dumps(c).encode()); return a+"."+b+"."+enc(hmac.digest(S,(a+"."+b).encode(),"sha256"))
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); app.DB=Path(self.tmp.name)/"test.db"; app.init(); self.c={"iss":"gaia-portal","aud":"pandora-one","sub":"user1","tenant":"t1","role":"subscriber","iat":100,"exp":200}
    def tearDown(self): self.tmp.cleanup()
    def test_valid(self): self.assertEqual(app.identity(token(self.c),S,150),self.c)
    def test_expired(self):
        with self.assertRaises(ValueError): app.identity(token(self.c),S,200)
    def test_wrong_secret(self):
        with self.assertRaises(ValueError): app.identity(token(self.c),b"bad",150)
    def test_wrong_audience(self):
        with self.assertRaises(ValueError): app.identity(token(dict(self.c,aud="other")),S,150)
    def test_subscriber_no_proposal(self):
        with self.assertRaises(PermissionError): app.propose(self.c,"pandora-control","test")
    def test_admin_queue_only(self):
        pid=app.propose(dict(self.c,role="admin"),"pandora-control","test")
        with app.db() as d: self.assertEqual(d.execute("SELECT state FROM proposals WHERE id=?",(pid,)).fetchone(),("pending_review",))
    def test_unknown_target(self):
        with self.assertRaises(ValueError): app.propose(dict(self.c,role="admin"),"other","test")
    def test_chat_uses_independent_local_fallback_without_spot(self):
        targets=app._chat_stream_targets(app.CHAT_LLM_URL,app.FAST_MODEL,app.CHAT_FALLBACK_LLM_URL,spot_reachable=False)
        self.assertEqual(targets,[("http://127.0.0.1:11436/api/chat",app.FAST_MODEL),("http://127.0.0.1:11434/api/chat",app.FAST_MODEL)])
        self.assertFalse(any(url==app.SPOT_OLLAMA_URL for url,_ in targets))
    def test_empty_chat_completion_advances_to_local_fallback(self):
        self.assertTrue(app._should_failover_empty("",0,2))
        self.assertTrue(app._should_failover_empty("   ",0,2))
        self.assertFalse(app._should_failover_empty("Resposta válida",0,2))
        self.assertFalse(app._should_failover_empty("",1,2))
if __name__=="__main__": unittest.main()
