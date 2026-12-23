#!/usr/bin/env python3
"""Patch idempotente v3 do gateway: contador human/bot/internal/unknown.

- _traffic_hit nao descarta mais bot: envia UA/IP/referrer SOMENTE ao
  servico local 127.0.0.1:8097, que classifica e grava so agregado +
  hash com salt diario (IP/UA puros nunca gravados nem logados).
- Sem UA (atras da Lambda) o servico classifica unknown.
- Nao altera HTML/aparencia/home 3D/precos/pagamentos/dominios.
  Sem injecao de script/overlay em runtime.
"""
import pathlib
import sys

GATEWAY = pathlib.Path("/opt/gaia-public-portal/gateway.py")

OLD = '''        ua = user_agent or ""
        # A Lambda entrega UA/query vazios ao gateway (provado 2026-12-23):
        # sem UA nao da para filtrar bot nem deduplicar visitante; a view
        # conta mesmo assim. Com UA real, bot conhecido nao conta.
        if ua and _TRAFFIC_BOT_RE.search(ua):
            return
'''
NEW = '''        ua = user_agent or ""
        # v3 (2026-12-23): bot nao e descartado; o servico local
        # classifica human/bot/internal/unknown. UA/IP/referrer vao
        # so ao 127.0.0.1:8097 e nunca sao gravados (hash c/ salt
        # diario). A Lambda entrega UA vazio -> unknown.
'''
OLD_PAYLOAD = '''            # Sem UA/IP real (atras da Lambda) cada view e um visitante
            # indistinguivel: hash unico, visitors == views (declarado).
            "visitor_hash": hashlib.sha256(
                _TRAFFIC_SALT
                + (f"|{day}|{client_ip}|{ua}".encode() if ua
                   else _secrets.token_bytes(16))).hexdigest(),
'''
NEW_PAYLOAD = '''            "ua": ua[:512],
            "ip": client_ip or "",
            "referrer": (referrer or "")[:512],
'''


def main():
    text = GATEWAY.read_text(encoding="utf-8")
    changed = []
    if "_TRAFFIC_PATHS" not in text:
        raise SystemExit("bloco traffic v2 nao encontrado; rode o patch v2")
    if "classifica human/bot/internal/unknown" not in text:
        if OLD not in text:
            raise SystemExit("trecho bot v2 nao encontrado")
        text = text.replace(OLD, NEW, 1)
        changed.append("classify-v3")
    if '"ua": ua[:512]' not in text:
        if OLD_PAYLOAD not in text:
            raise SystemExit("payload visitor_hash v2 nao encontrado")
        text = text.replace(OLD_PAYLOAD, NEW_PAYLOAD, 1)
        changed.append("payload-v3")
    if changed:
        GATEWAY.write_text(text, encoding="utf-8")
    print("gateway patch v3:", ",".join(changed) or "already-applied")
    return 0


if __name__ == "__main__":
    sys.exit(main())
