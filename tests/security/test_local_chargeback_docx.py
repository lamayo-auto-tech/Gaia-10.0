"""Safe local, mock-only tests: never use real PicPay secrets or network."""
import contextlib, importlib.util, io, json, pathlib, sys, tempfile, unittest, urllib.request, zipfile
from unittest.mock import patch
SCRIPT=pathlib.Path(__file__).resolve().parents[2]/"scripts"/"check-picpay-chargeback-docx.py"
spec=importlib.util.spec_from_file_location("local_chargeback",SCRIPT)
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
class Response:
    status=200
    def __init__(self,data):self.data=json.dumps(data).encode()
    def __enter__(self):return self
    def __exit__(self,*a):return False
    def read(self,n):return self.data[:n]
class Transport:
    def __init__(self,read=None,invalid=False):self.read=read;self.invalid=invalid;self.calls=[]
    def open(self,req,timeout=12):
        self.calls.append((req.full_url,req.get_method()))
        if req.full_url==mod.HOST:
            return Response({"token_type":"Bearer","access_token":"invalid" if self.invalid else "fake_token_abcdefghijklmnopqrstuvw","expires_in":300})
        if req.full_url==mod.READ_HOST and self.read is not None:return Response(self.read)
        raise RuntimeError("PRIVATE_PROVIDER_FAILURE")
class SafeCheck(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.path=pathlib.Path(self.tmp.name)/"fixture.docx"
        self.secret="NOT_REAL_CREDENTIAL_ABCDEFGHIJKLMNOP"
        xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Cliend id : 00000000-0000-4000-a000-000000000000</w:t></w:r></w:p><w:p><w:r><w:t>Cliente secret : '+self.secret+'</w:t></w:r></w:p></w:body></w:document>'
        with zipfile.ZipFile(self.path,"w") as z:z.writestr("word/document.xml",xml)
    def runcheck(self,args,transport):
        out=io.StringIO()
        with patch.object(sys,"argv",["test.py",str(self.path),*args]),patch.object(urllib.request,"build_opener",return_value=transport),contextlib.redirect_stdout(out):
            status=mod.main()
        self.assertNotIn(self.secret,out.getvalue())
        self.assertNotIn("PRIVATE_PROVIDER_FAILURE",out.getvalue())
        return status,out.getvalue()
    def test_offline(self):
        t=Transport();code,output=self.runcheck([],t)
        self.assertEqual(code,0);self.assertEqual(t.calls,[]);self.assertIn("NÃO TESTADA",output)
    def test_auth_only(self):
        t=Transport();code,_=self.runcheck(["--sandbox-auth"],t)
        self.assertEqual(code,0);self.assertEqual(t.calls,[(mod.HOST,"POST")])
    def test_read_only(self):
        t=Transport(read={"content":[{"name":"PRIVATE_CARDHOLDER"}]})
        code,output=self.runcheck(["--sandbox-read"],t)
        self.assertEqual(code,0);self.assertEqual(t.calls,[(mod.HOST,"POST"),(mod.READ_HOST,"GET")]);self.assertNotIn("PRIVATE_CARDHOLDER",output)
    def test_oauth_failure(self):
        t=Transport(invalid=True);code,_=self.runcheck(["--sandbox-auth"],t)
        self.assertEqual(code,1);self.assertEqual(len(t.calls),1)
    def test_read_failure(self):
        t=Transport();code,_=self.runcheck(["--sandbox-read"],t)
        self.assertEqual(code,1);self.assertEqual(len(t.calls),2)
if __name__=="__main__":unittest.main()
