#!/usr/bin/env python3
"""Read-only checks of the deployed public customer journey; no POST or credentials."""
import json, re, sys
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlsplit

BASE = "https://igmixxbch2.execute-api.us-east-1.amazonaws.com"
EXPECTED_PRICES = {0,3990,7990,14990,1990,3990,4990,2990,9990,99700,49700,249700,350000,19700,9700,79700,14700}
EXPECTED_SKUS = {"free","starter","pro","studio","legendas20","calendario30","auditoria","relatorio","configuracao","site_profissional","landing_page","loja_virtual","sistema_personalizado","ebook_profissional","documentos_pdf","planilhas_inteligentes","identidade_visual","automacao_processos","redacao_comercial"}
class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[]; self.text=[]; self.forms=[]; self.current=None; self.scripts=[]
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag=="a" and a.get("href"): self.links.append(a["href"])
        if tag=="form":
            self.current={"method":a.get("method","get").lower(),"action":a.get("action",""),"skus":[]}
            self.forms.append(self.current)
        if tag=="input" and self.current is not None and a.get("name")=="sku" and a.get("type")=="hidden":
            self.current["skus"].append(a.get("value"))
        if tag=="script" and a.get("src"): self.scripts.append(a["src"])
    def handle_endtag(self,tag):
        if tag=="form": self.current=None
    def handle_data(self,data):
        self.text.append(data)
    def prices(self):
        return {int(re.sub(r"[^0-9]","",v)) for v in re.findall(r"R\$\s*([\d.]+,\d{2})"," ".join(self.text))}
def get(path):
    if not path.startswith("/") or path.startswith("//"): raise ValueError("invalid relative path")
    try:
        with urlopen(Request(BASE+path,headers={"User-Agent":"GAIA-Readiness/1.0"}),timeout=12) as r:
            if urlsplit(r.url).netloc!=urlsplit(BASE).netloc: raise ValueError("unexpected redirect")
            return r.status,r.read(400000).decode("utf8","replace")
    except HTTPError as e: return e.code,""
    except (URLError, TimeoutError, ValueError): return None,""
checks=[]
def check(name,ok,detail=None):
    checks.append({"check":name,"ok":bool(ok),"detail":detail})
pages={}
for path in ["/","/planos","/assinaturas","/contratar","/cliente.html","/recuperar.html"]:
    status,body=get(path); p=Page(); p.feed(body); pages[path]=p
    check("GET "+path,status==200,status)
for path in ["/auth/me","/api/portal/resumo","/api/portal/entregas","/api/portal/detalhes"]:
    status,_=get(path);check("Anonymous access "+path,status in (401,403),status)
for path in ["/planos","/assinaturas","/contratar"]:
    missing=sorted(EXPECTED_PRICES-pages[path].prices())
    check("Expected prices "+path,not missing,{"missing_cents":missing})
for path in ["/","/planos","/assinaturas"]:
    links=pages[path].links
    targets=[urlsplit(x).path for x in links if not urlsplit(x).netloc or urlsplit(x).netloc==urlsplit(BASE).netloc]
    check("Checkout navigation "+path,"/contratar" in targets)
forms=pages["/contratar"].forms
skus={sku for f in forms if f["method"]=="post" and f["action"]=="/contratacao" for sku in f["skus"]}
check("Public checkout form SKUs",skus==EXPECTED_SKUS,{"total":len(skus),"missing":sorted(EXPECTED_SKUS-skus),"unexpected":sorted(skus-EXPECTED_SKUS)})
check("Portal recovery navigation","/recuperar.html" in pages["/cliente.html"].links)
check("Recovery return navigation","/cliente.html" in pages["/recuperar.html"].links)
for path in sorted(set(pages["/cliente.html"].scripts+pages["/recuperar.html"].scripts)):
    if path.startswith("/") and not path.startswith("//"):
        status,_=get(path);check("GET asset "+path,status==200,status)
result={"checked_at":datetime.now(timezone.utc).isoformat(),"scope":"public GET only; no checkout POST, authentication, charge, or delivery","passed":sum(x["ok"] for x in checks),"total":len(checks),"checks":checks}
print(json.dumps(result,ensure_ascii=False,indent=2))
sys.exit(0 if all(x["ok"] for x in checks) else 1)
