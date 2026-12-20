#!/usr/bin/env python3
"""OpenHands-compatible autonomous coding executor powered by Azure GPT-4o / GPT-5.4-mini.
Frente 1 (2026-12-20): Strict per-user workspace isolation, "Meus Projetos / Arquivos Gerados",
file preview, download, ZIP export, secure read-only share link, archive/delete, re-run,
dangerous file protection, plan retention/storage limits, and backend quota enforcement.
Never modifies production directly or exposes secrets.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

WS_ROOT = Path("/var/lib/gaia-openhands/workspaces")
RUNS_DIR = Path("/var/lib/gaia-openhands/runs")
SHARES_DIR = Path("/var/lib/gaia-openhands/shares")
AZURE_ENV = Path("/etc/pandora-one/azure.env")

sys.path.insert(0, "/opt/pandora-one/current")
import gaia_model_router as router

BLOCKED_EXTENSIONS = {
    ".exe", ".dll", ".so", ".dylib", ".msi", ".bat", ".cmd", ".com",
    ".scr", ".pif", ".vbs", ".vbe", ".jse", ".wsf", ".wsh", ".ps1",
    ".psm1", ".reg", ".apk", ".dmg", ".iso", ".bin", ".elf",
}

PLAN_STORAGE_LIMITS = {
    "free":    {"max_projects": 5,   "max_file_bytes": 131072, "max_run_bytes": 524288,   "retention_days": 7},
    "starter": {"max_projects": 25,  "max_file_bytes": 262144, "max_run_bytes": 2097152,  "retention_days": 30},
    "pro":     {"max_projects": 100, "max_file_bytes": 262144, "max_run_bytes": 5242880,  "retention_days": 90},
    "studio":  {"max_projects": 300, "max_file_bytes": 524288, "max_run_bytes": 10485760, "retention_days": 180},
    "tax":     {"max_projects": 300, "max_file_bytes": 524288, "max_run_bytes": 10485760, "retention_days": 180},
}


def _load_azure_env() -> None:
    if AZURE_ENV.exists():
        for line in AZURE_ENV.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())
    os.environ.setdefault("GAIA_MODEL_USAGE_DB", "/var/lib/pandora-one/azure_usage.sqlite3")


def owner_key_for(user_id: str) -> str:
    return hashlib.sha256(str(user_id or "anon").strip().lower().encode("utf-8")).hexdigest()[:16]


def mask_user(user_id: str) -> str:
    s = str(user_id or "").strip()
    if "@" in s:
        u, d = s.split("@", 1)
        return (u[:2] + "***@" + d) if len(u) > 2 else ("***@" + d)
    return (s[:4] + "***") if len(s) > 4 else "user"


def sanitize_project_name(project: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9._-]+", "-", str(project or "projeto").strip()).strip("-.")[:48]
    return slug or "projeto"


def _validate_rel_path(rel_str: str) -> Path:
    s = str(rel_str or "").replace("\\", "/").strip()
    if not s or s.startswith("/") or s.startswith("~"):
        raise ValueError(f"Unsafe path rejected: {rel_str}")
    rel = Path(s)
    if rel.is_absolute() or ".." in rel.parts or any(p in (".git", ".ssh", ".env") for p in rel.parts):
        raise ValueError(f"Unsafe path rejected: {rel_str}")
    ext = rel.suffix.lower()
    if ext in BLOCKED_EXTENSIONS:
        raise ValueError(f"Blocked file extension rejected: {ext}")
    return rel


def _extract_json(txt: str) -> dict:
    txt = txt.strip()
    if txt.startswith("```"):
        txt = txt.split("\n", 1)[1]
        if "```" in txt:
            txt = txt.rsplit("```", 1)[0]
    return json.loads(txt.strip())


def _init_repo(ws: Path) -> None:
    ws.mkdir(parents=True, exist_ok=True)
    if not (ws / ".git").exists():
        subprocess.run(["git", "init"], cwd=ws, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "openhands@gaia.lamayoai.com"], cwd=ws, check=True)
        subprocess.run(["git", "config", "user.name", "GAIA OpenHands"], cwd=ws, check=True)


def _quota_snapshot(user_id: str, plan: str) -> dict[str, Any]:
    norm = router.normalize_plan(plan)
    cfg = router.PLANS[norm]
    used_calls, used_tokens, _ = router._usage(user_id, norm)
    limit_calls = int(cfg["tasks"])
    return {
        "plan": norm,
        "period": cfg["period"],
        "used": used_calls,
        "limit": limit_calls,
        "remaining": max(0, limit_calls - used_calls),
        "tokens_used": used_tokens,
    }


def _save_run(rec: dict[str, Any]) -> None:
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    fp = RUNS_DIR / f"{rec['run_id']}.json"
    fp.write_text(json.dumps(rec, indent=2, ensure_ascii=False), encoding="utf-8")
    os.chmod(fp, 0o644)


def _load_run_raw(run_id: str) -> dict[str, Any] | None:
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,64}", str(run_id or "")):
        return None
    fp = RUNS_DIR / f"{run_id}.json"
    if not fp.exists():
        return None
    try:
        return json.loads(fp.read_text(encoding="utf-8"))
    except Exception:
        return None


def _workspace_for_run(rec: dict[str, Any]) -> Path:
    wp = rec.get("workspace_rel")
    if wp:
        return (WS_ROOT / wp).resolve()
    # Legacy fallback (admin-only runs created before per-user isolation)
    return (WS_ROOT / sanitize_project_name(rec.get("project", "proj"))).resolve()


def _is_expired(rec: dict[str, Any]) -> bool:
    exp = rec.get("expires_at")
    if not exp:
        return False
    try:
        dt = datetime.fromisoformat(exp.replace("Z", "+00:00"))
        return datetime.now(timezone.utc) > dt
    except Exception:
        return False


def _public_run_view(rec: dict[str, Any]) -> dict[str, Any]:
    return {
        "run_id": rec.get("run_id"),
        "at": rec.get("at"),
        "project": rec.get("project"),
        "prompt": rec.get("prompt_full") or rec.get("prompt") or "",
        "plan_summary": rec.get("plan_summary") or "",
        "status": rec.get("status"),
        "error": rec.get("error") or "",
        "plan": rec.get("plan") or "free",
        "provider": rec.get("provider"),
        "model": rec.get("model"),
        "tokens": rec.get("tokens", 0),
        "cost_usd": rec.get("cost_usd", 0.0),
        "quota_before": rec.get("quota_before"),
        "quota_after": rec.get("quota_after"),
        "git_commit": rec.get("git_commit") or "",
        "files_changed": rec.get("files_changed") or [],
        "files_meta": rec.get("files_meta") or [],
        "test_exit_code": rec.get("test_exit_code"),
        "test_stdout": (rec.get("test_stdout") or "")[:1200],
        "test_stderr": (rec.get("test_stderr") or "")[:1200],
        "archived": bool(rec.get("archived", False)),
        "share_token": rec.get("share_token"),
        "expires_at": rec.get("expires_at"),
        "expired": _is_expired(rec),
    }


def list_user_runs(user_id: str, plan: str = "free", include_archived: bool = False) -> dict[str, Any]:
    _load_azure_env()
    okey = owner_key_for(user_id)
    out = []
    if RUNS_DIR.exists():
        for fp in sorted(RUNS_DIR.glob("*.json"), reverse=True):
            if fp.name == "latest.json":
                continue
            try:
                rec = json.loads(fp.read_text(encoding="utf-8"))
            except Exception:
                continue
            if rec.get("owner_key") != okey:
                continue
            if rec.get("deleted"):
                continue
            if not include_archived and rec.get("archived"):
                continue
            out.append(_public_run_view(rec))
    q = _quota_snapshot(user_id, plan)
    lim = PLAN_STORAGE_LIMITS.get(q["plan"], PLAN_STORAGE_LIMITS["free"])
    return {"runs": out[:100], "quota": q, "storage_limits": lim}


def get_user_run(user_id: str, run_id: str) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    return _public_run_view(rec)


def read_run_file(user_id: str, run_id: str, rel_path: str) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    if _is_expired(rec):
        raise FileNotFoundError("project_expired")
    rel = _validate_rel_path(rel_path)
    ws = _workspace_for_run(rec)
    target = (ws / rel).resolve()
    if not str(target).startswith(str(ws) + os.sep) and target != ws:
        raise PermissionError("unsafe_path")
    if not target.exists() or not target.is_file() or target.is_symlink():
        raise FileNotFoundError("file_not_found")
    raw = target.read_bytes()
    max_preview = 262144
    truncated = len(raw) > max_preview
    text = raw[:max_preview].decode("utf-8", errors="replace")
    return {
        "run_id": run_id,
        "path": str(rel).replace("\\", "/"),
        "size_bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "truncated": truncated,
        "content": text,
    }


def build_run_zip(user_id: str, run_id: str) -> tuple[str, bytes]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    if _is_expired(rec):
        raise FileNotFoundError("project_expired")
    ws = _workspace_for_run(rec)
    if not ws.exists():
        raise FileNotFoundError("workspace_missing")
    buf = io.BytesIO()
    allowed_files = rec.get("files_changed") or []
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        added = 0
        for rel_s in allowed_files:
            try:
                rel = _validate_rel_path(rel_s)
            except Exception:
                continue
            fp = (ws / rel).resolve()
            if fp.exists() and fp.is_file() and not fp.is_symlink() and str(fp).startswith(str(ws) + os.sep):
                zf.write(fp, arcname=str(rel).replace("\\", "/"))
                added += 1
        if added == 0:
            for fp in sorted(ws.rglob("*")):
                if fp.is_file() and not fp.is_symlink() and ".git" not in fp.parts:
                    rel = fp.relative_to(ws)
                    try:
                        _validate_rel_path(str(rel))
                    except Exception:
                        continue
                    zf.write(fp, arcname=str(rel).replace("\\", "/"))
                    added += 1
    fname = f"{sanitize_project_name(rec.get('project', 'projeto'))}-{run_id}.zip"
    return fname, buf.getvalue()


def share_run(user_id: str, run_id: str, revoke: bool = False) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    SHARES_DIR.mkdir(parents=True, exist_ok=True)
    old_tok = rec.get("share_token")
    if revoke:
        if old_tok:
            sp = SHARES_DIR / f"{old_tok}.json"
            if sp.exists():
                sp.unlink()
        rec["share_token"] = None
        _save_run(rec)
        return {"run_id": run_id, "shared": False, "share_token": None, "share_url": None}

    if _is_expired(rec):
        raise FileNotFoundError("project_expired")
    tok = old_tok or secrets.token_urlsafe(24)
    ws = _workspace_for_run(rec)
    files_snap = []
    for rel_s in rec.get("files_changed") or []:
        try:
            rel = _validate_rel_path(rel_s)
            fp = (ws / rel).resolve()
            if fp.exists() and fp.is_file() and not fp.is_symlink() and str(fp).startswith(str(ws) + os.sep):
                raw = fp.read_bytes()[:131072]
                files_snap.append({
                    "path": str(rel).replace("\\", "/"),
                    "size_bytes": fp.stat().st_size,
                    "content": raw.decode("utf-8", errors="replace"),
                })
        except Exception:
            continue
    snap = {
        "share_token": tok,
        "run_id": run_id,
        "project": rec.get("project"),
        "at": rec.get("at"),
        "status": rec.get("status"),
        "model": rec.get("model"),
        "git_commit": rec.get("git_commit"),
        "plan_summary": rec.get("plan_summary") or "",
        "files": files_snap,
        "expires_at": rec.get("expires_at"),
    }
    sp = SHARES_DIR / f"{tok}.json"
    sp.write_text(json.dumps(snap, indent=2, ensure_ascii=False), encoding="utf-8")
    os.chmod(sp, 0o644)
    rec["share_token"] = tok
    _save_run(rec)
    return {
        "run_id": run_id,
        "shared": True,
        "share_token": tok,
        "share_url": f"https://gaia.lamayoai.com/api/pandora-one/openhands/share?token={tok}",
    }


def get_shared_run(share_token: str) -> dict[str, Any]:
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,64}", str(share_token or "")):
        raise FileNotFoundError("invalid_share_token")
    sp = SHARES_DIR / f"{share_token}.json"
    if not sp.exists():
        raise FileNotFoundError("share_not_found")
    snap = json.loads(sp.read_text(encoding="utf-8"))
    if _is_expired(snap):
        raise FileNotFoundError("share_expired")
    return snap


def archive_or_delete_run(user_id: str, run_id: str, mode: str = "archive") -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    if mode == "delete":
        old_tok = rec.get("share_token")
        if old_tok:
            sp = SHARES_DIR / f"{old_tok}.json"
            if sp.exists():
                sp.unlink()
        rec["deleted"] = True
        rec["archived"] = True
        rec["share_token"] = None
        rec["deleted_at"] = datetime.now(timezone.utc).isoformat()
        _save_run(rec)
        # Clean workspace only if isolated to this run_id
        wp = str(rec.get("workspace_rel") or "")
        if wp and run_id in wp:
            target_ws = (WS_ROOT / wp).resolve()
            if target_ws.exists() and str(target_ws).startswith(str(WS_ROOT.resolve()) + os.sep):
                shutil.rmtree(target_ws, ignore_errors=True)
        return {"run_id": run_id, "deleted": True}
    rec["archived"] = (mode == "archive")
    _save_run(rec)
    return {"run_id": run_id, "archived": rec["archived"]}


def run_task(project: str, prompt: str, test_cmd: list[str], user_id: str = "openhands-admin", plan: str = "studio") -> dict:
    _load_azure_env()
    norm_plan = router.normalize_plan(plan)
    lim = PLAN_STORAGE_LIMITS.get(norm_plan, PLAN_STORAGE_LIMITS["free"])
    quota_before = _quota_snapshot(user_id, norm_plan)

    if quota_before["remaining"] <= 0:
        router._log(user_id, norm_plan, "openhands", "azure", "gpt-4o", 0, 0, 0.0, "quota_blocked")
        raise router.QuotaExceeded(
            f"quota_exceeded: Cota do plano {norm_plan} atingida ({quota_before['used']}/{quota_before['limit']})."
        )

    # Check active project limit per plan
    existing_user = list_user_runs(user_id, norm_plan, include_archived=False)["runs"]
    if len(existing_user) >= lim["max_projects"]:
        raise ValueError(
            f"project_limit_reached: Limite de {lim['max_projects']} projetos ativos no plano {norm_plan}. Arquive ou exclua um projeto antigo."
        )

    okey = owner_key_for(user_id)
    proj_slug = sanitize_project_name(project)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:6]
    ws_rel = f"{okey}/{proj_slug}-{run_id}"
    ws = WS_ROOT / ws_rel
    _init_repo(ws)

    sys_msg = (
        "Você é o executor OpenHands da GAIA NEMISIS. Retorne SOMENTE um JSON válido no formato: "
        '{"plan": "resumo curto", "files": [{"path": "caminho/relativo.py", "content": "codigo completo"}]}. '
        "Sem markdown, sem texto fora do JSON. Nunca gere arquivos binários ou scripts perigosos."
    )
    res = router.route_chat(
        user_id=user_id,
        plan=norm_plan,
        module="openhands",
        requested_mode="openhands",
        messages=[{"role": "system", "content": sys_msg}, {"role": "user", "content": prompt}],
        local_fallback=lambda m, o: json.dumps({"plan": "fallback", "files": []}),
        max_tokens=2048,
    )
    parsed = _extract_json(res["text"])
    changed: list[str] = []
    files_meta: list[dict[str, Any]] = []
    total_bytes = 0
    for f in parsed.get("files") or []:
        rel = _validate_rel_path(f["path"])
        content_bytes = str(f.get("content") or "").encode("utf-8")
        if len(content_bytes) > lim["max_file_bytes"]:
            raise ValueError(f"file_too_large: {rel} excede {lim['max_file_bytes']} bytes.")
        total_bytes += len(content_bytes)
        if total_bytes > lim["max_run_bytes"]:
            raise ValueError(f"project_size_exceeded: total excede {lim['max_run_bytes']} bytes no plano {norm_plan}.")
        target = (ws / rel).resolve()
        if not str(target).startswith(str(ws.resolve()) + os.sep):
            raise ValueError(f"Unsafe path rejected: {rel}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content_bytes)
        rel_norm = str(rel).replace("\\", "/")
        changed.append(rel_norm)
        files_meta.append({
            "path": rel_norm,
            "size_bytes": len(content_bytes),
            "sha256": hashlib.sha256(content_bytes).hexdigest()[:16],
        })

    test_proc = subprocess.run(test_cmd, cwd=ws, capture_output=True, text=True, timeout=60)
    subprocess.run(["git", "add", "-A"], cwd=ws, check=True, capture_output=True)
    commit_msg = f"feat(openhands): {proj_slug} [{run_id}]"
    subprocess.run(["git", "commit", "--allow-empty", "-m", commit_msg], cwd=ws, capture_output=True, text=True)
    sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ws, capture_output=True, text=True).stdout.strip()

    now_dt = datetime.now(timezone.utc)
    exp_dt = now_dt + timedelta(days=lim["retention_days"])
    quota_after = _quota_snapshot(user_id, norm_plan)

    record = {
        "run_id": run_id,
        "at": now_dt.isoformat(),
        "owner_key": okey,
        "user_masked": mask_user(user_id),
        "plan": norm_plan,
        "project": proj_slug,
        "workspace_rel": ws_rel,
        "prompt": prompt[:200],
        "prompt_full": prompt[:2000],
        "plan_summary": parsed.get("plan", ""),
        "provider": res["provider"],
        "model": res["model"],
        "tokens": res["tokens_in"] + res["tokens_out"],
        "cost_usd": round(res["cost_usd"], 6),
        "quota_before": quota_before,
        "quota_after": quota_after,
        "files_changed": changed,
        "files_meta": files_meta,
        "total_bytes": total_bytes,
        "test_exit_code": test_proc.returncode,
        "test_stdout": test_proc.stdout.strip()[:1200],
        "test_stderr": test_proc.stderr.strip()[:1200],
        "git_commit": sha,
        "status": "passed" if test_proc.returncode == 0 else "failed",
        "archived": False,
        "deleted": False,
        "share_token": None,
        "expires_at": exp_dt.isoformat(),
    }
    _save_run(record)
    fp_l = RUNS_DIR / "latest.json"
    fp_l.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
    os.chmod(fp_l, 0o644)
    return _public_run_view(record)


def get_admin_summary() -> dict[str, Any]:
    _load_azure_env()
    total = passed = failed = total_tokens = total_files = 0
    by_plan: dict[str, dict[str, int]] = {}
    users_seen: set[str] = set()
    recent = []
    if RUNS_DIR.exists():
        for fp in sorted(RUNS_DIR.glob("*.json"), reverse=True):
            if fp.name == "latest.json":
                continue
            try:
                rec = json.loads(fp.read_text(encoding="utf-8"))
            except Exception:
                continue
            total += 1
            st = rec.get("status")
            if st == "passed":
                passed += 1
            else:
                failed += 1
            toks = int(rec.get("tokens") or 0)
            fc = len(rec.get("files_changed") or [])
            total_tokens += toks
            total_files += fc
            pl = str(rec.get("plan") or "legacy")
            bp = by_plan.setdefault(pl, {"runs": 0, "passed": 0, "failed": 0, "tokens": 0, "files": 0})
            bp["runs"] += 1
            bp["passed" if st == "passed" else "failed"] += 1
            bp["tokens"] += toks
            bp["files"] += fc
            if rec.get("owner_key"):
                users_seen.add(rec["owner_key"])
            if len(recent) < 12:
                recent.append({
                    "run_id": rec.get("run_id"),
                    "at": rec.get("at"),
                    "user": rec.get("user_masked") or "admin",
                    "plan": pl,
                    "project": rec.get("project"),
                    "status": st,
                    "model": rec.get("model"),
                    "tokens": toks,
                    "files_count": fc,
                    "git_commit": rec.get("git_commit"),
                })
    # Also fetch OpenHands quota blocks from sqlite ledger
    oh_blocks = 0
    try:
        qsum = router.get_quota_admin_summary(limit_users=25)
        oh_blocks = int(qsum.get("quota_blocks") or 0)
    except Exception:
        pass
    return {
        "total_runs": total,
        "passed": passed,
        "failed": failed,
        "unique_users": len(users_seen),
        "total_tokens": total_tokens,
        "total_files_generated": total_files,
        "quota_blocks_total": oh_blocks,
        "by_plan": by_plan,
        "recent": recent,
    }
