#!/usr/bin/env python3
"""Geracao de imagens Pandora One -> FLUX.1-schnell na GPU A10 (2026-12-21).
Substitui SD-turbo CPU 512x512 local. Cota por usuario/plano (1 tarefa por
imagem concluida, falha estorna), ledger, entrega em Meus Projetos."""
import pathlib

RUNNER = pathlib.Path("/opt/gaia-developer/openhands_runner.py")
APP = pathlib.Path("/opt/pandora-one/current/app.py")


def sub(path, old, new):
    s = path.read_text(encoding="utf-8")
    if new in s and old not in s:
        print("ja aplicado:", old[:60]); return
    if old not in s:
        raise SystemExit(f"ANCORA NAO ENCONTRADA em {path}: {old[:120]!r}")
    path.write_text(s.replace(old, new, 1), encoding="utf-8")
    print("patch:", path.name, old[:60])


if "start_image_project" not in RUNNER.read_text(encoding="utf-8"):
    code = '''

# ===== Imagem FLUX na GPU A10 (2026-12-21) =====
def start_image_project(user_id: str, plan: str, prompt: str,
                        width: int = 1024, height: int = 1024) -> dict[str, Any]:
    _load_azure_env()
    norm_plan = router.normalize_plan(plan)
    quota_before = _quota_snapshot(user_id, norm_plan)
    if quota_before["remaining"] <= 0:
        router._log(user_id, norm_plan, "image_flux", "azure-a10-24q",
                    "flux.1-schnell", 0, 0, 0.0, "quota_blocked")
        raise router.QuotaExceeded(
            f"quota_exceeded: Cota do plano {norm_plan} atingida ({quota_before['used']}/{quota_before['limit']}).")
    okey = owner_key_for(user_id)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-img" + uuid.uuid4().hex[:4]
    ws_rel = f"{okey}/imagem-flux-{run_id}"
    now_dt = datetime.now(timezone.utc)
    lim = PLAN_STORAGE_LIMITS.get(norm_plan, PLAN_STORAGE_LIMITS["free"])
    rec = {
        "run_id": run_id, "kind": "image", "stage": "generating_image",
        "status": "running", "progress": "Gerando imagem com FLUX na GPU A10...",
        "progress_pct": 30, "steps": [], "calls": [],
        "at": now_dt.isoformat(), "owner_key": okey, "_user_id": user_id,
        "user_masked": mask_user(user_id), "plan": norm_plan,
        "project": "imagem-flux", "workspace_rel": ws_rel,
        "prompt": prompt[:200], "prompt_full": prompt[:1200],
        "provider": "azure-a10-24q", "model": "flux.1-schnell",
        "tokens": 0, "cost_usd": 0.0, "quota_before": quota_before,
        "quota_after": None, "quota_refunded": False,
        "files_changed": [], "files_meta": [], "error": "",
        "image_info": {"status": "generating", "engine": "flux.1-schnell-cuda-a10"},
        "archived": False, "deleted": False, "share_token": None,
        "expires_at": (now_dt + timedelta(days=lim["retention_days"])).isoformat(),
    }
    _save_run(rec)

    def _bg():
        r = _load_run_raw(run_id)
        try:
            code, resp = _call_a10("/image/flux",
                                   {"prompt": prompt, "width": width, "height": height, "steps": 4},
                                   timeout=900)
            if code != 200 or not resp.get("ok"):
                raise RuntimeError(f"a10_image_failed:{code}:{str(resp.get('error'))[:160]}")
            ws = WS_ROOT / ws_rel
            ws.mkdir(parents=True, exist_ok=True)
            data = base64.b64decode(resp["image_b64"])
            (ws / "imagem.png").write_bytes(data)
            router._log(user_id, norm_plan, "image_flux", "azure-a10-24q",
                        "flux.1-schnell", 0, 0, 0.0, "task_completed")
            r["status"] = "passed"
            r["files_changed"] = ["imagem.png"]
            r["files_meta"] = [{"path": "imagem.png", "size_bytes": len(data),
                                "sha256": hashlib.sha256(data).hexdigest()[:16]}]
            r["image_info"] = {"status": "ready", "engine": resp.get("engine"),
                               "width": resp.get("width"), "height": resp.get("height"),
                               "steps": resp.get("steps"), "gen_s": resp.get("gen_s"),
                               "load_s": resp.get("load_s"),
                               "gpu_peak_util_pct": resp.get("gpu_peak_util_pct"),
                               "vram_peak_mib": resp.get("vram_peak_mib"),
                               "sys": resp.get("sys"), "size_bytes": len(data)}
            r["quota_after"] = _quota_snapshot(user_id, norm_plan)
            _oh_progress(r, "ready", "Imagem pronta em Meus Projetos.", 100)
        except Exception as exc:
            router._log(user_id, norm_plan, "image_flux", "azure-a10-24q",
                        "flux.1-schnell", 0, 0, 0.0, "task_failed_refunded")
            r["status"] = "failed"
            r["quota_refunded"] = True
            r["quota_after"] = _quota_snapshot(user_id, norm_plan)
            r["error"] = str(exc)[:400]
            r["image_info"] = {"status": "failed", "error": str(exc)[:300]}
            _oh_progress(r, "failed",
                         "A geracao de imagem falhou e sua cota NAO foi consumida. Causa: "
                         + str(exc)[:200], 100)
        _save_run(r)

    threading.Thread(target=_bg, daemon=True).start()
    return _public_run_view(rec)


def get_image_status(user_id: str, run_id: str) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec or rec.get("owner_key") != owner_key_for(user_id):
        raise FileNotFoundError("project_not_found")
    out = {"job_id": run_id, "status": rec.get("status"),
           "stage": rec.get("stage"), "progress": rec.get("progress"),
           "image_info": rec.get("image_info"), "error": rec.get("error") or ""}
    if rec.get("status") == "passed":
        fp = (WS_ROOT / rec["workspace_rel"] / "imagem.png")
        if fp.exists():
            out["image_base64"] = base64.b64encode(fp.read_bytes()).decode("ascii")
            out["mime_type"] = "image/png"
    return out

'''
    s = RUNNER.read_text(encoding="utf-8")
    anchor = "\ndef get_admin_summary()"
    RUNNER.write_text(s.replace(anchor, code + anchor, 1), encoding="utf-8")
    print("patch: runner imagem flux")

# view publica expoe image_info
sub(RUNNER, '''        "video_info": _public_video_view(rec.get("video_info")),''',
    '''        "video_info": _public_video_view(rec.get("video_info")),
        "image_info": rec.get("image_info"),''')

print("PATCH_IMAGEM_FLUX_OK")

# App: creative/generate+status -> FLUX A10 via runner (cota/ledger/Meus Projetos)
_s = APP.read_text(encoding="utf-8")
_start = _s.index('            if self.path == "/v1/creative/generate":')
_end = _s.index('            if self.path == "/v1/openhands/run":')
_new_block = '''            if self.path == "/v1/creative/generate":
                prompt = obj.get("prompt")
                if not isinstance(prompt, str) or not 8 <= len(prompt.strip()) <= 1200:
                    return self.send_json(400, {"error": "prompt_invalid"})
                import sys as _sys
                if "/opt/gaia-developer" not in _sys.path:
                    _sys.path.insert(0, "/opt/gaia-developer")
                import openhands_runner as _ohr
                _role = str(c.get("role") or "").lower()
                _plan = "studio" if _role == "admin" else str(c.get("plan") or "free").lower()
                _uid = str(c.get("email") or c.get("sub") or c.get("id") or "pandora-user")
                try:
                    rec = _ohr.start_image_project(_uid, _plan, prompt.strip())
                except Exception as _e:
                    if "quota" in str(_e).lower():
                        return self.send_json(429, {"error": "quota_exceeded", "message": str(_e)[:300]})
                    logging.exception("creative_flux_start_failed")
                    return self.send_json(503, {"error": "image_service_unavailable"})
                return self.send_json(202, {"job_id": rec["run_id"], "status": "queued",
                                            "engine": "flux.1-schnell-cuda-a10"})

            if self.path == "/v1/creative/status":
                import sys as _sys
                if "/opt/gaia-developer" not in _sys.path:
                    _sys.path.insert(0, "/opt/gaia-developer")
                import openhands_runner as _ohr
                _uid = str(c.get("email") or c.get("sub") or c.get("id") or "pandora-user")
                try:
                    st = _ohr.get_image_status(_uid, str(obj.get("job_id") or ""))
                except Exception:
                    return self.send_json(404, {"error": "image_job_not_found"})
                st["status"] = {"passed": "completed", "running": "running",
                                "failed": "failed"}.get(st["status"], st["status"])
                return self.send_json(200, st)

'''
if "start_image_project" not in _s:
    APP.write_text(_s[:_start] + _new_block + _s[_end:], encoding="utf-8")
    print("patch: app creative flux")

UI = pathlib.Path("/opt/pandora-one/ui-v1/app.js")
sub(UI, 'setStatus("Enviando descrição para o gerador local...");',
    'setStatus("Enviando descrição para o FLUX na GPU Azure A10...");')
sub(UI, 'const deadline = Date.now() + 240000;',
    'const deadline = Date.now() + 900000;')
sub(UI, 'setStatus("Imagem na fila. O processamento é feito localmente na Pandora 3.");',
    'setStatus("Imagem na fila da GPU Azure A10 (FLUX.1-schnell)...");')
sub(UI, '"Imagem criada localmente · 512 × 512 · seed " + job.seed',
    '"Imagem criada com FLUX.1-schnell na GPU Azure A10 · 1024 × 1024 · salva em Meus Projetos"')
sub(UI, 'setStatus("Imagem pronta. Nenhum serviço externo foi utilizado.");',
    'setStatus("Imagem pronta na GPU A10 e salva em Meus Projetos.");')
print("PATCH_IMAGEM_FLUX_APP_OK")
