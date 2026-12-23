#!/usr/bin/env python3
"""Anexa beacon aos JS ja carregados pelas paginas publicas (2026-12-23).
Motivo: Lambda serve snapshot antigo de gaia-lang-pref.js/HTML e reescreve
versoes; cadastro.js/gaia-my-projects.js/admin.js propagam frescos.
Dedupe no beacon evita hit duplicado se varios arquivos carregarem.
Invisivel, sem cookie/terceiros, sem aparencia/precos/pagamentos."""
import pathlib
BEACON = pathlib.Path("/tmp/gaia-traffic-beacon.js").read_text(encoding="utf-8")
TARGETS = [
    "/opt/gaia-nemisis-client/current/cadastro.js",
    "/opt/gaia-nemisis-client/current/cliente.js",
    "/opt/gaia-nemisis-client/current/gaia-my-projects.js",
    "/opt/gaia-nemisis-client/current/gaia-nexus.js",
    "/opt/gaia-nemisis-client/current/gaia-onda2.js",
    "/opt/gaia-nemisis-client/current/gaia-experience.js",
    "/opt/pandora-one/ui-v1/app.js",
    "/opt/pandora-one/ui-v1/openhands-ui.js",
]
for name in TARGETS:
    p = pathlib.Path(name)
    if not p.exists():
        print(name, "missing"); continue
    t = p.read_text(encoding="utf-8", errors="strict")
    if "__gaiaTrafficBeaconSent" in t:
        print(name, "already"); continue
    p.write_text(t.rstrip() + "\n;\n" + BEACON, encoding="utf-8")
    print(name, "beacon-anexado")
