#!/usr/bin/env python3
"""OpenHands-compatible autonomous coding executor powered by Azure GPT-4o / GPT-5.4-mini
and Azure A10 24/7 Heavy Worker (PyInstaller Windows .exe + Windows Defender + FFmpeg H.264 MP4).
Strict per-user workspace isolation, "Meus Projetos / Arquivos Gerados" (Pandora One + Área do Cliente),
file preview, download, ZIP export, portable Windows .exe delivery via S3 SigV4 presigned URLs,
MP4 video projects, secure read-only share link, archive/delete, re-run, and backend quota enforcement.
Never modifies production directly or exposes secrets.
"""
from __future__ import annotations

import ast
import base64
import hashlib
import io
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
import urllib.error
import urllib.request
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import boto3
from botocore.config import Config

WS_ROOT = Path("/var/lib/gaia-openhands/workspaces")
RUNS_DIR = Path("/var/lib/gaia-openhands/runs")
SHARES_DIR = Path("/var/lib/gaia-openhands/shares")
AZURE_ENV = Path("/etc/pandora-one/azure.env")
A10_ENV = Path("/etc/pandora-one/a10-worker.env")
S3_BUCKET = "gaia-nemisis-backups-495331822182-us-east-1"
S3_PREFIX = "openhands-artifacts"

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

EXE_BLOCKED_IMPORTS = {
    "winreg", "_winreg", "paramiko", "scapy", "pynput", "keyboard", "mouse",
    "win32crypt", "win32security", "win32service", "win32process",
}
EXE_BLOCKED_PATTERNS = [
    (r"\bShellExecuteW?\b|\brunAs\b", "uac_elevation_attempt"),
    (r"\bRegSetValue|RegCreateKey|CurrentVersion\\Run\b", "registry_persistence"),
    (r"\bschtasks\b|\breg\s+add\b|\bnetsh\b|\bpowershell\b|\bcmd\.exe\b", "shell_system_command"),
    (r"Login\s*Data|Local\s*State|AppData\\Local\\Google\\Chrome|\.aws\\credentials|\.ssh\\id_", "credential_access_attempt"),
    (r"\bctypes\.windll\b", "raw_win32_api_blocked"),
    (r"\bos\.system\s*\(|\bos\.popen\s*\(|\bsubprocess\.(Popen|run|call|check_output)\s*\(", "subprocess_execution_blocked"),
    (r"\bsocket\.socket\s*\(", "raw_socket_blocked"),
    (r"\beval\s*\(|\bexec\s*\(|\b__import__\s*\(", "dynamic_code_exec_blocked"),
]

_RUN_LOCK = threading.Lock()


def _s3_client():
    return boto3.client("s3", region_name="us-east-1", config=Config(signature_version="s3v4"))


def _s3_upload(key: str, data: bytes, content_type: str) -> str:
    s3 = _s3_client()
    s3.put_object(Bucket=S3_BUCKET, Key=key, Body=data, ContentType=content_type)
    return key


def _s3_presign(key: str, filename: str, inline: bool = False, expires: int = 300) -> str:
    s3 = _s3_client()
    disp = f'inline; filename="{filename}"' if inline else f'attachment; filename="{filename}"'
    return s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": S3_BUCKET, "Key": key, "ResponseContentDisposition": disp},
        ExpiresIn=expires,
    )


def _s3_delete(key: str | None) -> None:
    if not key:
        return
    try:
        _s3_client().delete_object(Bucket=S3_BUCKET, Key=key)
    except Exception:
        pass


def _load_azure_env() -> None:
    if AZURE_ENV.exists():
        for line in AZURE_ENV.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())
    os.environ.setdefault("GAIA_MODEL_USAGE_DB", "/var/lib/pandora-one/azure_usage.sqlite3")


def _load_a10_env() -> tuple[str, str]:
    url, tok = "", ""
    if A10_ENV.exists():
        for line in A10_ENV.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                if k.strip() == "A10_WORKER_URL":
                    url = v.strip().rstrip("/")
                elif k.strip() == "A10_WORKER_TOKEN":
                    tok = v.strip()
    return url, tok


def _call_a10(path: str, payload: dict | None = None, timeout: int = 160) -> tuple[int, dict]:
    url, tok = _load_a10_env()
    if not url or not tok:
        return 503, {"ok": False, "error": "a10_worker_not_configured"}
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url + path,
        data=data,
        headers={
            "Authorization": f"Bearer {tok}",
            "X-Gaia-A10-Token": tok,
            "Content-Type": "application/json",
        },
        method="POST" if payload is not None else "GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"ok": False, "error": f"http_{e.code}", "message": raw[:300]}
    except Exception as exc:
        return 503, {"ok": False, "error": "a10_worker_unreachable", "message": str(exc)[:220]}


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


def _scan_sources_for_exe(files: list[dict[str, str]]) -> tuple[bool, list[str]]:
    findings: list[str] = []
    for item in files:
        p = str(item.get("path") or "")
        content = str(item.get("content") or "")
        for pat, label in EXE_BLOCKED_PATTERNS:
            if re.search(pat, content, flags=re.IGNORECASE):
                findings.append(f"{p}:{label}")
        if p.lower().endswith(".py"):
            try:
                tree = ast.parse(content, filename=p)
            except SyntaxError as exc:
                findings.append(f"{p}:syntax_error:{exc.msg}")
                continue
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        if alias.name.split(".")[0].lower() in EXE_BLOCKED_IMPORTS:
                            findings.append(f"{p}:blocked_import:{alias.name}")
                elif isinstance(node, ast.ImportFrom) and node.module:
                    if node.module.split(".")[0].lower() in EXE_BLOCKED_IMPORTS:
                        findings.append(f"{p}:blocked_import:{node.module}")
    return (len(findings) == 0), sorted(set(findings))


def _check_python_static_quality(files: list[dict[str, str]]) -> list[str]:
    """Static syntax + AST scope/undefined-name analyzer.
    Catches NameError (e.g. undefined `dados`) and SyntaxError BEFORE saving or building .exe."""
    import builtins as _bi

    builtin_names = set(dir(_bi)) | {"__file__", "__name__", "__doc__", "__package__", "__spec__", "__annotations__"}
    errors: list[str] = []

    def _collect_target(node: ast.AST, out: set[str]) -> None:
        if isinstance(node, ast.Name):
            out.add(node.id)
        elif isinstance(node, (ast.Tuple, ast.List)):
            for elt in node.elts:
                _collect_target(elt, out)
        elif isinstance(node, ast.Starred):
            _collect_target(node.value, out)

    def _collect_block_defs(stmts: list[ast.stmt], out: set[str]) -> None:
        for st in stmts:
            if isinstance(st, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                out.add(st.name)
            elif isinstance(st, ast.Import):
                for a in st.names:
                    out.add((a.asname or a.name.split(".")[0]))
            elif isinstance(st, ast.ImportFrom):
                for a in st.names:
                    if a.name != "*":
                        out.add(a.asname or a.name)
            elif isinstance(st, ast.Assign):
                for t in st.targets:
                    _collect_target(t, out)
            elif isinstance(st, (ast.AnnAssign, ast.AugAssign)):
                _collect_target(st.target, out)
            elif isinstance(st, (ast.For, ast.AsyncFor)):
                _collect_target(st.target, out)
                _collect_block_defs(st.body, out)
                _collect_block_defs(st.orelse, out)
            elif isinstance(st, (ast.With, ast.AsyncWith)):
                for item in st.items:
                    if item.optional_vars is not None:
                        _collect_target(item.optional_vars, out)
                _collect_block_defs(st.body, out)
            elif isinstance(st, ast.If):
                _collect_block_defs(st.body, out)
                _collect_block_defs(st.orelse, out)
            elif isinstance(st, ast.While):
                _collect_block_defs(st.body, out)
                _collect_block_defs(st.orelse, out)
            elif isinstance(st, ast.Try):
                _collect_block_defs(st.body, out)
                for h in st.handlers:
                    if h.name:
                        out.add(h.name)
                    _collect_block_defs(h.body, out)
                _collect_block_defs(st.orelse, out)
                _collect_block_defs(st.finalbody, out)
            elif isinstance(st, (ast.Global, ast.Nonlocal)):
                for nm in st.names:
                    out.add(nm)

    def _has_star_import(tree: ast.AST) -> bool:
        for n in ast.walk(tree):
            if isinstance(n, ast.ImportFrom) and any(a.name == "*" for a in n.names):
                return True
        return False

    def _check_node(node: ast.AST, visible: set[str], path: str) -> None:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for dec in node.decorator_list:
                _check_node(dec, visible, path)
            for d in node.args.defaults:
                _check_node(d, visible, path)
            for d in node.args.kw_defaults:
                if d is not None:
                    _check_node(d, visible, path)
            local_defs: set[str] = set()
            for a in (
                list(node.args.posonlyargs)
                + list(node.args.args)
                + list(node.args.kwonlyargs)
            ):
                local_defs.add(a.arg)
            if node.args.vararg:
                local_defs.add(node.args.vararg.arg)
            if node.args.kwarg:
                local_defs.add(node.args.kwarg.arg)
            _collect_block_defs(node.body, local_defs)
            inner = visible | local_defs
            for st in node.body:
                _check_node(st, inner, path)
            return
        if isinstance(node, ast.Lambda):
            for d in node.args.defaults:
                _check_node(d, visible, path)
            local_defs = {a.arg for a in list(node.args.posonlyargs) + list(node.args.args) + list(node.args.kwonlyargs)}
            if node.args.vararg:
                local_defs.add(node.args.vararg.arg)
            if node.args.kwarg:
                local_defs.add(node.args.kwarg.arg)
            _check_node(node.body, visible | local_defs, path)
            return
        if isinstance(node, ast.ClassDef):
            for dec in node.decorator_list:
                _check_node(dec, visible, path)
            for b in node.bases:
                _check_node(b, visible, path)
            cls_defs: set[str] = set()
            _collect_block_defs(node.body, cls_defs)
            inner = visible | cls_defs
            for st in node.body:
                _check_node(st, inner, path)
            return
        if isinstance(node, (ast.ListComp, ast.SetComp, ast.GeneratorExp, ast.DictComp)):
            comp_scope = set(visible)
            for gen in node.generators:
                _check_node(gen.iter, comp_scope, path)
                _collect_target(gen.target, comp_scope)
                for cond in gen.ifs:
                    _check_node(cond, comp_scope, path)
            if isinstance(node, ast.DictComp):
                _check_node(node.key, comp_scope, path)
                _check_node(node.value, comp_scope, path)
            else:
                _check_node(node.elt, comp_scope, path)
            return
        if isinstance(node, ast.NamedExpr):
            _check_node(node.value, visible, path)
            visible.add(node.target.id)
            return
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
            if node.id not in visible:
                errors.append(f"{path}:{getattr(node, 'lineno', 0)}: NameError: name '{node.id}' is not defined")
            return
        for child in ast.iter_child_nodes(node):
            _check_node(child, visible, path)

    for item in files:
        p = str(item.get("path") or "")
        if not p.lower().endswith(".py"):
            continue
        content = str(item.get("content") or "")
        try:
            compile(content, p, "exec")
            tree = ast.parse(content, filename=p)
        except SyntaxError as exc:
            errors.append(f"{p}:{exc.lineno or 0}: SyntaxError: {exc.msg}")
            continue
        if _has_star_import(tree):
            continue
        mod_defs: set[str] = set(builtin_names)
        _collect_block_defs(tree.body, mod_defs)
        for st in tree.body:
            _check_node(st, mod_defs, p)
    return sorted(set(errors))[:25]


def _should_auto_build_exe(prompt: str, explicit_flag: Any) -> bool:
    if explicit_flag is True:
        return True
    if explicit_flag is False:
        return False
    return bool(re.search(r"\b(\.exe|execut[aá]vel|executable|desktop|programa|calculadora|conversor|aplicativo|windows\s+app)\b", prompt or "", flags=re.I))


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
    with _RUN_LOCK:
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


def _public_exe_view(exe_info: dict[str, Any] | None) -> dict[str, Any] | None:
    if not exe_info:
        return None
    return {
        "status": exe_info.get("status") or ("ready" if exe_info.get("available") else "none"),
        "available": bool(exe_info.get("available", False)),
        "filename": exe_info.get("filename") or "",
        "size_bytes": int(exe_info.get("size_bytes") or 0),
        "sha256": exe_info.get("sha256") or "",
        "is_gui": bool(exe_info.get("is_gui", False)),
        "entry_point": exe_info.get("entry_point") or "",
        "defender_status": exe_info.get("defender_status") or "",
        "security_scan": exe_info.get("security_scan") or "",
        "smoke_test": exe_info.get("smoke_test"),
        "build_duration_ms": int(exe_info.get("build_duration_ms") or 0),
        "build_log": (exe_info.get("build_log") or "")[:1800],
        "error": exe_info.get("error") or "",
        "downloads": int(exe_info.get("downloads") or 0),
        "engine": exe_info.get("engine") or "azure-a10-pyinstaller",
    }


def _public_video_view(vid_info: dict[str, Any] | None) -> dict[str, Any] | None:
    if not vid_info:
        return None
    thumb_url = ""
    if vid_info.get("thumb_s3_key"):
        try:
            thumb_url = _s3_presign(vid_info["thumb_s3_key"], vid_info.get("thumb_filename") or "thumb.jpg", inline=True, expires=300)
        except Exception:
            thumb_url = ""
    return {
        "status": vid_info.get("status") or ("ready" if vid_info.get("available") else "failed"),
        "available": bool(vid_info.get("available", False)),
        "filename": vid_info.get("filename") or "",
        "thumb_filename": vid_info.get("thumb_filename") or "",
        "thumb_url": thumb_url,
        "format": vid_info.get("format") or "mp4",
        "codec": vid_info.get("codec") or "h264+aac",
        "aspect": vid_info.get("aspect") or "9:16",
        "size_bytes": int(vid_info.get("size_bytes") or 0),
        "sha256": vid_info.get("sha256") or "",
        "duration_sec": float(vid_info.get("duration_sec") or 0),
        "resolution": vid_info.get("resolution") or "",
        "voice": vid_info.get("voice") or "",
        "avatar": vid_info.get("avatar") or "",
        "captions": bool(vid_info.get("captions", True)),
        "render_ms": int(vid_info.get("render_ms") or 0),
        "downloads": int(vid_info.get("downloads") or 0),
        "error": vid_info.get("error") or "",
        "engine": vid_info.get("engine") or "azure-a10-avatar-tts-ffmpeg",
    }


def _public_run_view(rec: dict[str, Any]) -> dict[str, Any]:
    return {
        "run_id": rec.get("run_id"),
        "kind": rec.get("kind") or "code",
        "stage": rec.get("stage") or ("ready" if rec.get("status") == "passed" else "failed"),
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
        "exe_info": _public_exe_view(rec.get("exe_info")),
        "video_info": _public_video_view(rec.get("video_info")),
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


def _execute_exe_build_bg(run_id: str) -> None:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        return
    ws = _workspace_for_run(rec)
    files_payload = []
    for rel_s in rec.get("files_changed") or []:
        try:
            rel = _validate_rel_path(rel_s)
            fp = (ws / rel).resolve()
            if fp.exists() and fp.is_file() and str(fp).startswith(str(ws) + os.sep):
                files_payload.append({"path": str(rel).replace("\\", "/"), "content": fp.read_text(encoding="utf-8", errors="replace")})
        except Exception:
            continue

    # 1. Local static security scan before calling Azure A10
    safe, findings = _scan_sources_for_exe(files_payload)
    if not safe:
        rec["stage"] = "build_failed"
        rec["exe_info"] = {
            "status": "security_blocked",
            "available": False,
            "security_scan": "blocked:" + ",".join(findings[:4]),
            "error": "Build bloqueado por segurança: " + ", ".join(findings[:4]),
            "downloads": 0,
        }
        _save_run(rec)
        return

    py_files = [f["path"] for f in files_payload if f["path"].lower().endswith(".py")]
    non_test = [p for p in py_files if not os.path.basename(p).startswith("test_")]
    if not py_files:
        rec["stage"] = "build_failed"
        rec["exe_info"] = {
            "status": "failed",
            "available": False,
            "security_scan": "clean",
            "error": "Nenhum arquivo Python (.py) encontrado para empacotar em .exe.",
            "downloads": 0,
        }
        _save_run(rec)
        return

    entry_point = non_test[0] if non_test else py_files[0]
    code, resp = 500, {"ok": False, "error": "build_not_started"}
    for attempt in range(3):
        code, resp = _call_a10("/build/exe", {
            "run_id": run_id,
            "project": rec.get("project") or "app",
            "files": files_payload,
            "entry_point": entry_point,
            "owner_plan": rec.get("plan") or "free",
        }, timeout=280)
        if code == 200 and resp.get("ok") and resp.get("exe_b64"):
            break
        if code == 422 and resp.get("error") in ("python_runtime_crash", "exe_smoke_failed") and attempt < 2:
            tb = str(resp.get("traceback") or resp.get("message") or "")[:1600]
            try:
                _load_azure_env()
                heal_sys = (
                    "Você é o executor OpenHands da GAIA NEMISIS em modo auto-correção de executável Windows. "
                    "O código Python falhou ao iniciar no Windows. Corrija o erro exato do Traceback e retorne SOMENTE JSON válido: "
                    '{"plan": "correção aplicada", "files": [{"path": "...", "content": "..."}]}. '
                    "Use apenas biblioteca padrão Python; PROIBIDO eval/exec/subprocess/ctypes; inicialize todas as variáveis/estado antes de chamar funções de UI."
                )
                heal_user = (
                    f"Projeto: {rec.get('project')}\nEntrypoint: {entry_point}\n"
                    f"ERRO REAL NO WINDOWS:\n{tb}\n\n"
                    f"ARQUIVOS ATUAIS:\n{json.dumps(files_payload, ensure_ascii=False)[:9000]}"
                )
                h_res = router.route_chat(
                    user_id=rec.get("user_masked") or "openhands-heal",
                    plan=rec.get("plan") or "pro",
                    module="openhands",
                    requested_mode="openhands",
                    messages=[{"role": "system", "content": heal_sys}, {"role": "user", "content": heal_user}],
                    local_fallback=lambda m, o: "",
                    max_tokens=2600,
                )
                fixed = _extract_json(h_res.get("text") or "")
                new_files = [{"path": str(f.get("path") or ""), "content": str(f.get("content") or "")} for f in (fixed.get("files") or []) if f.get("path")]
                if not new_files:
                    break
                ok_s, _ = _scan_sources_for_exe(new_files)
                st_errs = _check_python_static_quality(new_files)
                if not ok_s or st_errs:
                    continue
                for nf in new_files:
                    rel = _validate_rel_path(nf["path"])
                    dst = (ws / rel).resolve()
                    if str(dst).startswith(str(ws.resolve()) + os.sep):
                        dst.parent.mkdir(parents=True, exist_ok=True)
                        dst.write_text(nf["content"], encoding="utf-8")
                # Refresh files_payload & rec metadata
                refreshed = []
                new_meta = []
                new_changed = []
                for rel_s in sorted({str(_validate_rel_path(x["path"])).replace("\\", "/") for x in (files_payload + new_files)}):
                    fp = (ws / rel_s).resolve()
                    if fp.exists() and fp.is_file() and str(fp).startswith(str(ws.resolve()) + os.sep):
                        raw_b = fp.read_bytes()
                        refreshed.append({"path": rel_s, "content": raw_b.decode("utf-8", errors="replace")})
                        new_changed.append(rel_s)
                        new_meta.append({"path": rel_s, "size_bytes": len(raw_b), "sha256": hashlib.sha256(raw_b).hexdigest()[:16]})
                files_payload = refreshed
                rec["files_changed"] = new_changed
                rec["files_meta"] = new_meta
                subprocess.run(["git", "add", "-A"], cwd=ws, capture_output=True)
                subprocess.run(["git", "commit", "--allow-empty", "-m", f"fix(openhands): auto-heal Windows runtime crash (attempt {attempt + 1})"], cwd=ws, capture_output=True)
                sha_h = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ws, capture_output=True, text=True).stdout.strip()
                if sha_h:
                    rec["git_commit"] = sha_h
                rec["tokens"] = int(rec.get("tokens") or 0) + int(h_res.get("tokens_in") or 0) + int(h_res.get("tokens_out") or 0)
                _save_run(rec)
                continue
            except Exception:
                break
        break

    if code != 200 or not resp.get("ok") or not resp.get("exe_b64"):
        rec["stage"] = "build_failed"
        rec["exe_info"] = {
            "status": "security_blocked" if (code == 422 and resp.get("error") not in ("python_runtime_crash", "exe_smoke_failed")) else "failed",
            "available": False,
            "entry_point": entry_point,
            "security_scan": "blocked" if (code == 422 and resp.get("error") not in ("python_runtime_crash", "exe_smoke_failed")) else "clean",
            "defender_status": resp.get("defender_status") or "",
            "build_log": str(resp.get("traceback") or resp.get("build_log") or resp.get("message") or "")[:1800],
            "error": str(resp.get("message") or resp.get("error") or f"build_http_{code}")[:300],
            "downloads": 0,
            "engine": "azure-a10-pyinstaller",
        }
        _save_run(rec)
        return

    exe_bytes = base64.b64decode(resp["exe_b64"])
    actual_sha = hashlib.sha256(exe_bytes).hexdigest()
    expected_sha = str(resp.get("sha256") or "")
    if expected_sha and actual_sha != expected_sha:
        rec["stage"] = "build_failed"
        rec["exe_info"] = {
            "status": "failed",
            "available": False,
            "error": "checksum_mismatch_after_transfer",
            "downloads": 0,
        }
        _save_run(rec)
        return

    exe_name = sanitize_project_name(str(resp.get("exe_name") or f"{rec.get('project', 'app')}.exe"))
    if not exe_name.lower().endswith(".exe"):
        exe_name += ".exe"

    # Upload verified .exe privately to S3 for authenticated 5-minute presigned download (avoids Lambda 6MB limit)
    s3_key = f"{S3_PREFIX}/{rec['owner_key']}/{run_id}/{exe_name}"
    try:
        _s3_upload(s3_key, exe_bytes, "application/vnd.microsoft.portable-executable")
    except Exception as exc:
        rec["stage"] = "build_failed"
        rec["exe_info"] = {
            "status": "failed",
            "available": False,
            "error": f"artifact_store_error: {str(exc)[:180]}",
            "downloads": 0,
        }
        _save_run(rec)
        return

    # Update README.md with verified SHA-256 checksum
    readme_p = ws / "README.md"
    if readme_p.exists():
        try:
            cur_r = readme_p.read_text(encoding="utf-8")
            if actual_sha not in cur_r:
                readme_p.write_text(
                    cur_r + f"\n\n## Executável Windows (.exe)\n- Arquivo: `{exe_name}`\n- Tamanho: `{len(exe_bytes)} bytes`\n- SHA-256: `{actual_sha}`\n- Windows Defender: `{resp.get('defender_status', 'checked')}`\n",
                    encoding="utf-8",
                )
        except Exception:
            pass

    rec["stage"] = "ready"
    rec["exe_info"] = {
        "status": "ready",
        "available": True,
        "filename": exe_name,
        "s3_key": s3_key,
        "size_bytes": len(exe_bytes),
        "sha256": actual_sha,
        "is_gui": bool(resp.get("is_gui", False)),
        "entry_point": entry_point,
        "security_scan": "clean",
        "defender_status": str(resp.get("defender_status") or "clean"),
        "smoke_test": resp.get("smoke_test"),
        "build_duration_ms": int(resp.get("build_duration_ms") or 0),
        "build_log": str(resp.get("build_log") or "")[:1800],
        "error": "",
        "downloads": 0,
        "engine": "azure-a10-pyinstaller",
    }
    _save_run(rec)


def trigger_exe_build(user_id: str, run_id: str, wait_sync: bool = False) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    if _is_expired(rec):
        raise FileNotFoundError("project_expired")
    rec["stage"] = "building_exe"
    rec["exe_info"] = {
        "status": "building",
        "available": False,
        "security_scan": "pending",
        "error": "",
        "downloads": int((rec.get("exe_info") or {}).get("downloads") or 0),
        "engine": "azure-a10-pyinstaller",
    }
    _save_run(rec)
    if wait_sync:
        _execute_exe_build_bg(run_id)
        return get_user_run(user_id, run_id)
    th = threading.Thread(target=_execute_exe_build_bg, args=(run_id,), daemon=True)
    th.start()
    return _public_run_view(rec)


def get_exe_download(user_id: str, run_id: str) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    if _is_expired(rec):
        raise FileNotFoundError("project_expired")
    ei = rec.get("exe_info") or {}
    if not ei.get("available") or not ei.get("s3_key"):
        raise FileNotFoundError("executable_not_available")
    url = _s3_presign(ei["s3_key"], ei["filename"], inline=False, expires=300)
    ei["downloads"] = int(ei.get("downloads") or 0) + 1
    rec["exe_info"] = ei
    _save_run(rec)
    return {
        "run_id": run_id,
        "filename": ei["filename"],
        "size_bytes": ei["size_bytes"],
        "sha256": ei["sha256"],
        "defender_status": ei.get("defender_status") or "clean",
        "downloads": ei["downloads"],
        "expires_in_sec": 300,
        "download_url": url,
    }


def get_video_download(user_id: str, run_id: str, inline: bool = True, count_download: bool = False) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        raise FileNotFoundError("project_not_found")
    if rec.get("owner_key") != owner_key_for(user_id):
        raise PermissionError("forbidden_other_user_project")
    if _is_expired(rec):
        raise FileNotFoundError("project_expired")
    vi = rec.get("video_info") or {}
    if not vi.get("available") or not vi.get("s3_key"):
        raise FileNotFoundError("video_not_available")
    if count_download:
        vi["downloads"] = int(vi.get("downloads") or 0) + 1
        rec["video_info"] = vi
        _save_run(rec)
    thumb_url = _s3_presign(vi["thumb_s3_key"], vi.get("thumb_filename") or "cover.jpg", inline=True, expires=300) if vi.get("thumb_s3_key") else ""
    thumb_dl = _s3_presign(vi["thumb_s3_key"], vi.get("thumb_filename") or "cover.jpg", inline=False, expires=300) if vi.get("thumb_s3_key") else ""
    return {
        "run_id": run_id,
        "filename": vi["filename"],
        "size_bytes": vi["size_bytes"],
        "sha256": vi["sha256"],
        "duration_sec": vi.get("duration_sec") or 4,
        "resolution": vi.get("resolution") or "1080x1920",
        "aspect": vi.get("aspect") or "9:16",
        "codec": vi.get("codec") or "h264+aac",
        "voice": vi.get("voice") or "",
        "avatar": vi.get("avatar") or "",
        "downloads": int(vi.get("downloads") or 0),
        "expires_in_sec": 300,
        "video_url": _s3_presign(vi["s3_key"], vi["filename"], inline=inline, expires=300),
        "download_url": _s3_presign(vi["s3_key"], vi["filename"], inline=False, expires=300),
        "thumb_url": thumb_url,
        "thumb_download_url": thumb_dl,
    }


def _execute_video_render_bg(run_id: str, params: dict[str, Any]) -> None:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("deleted"):
        return
    try:
        prompt = str(params.get("prompt") or rec.get("prompt_full") or "").strip()
        voice_lang = "en" if str(params.get("voice_lang") or "pt").lower().startswith("en") else "pt"
        # 1. Structure concise natural spoken narration (keeps video punchy & crisp)
        spoken = prompt
        if len(prompt.split()) < 14 or params.get("auto_script", True):
            try:
                _load_azure_env()
                sys_m = (
                    "Você é roteirista de vídeo comercial curto. Escreva APENAS o texto falado pelo apresentador (sem marcações, sem colchetes, sem emojis, 25 a 45 palavras) "
                    + ("em inglês natural." if voice_lang == "en" else "em português do Brasil natural e persuasivo.")
                )
                r_sc = router.route_chat(
                    user_id=params.get("user_id") or "video-script",
                    plan=rec.get("plan") or "pro",
                    module="video_script",
                    requested_mode="chat",
                    messages=[{"role": "system", "content": sys_m}, {"role": "user", "content": prompt}],
                    local_fallback=lambda m, o: prompt,
                    max_tokens=160,
                )
                cand = (r_sc.get("text") or "").strip().strip('"')
                if len(cand) >= 18:
                    spoken = cand
            except Exception:
                spoken = prompt

        ws = _workspace_for_run(rec)
        ws.mkdir(parents=True, exist_ok=True)
        (ws / "roteiro.txt").write_text(spoken + "\n", encoding="utf-8")

        rec["stage"] = "rendering"
        rec["video_info"]["status"] = "rendering"
        _save_run(rec)

        payload = {
            "job_id": run_id,
            "prompt": prompt,
            "script": spoken,
            "aspect": params.get("aspect") or "9:16",
            "avatar": params.get("avatar") or "female",
            "avatar_b64": params.get("avatar_b64") or "",
            "voice_lang": voice_lang,
            "captions": bool(params.get("captions", True)),
            "style": params.get("style") or "executive",
            "on_screen_text": params.get("on_screen_text") or "",
            "cta_text": params.get("cta_text") or "",
            "cta_link": params.get("cta_link") or "gaia.lamayoai.com",
            "music_bed": bool(params.get("music_bed", True)),
            "plan": rec.get("plan") or "pro",
        }
        code, resp = _call_a10("/video/render", payload, timeout=220)
        if code != 200 or not resp.get("ok") or not resp.get("video_b64"):
            rec["stage"] = "failed"
            rec["status"] = "failed"
            rec["error"] = str(resp.get("message") or resp.get("error") or f"render_http_{code}")[:280]
            rec["video_info"]["status"] = "failed"
            rec["video_info"]["available"] = False
            rec["video_info"]["error"] = rec["error"]
            _save_run(rec)
            return

        mp4_bytes = base64.b64decode(resp["video_b64"])
        thumb_bytes = base64.b64decode(resp["thumb_b64"]) if resp.get("thumb_b64") else b""
        sha = hashlib.sha256(mp4_bytes).hexdigest()
        fname = f"video-{run_id}.mp4"
        tfname = f"cover-{run_id}.jpg"
        s3_key = f"{S3_PREFIX}/{rec['owner_key']}/{run_id}/{fname}"
        _s3_upload(s3_key, mp4_bytes, "video/mp4")
        ts3_key = ""
        if thumb_bytes:
            ts3_key = f"{S3_PREFIX}/{rec['owner_key']}/{run_id}/{tfname}"
            _s3_upload(ts3_key, thumb_bytes, "image/jpeg")

        readme_txt = (
            f"# Vídeo com Avatar & Voz Neural — GAIA Pandora One (Azure A10)\n\n"
            f"- **Tema:** {prompt}\n"
            f"- **Formato / Resolução:** `{resp.get('aspect', '9:16')}` (`{resp.get('resolution', '1080x1920')}`)\n"
            f"- **Duração:** `{resp.get('duration_sec', 0)}s` · Codec: `{resp.get('codec', 'h264+aac')}`\n"
            f"- **Voz:** `{resp.get('voice', '')}` · **Avatar:** `{resp.get('avatar', '')}`\n"
            f"- **Tamanho:** `{len(mp4_bytes)} bytes`\n"
            f"- **SHA-256:** `{sha}`\n"
            f"- **Motor:** `{resp.get('engine', 'azure-a10-avatar-tts-ffmpeg')}`\n\n"
            f"## Roteiro Narrado\n{spoken}\n"
        )
        (ws / "README.md").write_text(readme_txt, encoding="utf-8")
        rec["files_changed"] = ["roteiro.txt", "README.md"]
        rec["files_meta"] = [
            {"path": "roteiro.txt", "size_bytes": len(spoken.encode("utf-8")), "sha256": hashlib.sha256(spoken.encode("utf-8")).hexdigest()[:16]},
            {"path": "README.md", "size_bytes": len(readme_txt.encode("utf-8")), "sha256": hashlib.sha256(readme_txt.encode("utf-8")).hexdigest()[:16]},
        ]
        rec["total_bytes"] = len(mp4_bytes)
        rec["stage"] = "ready"
        rec["status"] = "passed"
        rec["model"] = resp.get("engine", "azure-a10-avatar-tts-ffmpeg")
        rec["plan_summary"] = f"Vídeo {resp.get('aspect','9:16')} ({resp.get('resolution','')}, {resp.get('duration_sec',0)}s, voz {resp.get('voice','')}) renderizado na Azure A10."
        rec["video_info"] = {
            "status": "ready",
            "available": True,
            "filename": fname,
            "s3_key": s3_key,
            "thumb_filename": tfname if ts3_key else "",
            "thumb_s3_key": ts3_key,
            "format": "mp4",
            "codec": resp.get("codec") or "h264+aac",
            "aspect": resp.get("aspect") or "9:16",
            "size_bytes": len(mp4_bytes),
            "sha256": sha,
            "duration_sec": float(resp.get("duration_sec") or 0),
            "resolution": str(resp.get("resolution") or "1080x1920"),
            "voice": str(resp.get("voice") or ""),
            "avatar": str(resp.get("avatar") or "female"),
            "captions": bool(resp.get("captions", True)),
            "render_ms": int(resp.get("render_ms") or 0),
            "downloads": 0,
            "error": "",
            "engine": str(resp.get("engine") or "azure-a10-avatar-tts-ffmpeg"),
        }
        _save_run(rec)
    except Exception as exc:
        rec["stage"] = "failed"
        rec["status"] = "failed"
        rec["error"] = str(exc)[:260]
        rec["video_info"]["status"] = "failed"
        rec["video_info"]["available"] = False
        rec["video_info"]["error"] = rec["error"]
        _save_run(rec)


def start_video_project(user_id: str, plan: str, params: dict[str, Any]) -> dict[str, Any]:
    _load_azure_env()
    norm_plan = router.normalize_plan(plan)
    lim = PLAN_STORAGE_LIMITS.get(norm_plan, PLAN_STORAGE_LIMITS["free"])
    quota_before = _quota_snapshot(user_id, norm_plan)
    if quota_before["remaining"] <= 0:
        router._log(user_id, norm_plan, "video_a10", "azure-a10-24q", "video-avatar", 0, 0, 0.0, "quota_blocked")
        raise router.QuotaExceeded(f"quota_exceeded: Cota do plano {norm_plan} atingida ({quota_before['used']}/{quota_before['limit']}).")
    router._log(user_id, norm_plan, "video_a10", "azure-a10-24q", "video-avatar", 0, 0, 0.0, "ok")

    prompt = str(params.get("prompt") or "").strip()
    okey = owner_key_for(user_id)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-vid-" + uuid.uuid4().hex[:5]
    ws_rel = f"{okey}/video-{run_id}"
    ws = WS_ROOT / ws_rel
    ws.mkdir(parents=True, exist_ok=True)
    now_dt = datetime.now(timezone.utc)
    exp_dt = now_dt + timedelta(days=lim["retention_days"])
    q_after = _quota_snapshot(user_id, norm_plan)

    record = {
        "run_id": run_id,
        "kind": "video",
        "stage": "generating_script",
        "at": now_dt.isoformat(),
        "owner_key": okey,
        "user_masked": mask_user(user_id),
        "plan": norm_plan,
        "project": f"video-{sanitize_project_name(prompt[:26])}",
        "workspace_rel": ws_rel,
        "prompt": prompt[:200],
        "prompt_full": prompt[:900],
        "plan_summary": "Na fila da Azure A10 (roteiro → voz neural → avatar/lip-sync → render MP4)...",
        "provider": "azure-a10-24q",
        "model": "azure-a10-avatar-tts-ffmpeg",
        "tokens": 0,
        "cost_usd": 0.0,
        "quota_before": quota_before,
        "quota_after": q_after,
        "files_changed": [],
        "files_meta": [],
        "total_bytes": 0,
        "test_exit_code": 0,
        "git_commit": "",
        "status": "running",
        "video_info": {
            "status": "generating_script",
            "available": False,
            "aspect": params.get("aspect") or "9:16",
            "avatar": params.get("avatar") or "female",
            "captions": bool(params.get("captions", True)),
            "downloads": 0,
            "error": "",
            "engine": "azure-a10-avatar-tts-ffmpeg",
        },
        "archived": False,
        "deleted": False,
        "share_token": None,
        "expires_at": exp_dt.isoformat(),
    }
    _save_run(record)
    p_copy = dict(params)
    p_copy["user_id"] = user_id
    th = threading.Thread(target=_execute_video_render_bg, args=(run_id, p_copy), daemon=True)
    th.start()
    return _public_run_view(record)


def save_video_project(user_id: str, plan: str, prompt: str, mp4_bytes: bytes, meta: dict[str, Any]) -> dict[str, Any]:
    _load_azure_env()
    norm_plan = router.normalize_plan(plan)
    lim = PLAN_STORAGE_LIMITS.get(norm_plan, PLAN_STORAGE_LIMITS["free"])
    okey = owner_key_for(user_id)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-vid-" + uuid.uuid4().hex[:5]
    fname = f"video-{run_id}.mp4"
    sha = hashlib.sha256(mp4_bytes).hexdigest()
    s3_key = f"{S3_PREFIX}/{okey}/{run_id}/{fname}"
    _s3_upload(s3_key, mp4_bytes, "video/mp4")

    ws_rel = f"{okey}/video-{run_id}"
    ws = WS_ROOT / ws_rel
    ws.mkdir(parents=True, exist_ok=True)
    readme_txt = (
        f"# Vídeo MP4 Gerado — GAIA Pandora One (Azure A10)\n\n"
        f"- **Prompt:** {prompt}\n"
        f"- **Arquivo:** `{fname}`\n"
        f"- **Formato:** H.264 MP4 (`{meta.get('resolution', '640x360')}`, `{meta.get('duration_sec', 4)}s`)\n"
        f"- **Tamanho:** `{len(mp4_bytes)} bytes`\n"
        f"- **SHA-256:** `{sha}`\n"
        f"- **Motor:** `{meta.get('engine', 'azure-a10-ffmpeg-mp4')}`\n"
    )
    (ws / "README.md").write_text(readme_txt, encoding="utf-8")

    now_dt = datetime.now(timezone.utc)
    exp_dt = now_dt + timedelta(days=lim["retention_days"])
    q_after = _quota_snapshot(user_id, norm_plan)
    record = {
        "run_id": run_id,
        "kind": "video",
        "stage": "ready",
        "at": now_dt.isoformat(),
        "owner_key": okey,
        "user_masked": mask_user(user_id),
        "plan": norm_plan,
        "project": f"video-{sanitize_project_name(prompt[:24])}",
        "workspace_rel": ws_rel,
        "prompt": prompt[:200],
        "prompt_full": prompt[:800],
        "plan_summary": f"Vídeo MP4 ({meta.get('duration_sec', 4)}s, {meta.get('resolution', '640x360')}) renderizado na Azure A10.",
        "provider": "azure-a10-24q",
        "model": meta.get("engine", "azure-a10-ffmpeg-mp4"),
        "tokens": 0,
        "cost_usd": 0.0,
        "quota_after": q_after,
        "files_changed": ["README.md"],
        "files_meta": [{"path": "README.md", "size_bytes": len(readme_txt.encode("utf-8")), "sha256": hashlib.sha256(readme_txt.encode("utf-8")).hexdigest()[:16]}],
        "total_bytes": len(mp4_bytes),
        "test_exit_code": 0,
        "git_commit": "",
        "status": "passed",
        "video_info": {
            "available": True,
            "filename": fname,
            "s3_key": s3_key,
            "format": "mp4",
            "size_bytes": len(mp4_bytes),
            "sha256": sha,
            "duration_sec": int(meta.get("duration_sec") or 4),
            "resolution": str(meta.get("resolution") or "640x360"),
            "render_ms": int(meta.get("render_ms") or 0),
            "engine": str(meta.get("engine") or "azure-a10-ffmpeg-mp4"),
        },
        "archived": False,
        "deleted": False,
        "share_token": None,
        "expires_at": exp_dt.isoformat(),
    }
    _save_run(record)
    out = _public_run_view(record)
    out["video_url"] = _s3_presign(s3_key, fname, inline=True, expires=300)
    out["download_url"] = _s3_presign(s3_key, fname, inline=False, expires=300)
    return out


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
    ei = rec.get("exe_info") or {}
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
        "exe_metadata": ({
            "filename": ei.get("filename"),
            "size_bytes": ei.get("size_bytes"),
            "sha256": ei.get("sha256"),
            "defender_status": ei.get("defender_status"),
        } if ei.get("available") else None),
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
        _s3_delete((rec.get("exe_info") or {}).get("s3_key"))
        _s3_delete((rec.get("video_info") or {}).get("s3_key"))
        _s3_delete((rec.get("video_info") or {}).get("thumb_s3_key"))
        rec["deleted"] = True
        rec["archived"] = True
        rec["share_token"] = None
        rec["deleted_at"] = datetime.now(timezone.utc).isoformat()
        _save_run(rec)
        wp = str(rec.get("workspace_rel") or "")
        if wp and run_id in wp:
            target_ws = (WS_ROOT / wp).resolve()
            if target_ws.exists() and str(target_ws).startswith(str(WS_ROOT.resolve()) + os.sep):
                shutil.rmtree(target_ws, ignore_errors=True)
        return {"run_id": run_id, "deleted": True}
    rec["archived"] = (mode == "archive")
    _save_run(rec)
    return {"run_id": run_id, "archived": rec["archived"]}


def run_task(
    project: str,
    prompt: str,
    test_cmd: list[str],
    user_id: str = "openhands-admin",
    plan: str = "studio",
    build_exe: Any = None,
) -> dict:
    _load_azure_env()
    norm_plan = router.normalize_plan(plan)
    lim = PLAN_STORAGE_LIMITS.get(norm_plan, PLAN_STORAGE_LIMITS["free"])
    quota_before = _quota_snapshot(user_id, norm_plan)

    if quota_before["remaining"] <= 0:
        router._log(user_id, norm_plan, "openhands", "azure", "gpt-4o", 0, 0, 0.0, "quota_blocked")
        raise router.QuotaExceeded(
            f"quota_exceeded: Cota do plano {norm_plan} atingida ({quota_before['used']}/{quota_before['limit']})."
        )

    existing_user = list_user_runs(user_id, norm_plan, include_archived=False)["runs"]
    if len(existing_user) >= lim["max_projects"]:
        raise ValueError(
            f"project_limit_reached: Limite de {lim['max_projects']} projetos ativos no plano {norm_plan}. Arquive ou exclua um projeto antigo."
        )

    want_exe = _should_auto_build_exe(prompt, build_exe)
    okey = owner_key_for(user_id)
    proj_slug = sanitize_project_name(project)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:6]
    ws_rel = f"{okey}/{proj_slug}-{run_id}"
    ws = WS_ROOT / ws_rel
    _init_repo(ws)

    exe_hint = (
        " Suporte `--smoke` em `if __name__ == '__main__':` imprimindo OK e saindo com 0; use apenas biblioteca padrão Python."
        " Inicialize TODAS as variáveis/estado (preferencialmente encapsuladas em uma classe com `self.dados = []` antes de qualquer `atualizar_tabela()` ou widget) e garanta zero NameError/variável indefinida."
        " PROIBIDO usar eval(), exec(), compile(), __import__(), subprocess, os.system ou ctypes (o scanner de segurança bloqueia; em calculadoras use lógica aritmética direta ou ast.parse seguro)."
        if want_exe else ""
    )
    compact_hint = (
        " Seja muito conciso e compacto (código curto sem comentários longos; NÃO gere README.md pois o sistema gera automaticamente)."
        if norm_plan == "free" else " NÃO gere README.md pois o sistema gera automaticamente."
    )
    sys_msg = (
        "Você é o executor OpenHands da GAIA NEMISIS. Retorne SOMENTE um JSON válido no formato: "
        '{"plan": "resumo curto", "files": [{"path": "caminho/relativo.py", "content": "codigo completo"}]}. '
        "Sem markdown, sem texto fora do JSON. Nunca gere arquivos binários, subprocessos de sistema ou scripts perigosos."
        + exe_hint + compact_hint
    )
    res = router.route_chat(
        user_id=user_id,
        plan=norm_plan,
        module="openhands",
        requested_mode="openhands",
        messages=[{"role": "system", "content": sys_msg}, {"role": "user", "content": prompt}],
        local_fallback=lambda m, o: json.dumps({"plan": "fallback", "files": []}),
        max_tokens=2400,
    )
    try:
        parsed = _extract_json(res["text"])
    except Exception:
        res = router.route_chat(
            user_id=user_id,
            plan=norm_plan,
            module="openhands",
            requested_mode="openhands",
            messages=[
                {"role": "system", "content": sys_msg + " IMPORTANTE: produza codigo ULTRA-COMPACTO em 1 unico arquivo .py curto (<45 linhas) para caber no JSON completo sem cortar."},
                {"role": "user", "content": prompt},
            ],
            local_fallback=lambda m, o: json.dumps({"plan": "fallback", "files": []}),
            max_tokens=2400,
        )
        parsed = _extract_json(res["text"])

    if want_exe:
        _cand_files = [{"path": str(f.get("path") or ""), "content": str(f.get("content") or "")} for f in (parsed.get("files") or [])]
        _ok_sec, _sec_find = _scan_sources_for_exe(_cand_files)
        if not _ok_sec and any("dynamic_code_exec_blocked" in x for x in _sec_find):
            _fix_res = router.route_chat(
                user_id=user_id,
                plan=norm_plan,
                module="openhands",
                requested_mode="openhands",
                messages=[
                    {"role": "system", "content": sys_msg},
                    {"role": "user", "content": prompt},
                    {"role": "assistant", "content": json.dumps(parsed, ensure_ascii=False)[:3200]},
                    {"role": "user", "content": "ERRO DE SEGURANÇA: você usou eval() ou exec(), que são bloqueados no build .exe. Reescreva o código substituindo eval()/exec() por um avaliador aritmético seguro usando ast.parse + módulo operator (apenas Add, Sub, Mult, Div, USub) sem NENHUMA chamada a eval ou exec. Retorne SOMENTE o JSON completo no mesmo formato."},
                ],
                local_fallback=lambda m, o: json.dumps(parsed, ensure_ascii=False),
                max_tokens=2400,
            )
            try:
                parsed = _extract_json(_fix_res["text"])
                res["tokens_in"] += _fix_res["tokens_in"]
                res["tokens_out"] += _fix_res["tokens_out"]
                res["cost_usd"] += _fix_res["cost_usd"]
            except Exception:
                pass

    # Static AST undefined-name / SyntaxError verification with up to 2 automatic GPT-4o repair retries
    for _st_try in range(2):
        _cand_files = [{"path": str(f.get("path") or ""), "content": str(f.get("content") or "")} for f in (parsed.get("files") or [])]
        _st_errs = _check_python_static_quality(_cand_files)
        if not _st_errs:
            break
        _st_fix = router.route_chat(
            user_id=user_id,
            plan=norm_plan,
            module="openhands",
            requested_mode="openhands",
            messages=[
                {"role": "system", "content": sys_msg},
                {"role": "user", "content": prompt},
                {"role": "assistant", "content": json.dumps(parsed, ensure_ascii=False)[:4200]},
                {"role": "user", "content": "ERROS ESTÁTICOS DETECTADOS ANTES DO BUILD (corrija TODOS para evitar NameError/SyntaxError):\n" + "\n".join(_st_errs) + "\nRetorne SOMENTE o JSON completo corrigido no mesmo formato."},
            ],
            local_fallback=lambda m, o: json.dumps(parsed, ensure_ascii=False),
            max_tokens=2600,
        )
        try:
            parsed = _extract_json(_st_fix["text"])
            res["tokens_in"] += _st_fix["tokens_in"]
            res["tokens_out"] += _st_fix["tokens_out"]
            res["cost_usd"] += _st_fix["cost_usd"]
        except Exception:
            break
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

    # Always ensure README.md exists
    if not any(p.lower() == "readme.md" for p in changed):
        readme_body = (
            f"# {proj_slug}\n\n"
            f"Gerado pelo **OpenHands · GAIA Pandora One**.\n\n"
            f"## Tarefa\n{prompt}\n\n"
            f"## Arquivos\n" + "\n".join(f"- `{p}`" for p in changed) + "\n\n"
            f"## Como executar\n- Pelo código-fonte: `python3 {next((p for p in changed if p.endswith('.py') and not p.startswith('test_')), 'main.py')}`\n"
            f"- Ou baixe o **executável Windows portátil (.exe)** diretamente em **Meus Projetos** (não requer Python instalado).\n"
        )
        rb = readme_body.encode("utf-8")
        (ws / "README.md").write_bytes(rb)
        changed.append("README.md")
        files_meta.append({"path": "README.md", "size_bytes": len(rb), "sha256": hashlib.sha256(rb).hexdigest()[:16]})

    test_proc = subprocess.run(test_cmd, cwd=ws, capture_output=True, text=True, timeout=60)
    subprocess.run(["git", "add", "-A"], cwd=ws, check=True, capture_output=True)
    commit_msg = f"feat(openhands): {proj_slug} [{run_id}]"
    subprocess.run(["git", "commit", "--allow-empty", "-m", commit_msg], cwd=ws, capture_output=True, text=True)
    sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ws, capture_output=True, text=True).stdout.strip()

    now_dt = datetime.now(timezone.utc)
    exp_dt = now_dt + timedelta(days=lim["retention_days"])
    quota_after = _quota_snapshot(user_id, norm_plan)

    passed_tests = (test_proc.returncode == 0)
    has_py_files = any(p.lower().endswith(".py") for p in changed)
    # Always build portable Windows .exe when requested & Python files exist (do NOT skip GUI tkinter apps when headless Linux lacks $DISPLAY!)
    will_build_exe = want_exe and has_py_files
    record = {
        "run_id": run_id,
        "kind": "code",
        "stage": "building_exe" if will_build_exe else ("ready" if passed_tests else "failed"),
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
        "status": "passed" if passed_tests else "failed",
        "exe_info": ({
            "status": "building",
            "available": False,
            "security_scan": "pending",
            "error": "",
            "downloads": 0,
            "engine": "azure-a10-pyinstaller",
        } if will_build_exe else None),
        "archived": False,
        "deleted": False,
        "share_token": None,
        "expires_at": exp_dt.isoformat(),
    }
    _save_run(record)
    fp_l = RUNS_DIR / "latest.json"
    fp_l.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
    os.chmod(fp_l, 0o644)

    if will_build_exe:
        th = threading.Thread(target=_execute_exe_build_bg, args=(run_id,), daemon=True)
        th.start()

    return _public_run_view(record)


def get_admin_summary() -> dict[str, Any]:
    _load_azure_env()
    total = passed = failed = total_tokens = total_files = 0
    exe_total = exe_passed = exe_failed = exe_downloads = 0
    video_total = video_passed = video_failed = video_downloads = 0
    by_plan: dict[str, dict[str, int]] = {}
    users_seen: set[str] = set()
    recent = []
    recent_builds = []
    recent_videos = []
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
            bp = by_plan.setdefault(pl, {"runs": 0, "passed": 0, "failed": 0, "tokens": 0, "files": 0, "exe_builds": 0, "videos": 0})
            bp["runs"] += 1
            bp["passed" if st == "passed" else "failed"] += 1
            bp["tokens"] += toks
            bp["files"] += fc
            if rec.get("kind") == "video":
                video_total += 1
                bp["videos"] += 1
                vi = rec.get("video_info") or {}
                if vi.get("available"):
                    video_passed += 1
                elif vi.get("status") == "failed" or st == "failed":
                    video_failed += 1
                video_downloads += int(vi.get("downloads") or 0)
                if len(recent_videos) < 10:
                    recent_videos.append({
                        "run_id": rec.get("run_id"),
                        "at": rec.get("at"),
                        "user": rec.get("user_masked") or "admin",
                        "plan": pl,
                        "project": rec.get("project"),
                        "status": vi.get("status") or st,
                        "aspect": vi.get("aspect") or "9:16",
                        "resolution": vi.get("resolution") or "",
                        "duration_sec": float(vi.get("duration_sec") or 0),
                        "size_bytes": int(vi.get("size_bytes") or 0),
                        "voice": vi.get("voice") or "",
                        "avatar": vi.get("avatar") or "",
                        "render_ms": int(vi.get("render_ms") or 0),
                        "downloads": int(vi.get("downloads") or 0),
                        "error": str(vi.get("error") or "")[:120],
                    })
            ei = rec.get("exe_info")
            if ei and ei.get("status") not in (None, "none"):
                exe_total += 1
                bp["exe_builds"] += 1
                if ei.get("available"):
                    exe_passed += 1
                elif ei.get("status") in ("failed", "security_blocked"):
                    exe_failed += 1
                exe_downloads += int(ei.get("downloads") or 0)
                if len(recent_builds) < 10:
                    recent_builds.append({
                        "run_id": rec.get("run_id"),
                        "at": rec.get("at"),
                        "user": rec.get("user_masked") or "admin",
                        "plan": pl,
                        "project": rec.get("project"),
                        "status": ei.get("status"),
                        "filename": ei.get("filename") or "",
                        "size_bytes": int(ei.get("size_bytes") or 0),
                        "sha256": (ei.get("sha256") or "")[:16],
                        "defender": ei.get("defender_status") or "",
                        "duration_ms": int(ei.get("build_duration_ms") or 0),
                        "downloads": int(ei.get("downloads") or 0),
                    })
            if rec.get("owner_key"):
                users_seen.add(rec["owner_key"])
            if len(recent) < 12:
                recent.append({
                    "run_id": rec.get("run_id"),
                    "kind": rec.get("kind") or "code",
                    "at": rec.get("at"),
                    "user": rec.get("user_masked") or "admin",
                    "plan": pl,
                    "project": rec.get("project"),
                    "status": st,
                    "exe_status": (ei or {}).get("status") if ei else "none",
                    "model": rec.get("model"),
                    "tokens": toks,
                    "files_count": fc,
                    "git_commit": rec.get("git_commit"),
                })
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
        "exe_builds_total": exe_total,
        "exe_builds_passed": exe_passed,
        "exe_builds_failed": exe_failed,
        "exe_downloads_total": exe_downloads,
        "video_projects_total": video_total,
        "video_builds_passed": video_passed,
        "video_builds_failed": video_failed,
        "video_downloads_total": video_downloads,
        "quota_blocks_total": oh_blocks,
        "by_plan": by_plan,
        "recent": recent,
        "recent_builds": recent_builds,
        "recent_videos": recent_videos,
    }
