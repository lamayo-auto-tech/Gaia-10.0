#!/usr/bin/env python3
"""Checks PicPay *chargeback* DOCX credentials without printing or saving them.

Usage:
  python check-picpay-chargeback-docx.py 'Credenciais de contestações.docx'
  python check-picpay-chargeback-docx.py 'Credenciais de contestações.docx' --sandbox-auth

Only use --sandbox-auth when the document came from the PicPay TEST credentials
filter. These credentials do NOT enable Pix checkout or recurring cards.
"""
import argparse
import json
import re
import ssl
import urllib.request
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

HOST = 'https://acquirer-platform.svc.ppay.me/oauth2/token'
READ_HOST = 'https://acquirer-platform.svc.ppay.me/v2/chargebacks'


def docx_credentials(path: Path):
    if not path.is_file() or path.stat().st_size > 1_000_000:
        raise ValueError('invalid DOCX file')
    with zipfile.ZipFile(path) as archive:
        document = archive.getinfo('word/document.xml')
        if document.file_size > 200_000:
            raise ValueError('DOCX too large')
        root = ET.fromstring(archive.read(document))
    paragraphs = [
        ''.join(node.text or '' for node in p.iter() if node.tag.endswith('}t'))
        for p in root.iter() if p.tag.endswith('}p')
    ]
    content = '\n'.join(paragraphs)
    found = []
    for key, aliases in (
        ('client_id', ['client id', 'client_id', 'cliend id', 'cliente id']),
        ('client_secret', ['client secret', 'client_secret', 'cliente secret']),
    ):
        pattern = r'(?im)^\s*(?:' + '|'.join(re.escape(x) for x in aliases) + r')\s*:\s*(\S+)\s*$'
        match = re.search(pattern, content)
        value = match.group(1) if match else ''
        regex = r'[A-Za-z0-9_-]{12,200}' if key == 'client_id' else r'[A-Za-z0-9_]{16,200}'
        if not re.fullmatch(regex, value):
            raise ValueError('credentials missing or malformed')
        found.append(value)
    return found


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        raise ValueError('unexpected redirect')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('docx', type=Path)
    parser.add_argument('--sandbox-auth', action='store_true', help='ONLY for chargeback TEST credentials')
    parser.add_argument('--sandbox-read', action='store_true', help='OAuth + GET on TEST credentials only')
    args = parser.parse_args()
    try:
        client_id, client_secret = docx_credentials(args.docx)
    except Exception:
        print('Formato: não confirmado. Verifique o DOCX no próprio computador.')
        return 2
    print('Formato do documento de contestações: OK.')
    if not (args.sandbox_auth or args.sandbox_read):
        print('Autenticação externa: NÃO TESTADA. Este teste não prova habilitação no PicPay.')
        return 0
    data = json.dumps({'grant_type':'client_credentials', 'client_id':client_id, 'client_secret':client_secret}).encode('utf-8')
    request = urllib.request.Request(HOST, method='POST', data=data,
        headers={'Content-Type':'application/json','Accept':'application/json'})
    opener = urllib.request.build_opener(
        urllib.request.HTTPSHandler(context=ssl.create_default_context()),
        urllib.request.ProxyHandler({}), NoRedirect())
    token = None
    try:
        with opener.open(request, timeout=12) as response:
            blob = response.read(16_385)
            if len(blob) > 16_384:
                raise ValueError('response too large')
            result = json.loads(blob)
            valid = (response.status == 200 and result.get('token_type') == 'Bearer'
                and isinstance(result.get('access_token'), str)
                and len(result['access_token']) >= 20
                and type(result.get('expires_in')) is int
                and 0 < result['expires_in'] <= 3600)
            if valid:
                token = result['access_token']
    except Exception:
        print('Autenticação no sandbox: NÃO CONFIRMADA (rede, credencial ou permissão).')
        return 1
    print('Autenticação no sandbox: CONFIRMADA.' if valid else 'Resposta OAuth: NÃO CONFIRMADA.')
    if not valid:
        return 1
    if args.sandbox_read:
        read_req = urllib.request.Request(READ_HOST, method='GET', headers={
            'Accept': 'application/json', 'Authorization': 'Bearer ' + token,
        })
        try:
            with opener.open(read_req, timeout=12) as response:
                raw = response.read(262_145)
                if len(raw) > 262_144 or response.status != 200:
                    raise ValueError('invalid result')
                cases = json.loads(raw)
                if not isinstance(cases, dict):
                    raise ValueError('unexpected response')
            print('Consulta GET sandbox: CONFIRMADA, sem exibir dados.')
        except Exception:
            print('Consulta GET sandbox: NÃO CONFIRMADA (rede, permissão ou resposta).')
            return 1
    print('Nenhuma contestação, defesa, Pix ou cobrança foi criada.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
