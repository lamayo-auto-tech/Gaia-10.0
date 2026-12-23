#!/usr/bin/env python3
"""Insere o beacon na FONTE das paginas Gaia (idempotente, invisivel).
Nao altera aparencia/home 3D/precos/pagamentos: so 1 tag script defer
antes de </body>. Planos/tax sao Lambda: fora (sem publicar Lambda)."""
import pathlib, sys
TAG = '<script src="/gaia-lang-pref.js?v=20261223b1" defer></script>'  # beacon anexado ao gaia-lang-pref.js (rota ja liberada na Lambda; arquivo novo da 404 publico)
FILES = [
    "/opt/gaia-tax/app/tax/http/experiencia/index.html",          # home /
    "/opt/pandora-one/ui-v1/index.html",                          # /pandora-one
    "/opt/gaia-nemisis-client/current/cliente.html",
    "/opt/gaia-nemisis-client/current/cadastro.html",
    "/opt/gaia-nemisis-client/current/termos.html",
    "/opt/gaia-nemisis-client/current/privacidade.html",
]
for name in FILES:
    p = pathlib.Path(name)
    text = p.read_text(encoding="utf-8", errors="strict")
    if "gaia-lang-pref.js?v=20261223b1" in text:
        print(name, "already"); continue
    text = text.replace('<script src="/gaia-traffic-beacon.js?v=20261223b1" defer></script>', "")
    if "</body>" not in text:
        print(name, "SEM </body> - PULADO"); continue
    p.write_text(text.replace("</body>", TAG + "</body>", 1), encoding="utf-8")
    print(name, "beacon-inserido")
