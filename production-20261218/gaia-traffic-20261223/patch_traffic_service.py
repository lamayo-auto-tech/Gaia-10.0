#!/usr/bin/env python3
"""Contador v4: googlebot separado + monitor interno (2026-12-25,
ordem David). Patch idempotente sobre o traffic_service.py em
producao, sem remover nada existente."""
import pathlib, sys
p = pathlib.Path(sys.argv[1] if len(sys.argv) > 1
                 else "/opt/gaia-traffic/traffic_service.py")
t = p.read_text(encoding="utf-8")
changed = []
if '"googlebot"' not in t.split("KINDS")[1][:120]:
    old = 'KINDS = ("human", "bot", "internal", "unknown")'
    assert old in t, "KINDS nao encontrado"
    t = t.replace(old, 'KINDS = ("human", "googlebot", "bot", '
                       '"internal", "unknown")', 1)
    changed.append("kinds")
if "gaia-readiness" not in t:
    anchor = r'"betteruptime|freshping|monitis|wormly",'
    assert anchor in t, "internal regex nao encontrada"
    t = t.replace(anchor,
                  r'"betteruptime|freshping|monitis|wormly|gaia-readiness|"'
                  "\n    r\"readiness|public-readiness|site-monitor|"
                  "uptime-check\",", 1)
    changed.append("internal-re")
if "google-inspectiontool" not in t:
    old = """    if ip in ("127.0.0.1", "::1") or _INTERNAL_RE.search(ua):
        return "internal\""""
    assert old in t, "classify nao encontrado"
    t = t.replace(old, old + """
    if "googlebot" in ua.lower() or "google-inspectiontool" in ua.lower():
        return "googlebot\"""", 1)
    changed.append("classify-googlebot")
t = t.replace('"version": 3,', '"version": 4,')
t = t.replace('{"status": "ok", "version": 3}',
              '{"status": "ok", "version": 4}')
if changed:
    p.write_text(t, encoding="utf-8")
print("traffic v4 patch:", ",".join(changed) or "already-applied")
