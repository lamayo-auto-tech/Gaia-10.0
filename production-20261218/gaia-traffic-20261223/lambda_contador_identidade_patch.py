#!/usr/bin/env python3
"""Lambda customer-portal: repassa identidade do visitante ao gateway
para o contador classificar humano/Googlebot/robo/desconhecido
(2026-12-25, ordem David "resolve assim, sem tocar no resto da Gaia").

Diff minimo no proxy principal: alem de Origin/Authorization/Cookie,
repassa User-Agent, Referer, Accept-Language e X-Forwarded-For com o
IP original (requestContext). IP/UA brutos nunca sao gravados pelo
contador (so hash com salt diario rotativo no servico local).
Fail-open: erro ao extrair identidade nunca derruba a pagina.
Nenhuma rota/preco/pagamento/aparencia alterados."""
import pathlib, sys
p = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "index.py")
t = p.read_text(encoding="utf-8")
old = """    if incoming.get('origin'):headers['Origin']=incoming['origin']
    if incoming.get('authorization'):headers['Authorization']=incoming['authorization']"""
new = """    if incoming.get('origin'):headers['Origin']=incoming['origin']
    if incoming.get('authorization'):headers['Authorization']=incoming['authorization']
    # gaia-contador-identidade-v1 (David 2026-12-25): identidade p/ contador
    try:
        if incoming.get('user-agent'):headers['User-Agent']=incoming['user-agent'][:512]
        if incoming.get('referer'):headers['Referer']=incoming['referer'][:512]
        if incoming.get('accept-language'):headers['Accept-Language']=incoming['accept-language'][:80]
        _rc=event.get('requestContext') or {}
        _src=((_rc.get('http') or {}).get('sourceIp') or (_rc.get('identity') or {}).get('sourceIp') or '')
        if _src:headers['X-Forwarded-For']=str(_src)[:64]
    except Exception:
        pass"""
if "gaia-contador-identidade-v1" in t:
    print("lambda contador patch: already-applied")
elif old in t:
    p.write_text(t.replace(old, new, 1), encoding="utf-8")
    print("lambda contador patch: applied")
else:
    raise SystemExit("anchor proxy Lambda nao encontrado")
