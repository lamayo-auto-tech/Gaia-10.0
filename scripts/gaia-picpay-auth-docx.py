#!/usr/bin/env python3
"""PicPay OAuth sandbox check. Reads DOCX secrets only in volatile memory."""
import argparse
import json
import re
import ssl
import sys
import urllib.request
import urllib.error
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ENDPOINT = "https://ecommerce-api.svcp.ppay.me/sandbox/oauth2/token"

def credentials(path):
    if not path.is_file() or path.stat().st_size > 1000000:
        raise ValueError("document unavailable")
    with zipfile.ZipFile(path) as z:
        item = z.getinfo("word/document.xml")
        if item.file_size > 200000:
            raise ValueError("document too large")
        root = ET.fromstring(z.read(item))
    lines = ["".join(t.text or "" for t in p.iter() if t.tag.endswith("}t"))
             for p in root.iter() if p.tag.endswith("}p")]
    content = "\n".join(lines)
    values = []
    for label, pattern in (("client_id", r"[A-Za-z0-9_-]{4,200}"),
                           ("client_secret", r"[A-Za-z0-9_]{4,200}")):
        match = re.search(rf"(?im)^\\s*{label}\\s*:\\s*([^\\s]+)\\s*$", content)
        if not match or not re.fullmatch(pattern, match.group(1)):
            raise ValueError("invalid format")
        values.append(match.group(1))
    return values

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, url):
        raise ValueError("unexpected redirect")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("documento", type=Path)
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    try:
        client_id, client_secret = credentials(args.documento)
    except Exception:
        print("NÃO CONFIRMADO: formato de documento/credenciais incompatível.")
        return 2
    print("Formato PicPay: OK.")
    if args.offline:
        print("Autenticação: NÃO TESTADA (modo offline).")
        return 0
    body = json.dumps(dict(grant_type="client_credentials",
        client_id=client_id, client_secret=client_secret)).encode()
    req = urllib.request.Request(ENDPOINT, data=body,
        headers={"Content-Type":"application/json","Accept":"application/json"},
        method="POST")
    opener = urllib.request.build_opener(
        urllib.request.HTTPSHandler(context=ssl.create_default_context()),
        NoRedirect())
    try:
        with opener.open(req, timeout=12) as response:
            raw = response.read(16385)
            if len(raw)>16384:
                raise ValueError("oversize")
            result = json.loads(raw)
            ok = (response.status==200 and result.get("token_type")=="Bearer"
                and isinstance(result.get("access_token"),str)
                and len(result["access_token"])>=20
                and type(result.get("expires_in")) is int
                and 0<result["expires_in"]<=3600)
    except Exception:
        print("NÃO CONFIRMADO: credenciais recusadas ou falha de rede.")
        return 1
    print("CONFIRMADO: autenticação no PicPay SANDBOX." if ok
          else "NÃO CONFIRMADO: resposta de autenticação inesperada.")
    print("Nenhum Pix, cartão, licença ou cobrança foi criada.")
    return 0 if ok else 1

if __name__=="__main__":
    sys.exit(main())
