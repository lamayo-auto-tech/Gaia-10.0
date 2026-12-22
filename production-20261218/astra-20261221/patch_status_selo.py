#!/usr/bin/env python3
"""Selo reflete realidade: stage ready + entrega (.exe/video/imagem/arquivos)
=> passed, mesmo se erro intermediario ficou registrado. Historico preservado."""
import pathlib, shutil, time, json, glob
p = pathlib.Path("/opt/gaia-developer/openhands_runner.py")
shutil.copy2(p, "/root/backup-runner-status-" + time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()) + ".py")
s = p.read_text(encoding="utf-8")
helper = '''
def _effective_status(rec: dict[str, Any]) -> str:
    status = rec.get("status") or ""
    if status == "failed" and rec.get("stage") == "ready":
        ei = rec.get("exe_info") or {}
        vi = rec.get("video_info") or {}
        ii = rec.get("image_info") or {}
        delivered = (
            ei.get("status") == "ready" or ei.get("available")
            or vi.get("available") or ii.get("status") == "ready"
            or bool(rec.get("files_changed")) or bool(rec.get("files_meta"))
        )
        if delivered:
            return "passed"
    return status

'''
anchor = "def _public_run_view(rec: dict[str, Any]) -> dict[str, Any]:"
assert anchor in s and "_effective_status" not in s
s = s.replace(anchor, helper + anchor, 1)
s = s.replace('        "status": rec.get("status"),\n        "error": rec.get("error") or "",',
              '        "status": _effective_status(rec),\n        "error": rec.get("error") or "",', 1)
p.write_text(s, encoding="utf-8")
# backfill registros divergentes sem apagar historico de erro
fixed = []
for fp in glob.glob("/var/lib/gaia-openhands/runs/2026*.json"):
    try:
        rec = json.loads(pathlib.Path(fp).read_text(encoding="utf-8"))
    except Exception:
        continue
    ei = rec.get("exe_info") or {}
    if rec.get("status") == "failed" and rec.get("stage") == "ready" and (ei.get("status") == "ready" or ei.get("available")):
        rec["status_history"] = (rec.get("status_history") or []) + [{"from": "failed", "to": "passed", "reason": "entrega pronta (.exe ready), erro intermediario preservado em error"}]
        rec["status"] = "passed"
        rec["progress"] = "Programa pronto em Meus Projetos."
        rec["progress_pct"] = 100
        pathlib.Path(fp).write_text(json.dumps(rec, ensure_ascii=False), encoding="utf-8")
        fixed.append(rec.get("run_id"))
print("status selo patch ok; corrigidos:", fixed)
