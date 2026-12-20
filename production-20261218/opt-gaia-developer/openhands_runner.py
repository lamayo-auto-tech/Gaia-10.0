#!/usr/bin/env python3
"""OpenHands-compatible real autonomous coding executor powered by Azure GPT-4o (via gaia_model_router).
Executes plan -> code edit -> test -> git commit inside isolated workspaces with structured run logs.
Never modifies production directly or exposes secrets.
"""
import json, os, subprocess, sys, time, uuid
from datetime import datetime, timezone
from pathlib import Path

WS_ROOT = Path("/var/lib/gaia-openhands/workspaces")
RUNS_DIR = Path("/var/lib/gaia-openhands/runs")
AZURE_ENV = Path("/etc/pandora-one/azure.env")

sys.path.insert(0, "/opt/pandora-one/current")
import gaia_model_router as router


def _load_azure_env():
    if AZURE_ENV.exists():
        for line in AZURE_ENV.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())
    os.environ.setdefault("GAIA_MODEL_USAGE_DB", "/var/lib/pandora-one/azure_usage.sqlite3")


def _extract_json(txt: str) -> dict:
    txt = txt.strip()
    if txt.startswith("```"):
        txt = txt.split("\n", 1)[1]
        if "```" in txt:
            txt = txt.rsplit("```", 1)[0]
    return json.loads(txt.strip())


def _init_repo(ws: Path):
    ws.mkdir(parents=True, exist_ok=True)
    if not (ws / ".git").exists():
        subprocess.run(["git", "init"], cwd=ws, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "openhands@gaia.lamayoai.com"], cwd=ws, check=True)
        subprocess.run(["git", "config", "user.name", "GAIA OpenHands"], cwd=ws, check=True)


def run_task(project: str, prompt: str, test_cmd: list[str], user_id: str = "openhands-admin", plan: str = "studio") -> dict:
    _load_azure_env()
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:6]
    ws = WS_ROOT / project
    _init_repo(ws)

    sys_msg = (
        "Você é o executor OpenHands da GAIA NEMISIS. Retorne SOMENTE um JSON válido no formato: "
        '{"plan": "resumo curto", "files": [{"path": "caminho/relativo.py", "content": "codigo completo"}]}. '
        "Sem markdown, sem texto fora do JSON."
    )
    res = router.route_chat(
        user_id=user_id,
        plan=plan,
        module="openhands",
        requested_mode="openhands",
        messages=[{"role": "system", "content": sys_msg}, {"role": "user", "content": prompt}],
        local_fallback=lambda m, o: json.dumps({"plan": "fallback", "files": []}),
        max_tokens=2048,
    )
    parsed = _extract_json(res["text"])
    changed = []
    for f in parsed.get("files") or []:
        rel = Path(f["path"])
        if rel.is_absolute() or ".." in rel.parts:
            raise ValueError(f"Unsafe path rejected: {rel}")
        target = ws / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(f["content"], encoding="utf-8")
        changed.append(str(rel))

    test_proc = subprocess.run(test_cmd, cwd=ws, capture_output=True, text=True, timeout=60)
    subprocess.run(["git", "add", "-A"], cwd=ws, check=True, capture_output=True)
    commit_msg = f"feat(openhands): {project} [{run_id}]"
    c_proc = subprocess.run(["git", "commit", "-m", commit_msg], cwd=ws, capture_output=True, text=True)
    sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ws, capture_output=True, text=True).stdout.strip()

    record = {
        "run_id": run_id,
        "at": datetime.now(timezone.utc).isoformat(),
        "project": project,
        "prompt": prompt[:200],
        "plan_summary": parsed.get("plan", ""),
        "provider": res["provider"],
        "model": res["model"],
        "tokens": res["tokens_in"] + res["tokens_out"],
        "cost_usd": round(res["cost_usd"], 6),
        "files_changed": changed,
        "test_exit_code": test_proc.returncode,
        "test_stdout": test_proc.stdout.strip()[:400],
        "test_stderr": test_proc.stderr.strip()[:400],
        "git_commit": sha,
        "status": "passed" if test_proc.returncode == 0 else "failed",
    }
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    fp_r = RUNS_DIR / f"{run_id}.json"
    fp_r.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
    os.chmod(fp_r, 0o644)
    fp_l = RUNS_DIR / "latest.json"
    fp_l.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
    os.chmod(fp_l, 0o644)
    return record


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "demo"
    if mode == "demo":
        r1 = run_task(
            "gaia-openhands-small",
            "Crie math_utils.py com funcoes add(a,b), mul(a,b) e cbs_rate(valor, aliquota) retornando round(valor*aliquota,2), e test_math_utils.py usando unittest cobrindo os 3 casos.",
            ["python3", "-m", "unittest", "discover", "-v"],
        )
        print("SMALL_TASK=", json.dumps(r1, ensure_ascii=False))
        r2 = run_task(
            "gaia-openhands-multifile",
            "Crie um mini pacote de marketing com 3 arquivos: classifier.py (classifica segmento: gaia-tax-pt, pandora-one-pt, pandora-one-en, gaia-nemesis-pt, gaia-nemesis-en com regra que gaia_tax e sempre pt-BR), validator.py (valida email e bloqueia lista de supressao hash sha256) e test_suite.py com unittest testando pelo menos 6 cenarios incluindo bloqueio de opt-out e gaia_tax sempre pt-BR.",
            ["python3", "-m", "unittest", "discover", "-v"],
        )
        print("LARGE_TASK=", json.dumps(r2, ensure_ascii=False))
