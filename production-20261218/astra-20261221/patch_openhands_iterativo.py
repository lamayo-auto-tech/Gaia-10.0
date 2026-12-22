#!/usr/bin/env python3
"""Correcao profunda OpenHands (2026-12-21 23:18 -03, prompt gaia-tax-auditor-desktop 503).

Causa raiz provada: geracao sincrona em uma unica chamada JSON (teto 6000) truncava
programa complexo, a requisicao HTTP longa morria no proxy (BrokenPipe/503) e cada
chamada Astra queimava 1 da cota de tarefas, inclusive nas falhas.

Correcao arquitetural:
- Router: cota conta TAREFA concluida (task_completed), nao chamada. Etapas internas
  (ok_step) nao consomem cota de tarefa; tokens/custo de cada chamada seguem no ledger.
  Falha de servico nao consome cota (task_failed_refunded, excluido da contagem).
  Orcamento interno de tokens Azure por plano ampliado para geracao multi-etapa
  (cota canonica de tarefas intacta: free 10 total etc.).
- Runner: geracao iterativa (plano de arquivos -> 1 arquivo por chamada Astra com
  checkpoint em disco -> testes -> reparo em chamadas separadas), job assincrono com
  progresso persistido no run (etapa, %, arquivos, chamadas/tokens/custo).
- App: POST /v1/openhands/run retorna 202 imediato (sem timeout de proxy).
- Frontend: polling de progresso com etapa atual visivel.
"""
import pathlib

ROUTER = pathlib.Path("/opt/pandora-one/current/gaia_model_router.py")
RUNNER = pathlib.Path("/opt/gaia-developer/openhands_runner.py")
APP = pathlib.Path("/opt/pandora-one/current/app.py")
UI = pathlib.Path("/opt/pandora-one/ui-v1/openhands-ui.js")
INDEX = pathlib.Path("/opt/pandora-one/ui-v1/index.html")


def sub(path, old, new, count=1):
    s = path.read_text(encoding="utf-8")
    if new in s and old not in s:
        print(f"ja aplicado: {path.name} :: {old[:60]}")
        return
    if old not in s:
        raise SystemExit(f"ANCORA NAO ENCONTRADA em {path}: {old[:120]!r}")
    path.write_text(s.replace(old, new, count), encoding="utf-8")
    print(f"patch: {path.name} :: {old[:60]}")


# ---------------- Router ----------------
# Orcamento interno de tokens: geracao iterativa multi-arquivo consome dezenas de
# milhares de tokens por tarefa complexa; teto antigo (free 20k total) inviabilizava.
# Cota canonica de TAREFAS por plano nao muda.
sub(ROUTER, '"free":    {"tasks": 10,  "period": "total", "azure_tokens": 20_000,',
    '"free":    {"tasks": 10,  "period": "total", "azure_tokens": 200_000,')
sub(ROUTER, '"starter": {"tasks": 50,  "period": "day",   "azure_tokens": 150_000,',
    '"starter": {"tasks": 50,  "period": "day",   "azure_tokens": 1_500_000,')
sub(ROUTER, '"pro":     {"tasks": 150, "period": "day",   "azure_tokens": 500_000,',
    '"pro":     {"tasks": 150, "period": "day",   "azure_tokens": 4_500_000,')
sub(ROUTER, '"studio":  {"tasks": 400, "period": "day",   "azure_tokens": 1_500_000,',
    '"studio":  {"tasks": 400, "period": "day",   "azure_tokens": 12_000_000,')
sub(ROUTER, '"tax":     {"tasks": 300, "period": "day",   "azure_tokens": 1_000_000,',
    '"tax":     {"tasks": 300, "period": "day",   "azure_tokens": 9_000_000,')

# _usage: conta tarefa concluida, nao chamada interna; estorno nao conta nem token.
sub(ROUTER, '''    # Only count actual task calls (exclude quota_exceeded audit rows)
    if cfg["period"] == "total":
        row = con.execute(
            "SELECT COUNT(*), COALESCE(SUM(CASE WHEN provider='azure' "
            "THEN tokens_in+tokens_out ELSE 0 END), 0) FROM usage "
            "WHERE user_hash=? AND status NOT LIKE 'quota_blocked%'",
            (uh,),
        ).fetchone()
    else:
        row = con.execute(
            "SELECT COUNT(*), COALESCE(SUM(CASE WHEN provider='azure' "
            "THEN tokens_in+tokens_out ELSE 0 END), 0) FROM usage "
            "WHERE user_hash=? AND day=? AND status NOT LIKE 'quota_blocked%'",
            (uh, d),
        ).fetchone()''',
    '''    # Cota conta TAREFA concluida, nao chamada interna: etapas de geracao
    # (ok_step/fallback_step), bloqueios e falhas estornadas nao consomem cota.
    # Tokens de etapas contam no orcamento do plano, exceto linhas estornadas
    # (falha de servico nao queima cota nem orcamento do usuario).
    _task = ("SUM(CASE WHEN status NOT LIKE 'quota_blocked%' "
             "AND status NOT LIKE '%_step%' AND status NOT LIKE 'task_failed%' "
             "AND status NOT LIKE '%_refunded' THEN 1 ELSE 0 END) "
             "- SUM(CASE WHEN status='task_refund' THEN 1 ELSE 0 END)")
    _tok = ("COALESCE(SUM(CASE WHEN provider='azure' AND status NOT LIKE '%_refunded' "
            "THEN tokens_in+tokens_out ELSE 0 END), 0)")
    if cfg["period"] == "total":
        row = con.execute(
            f"SELECT {_task}, {_tok} FROM usage WHERE user_hash=?", (uh,)
        ).fetchone()
    else:
        row = con.execute(
            f"SELECT {_task}, {_tok} FROM usage WHERE user_hash=? AND day=?",
            (uh, d),
        ).fetchone()''')

# _azure_call timeout parametrizavel
sub(ROUTER, "def _azure_call(messages, max_out, transport=None, deployment=None):",
    "def _azure_call(messages, max_out, transport=None, deployment=None, timeout_s=None):")
sub(ROUTER, 'timeout = float(_env("GAIA_ASTRA_TIMEOUT_S", "120"))',
    'timeout = float(timeout_s or _env("GAIA_ASTRA_TIMEOUT_S", "240"))')
sub(ROUTER, 'timeout = float(_env("GAIA_AZURE_TIMEOUT_S", "30"))',
    'timeout = float(timeout_s or _env("GAIA_AZURE_TIMEOUT_S", "60"))')

# route_chat: count_task + timeout_s
sub(ROUTER, """def route_chat(user_id, plan, module, messages, local_fallback,
               max_tokens=None, transport=None, day=None, requested_mode=None):""",
    """def route_chat(user_id, plan, module, messages, local_fallback,
               max_tokens=None, transport=None, day=None, requested_mode=None,
               count_task=True, timeout_s=None):""")
sub(ROUTER, "    if tasks_used >= cfg[\"tasks\"]:",
    "    if count_task and tasks_used >= cfg[\"tasks\"]:")
sub(ROUTER, "data = _azure_call(messages, max_out, transport=transport, deployment=dep)",
    "data = _azure_call(messages, max_out, transport=transport, deployment=dep, timeout_s=timeout_s)")
sub(ROUTER, 'st = "ok_cost_alert" if cost_alert else "ok"',
    'st = ("ok" if count_task else "ok_step") + (":cost_alert" if cost_alert else "")')
sub(ROUTER, 'st = f"fallback:{reason}" + (":cost_alert" if cost_alert else "")',
    'st = f"fallback{chr(95) if count_task else chr(95)+\'step:\'}{reason}" + (":cost_alert" if cost_alert else "")')
# quota_used reflete contagem real
s = ROUTER.read_text(encoding="utf-8")
s = s.replace('"quota_used": tasks_used + 1,',
              '"quota_used": tasks_used + (1 if count_task else 0),')
ROUTER.write_text(s, encoding="utf-8")
print("patch: router quota_used")

# ---------------- Runner: view publica com progresso ----------------
sub(RUNNER, '''        "quota_before": rec.get("quota_before"),
        "quota_after": rec.get("quota_after"),''',
    '''        "quota_before": rec.get("quota_before"),
        "quota_after": rec.get("quota_after"),
        "progress": rec.get("progress") or "",
        "progress_pct": rec.get("progress_pct") or 0,
        "steps": rec.get("steps") or [],
        "calls": rec.get("calls") or [],
        "quota_refunded": bool(rec.get("quota_refunded")),''')

# Chamadas internas existentes (heal .exe, video) nao consomem cota de tarefa.
s = RUNNER.read_text(encoding="utf-8")
head, sep, tail = s.partition("\ndef run_task(")
assert sep, "run_task nao encontrado"
head = head.replace("router.route_chat(", "router.route_chat(count_task=False, timeout_s=240, ")
RUNNER.write_text(head + sep + tail, encoding="utf-8")
print("patch: runner chamadas internas count_task=False")

# ---------------- Runner: novo run_task iterativo + assincrono ----------------
NEW_RUNNER = '''
# ===== Geracao iterativa multi-etapa + job assincrono (2026-12-21) =====
# Uma chamada Astra por arquivo, checkpoint em disco, progresso persistido.
# Cota: 1 tarefa por programa concluido; falha de servico estorna (nao consome).

def _oh_progress(rec: dict[str, Any], stage: str, msg: str, pct: int) -> None:
    rec["stage"] = stage
    rec["progress"] = msg
    rec["progress_pct"] = int(pct)
    rec.setdefault("steps", []).append(
        {"stage": stage, "msg": msg, "at": datetime.now(timezone.utc).isoformat()})
    _save_run(rec)


def _oh_call(rec, user_id, plan, stage, messages, max_tokens=6000):
    res = router.route_chat(
        count_task=False, timeout_s=240,
        user_id=user_id, plan=plan, module="openhands",
        requested_mode="openhands", messages=messages,
        local_fallback=lambda m, o: "",
        max_tokens=max_tokens,
    )
    rec.setdefault("calls", []).append({
        "stage": stage, "provider": res["provider"], "model": res["model"],
        "tokens_in": res["tokens_in"], "tokens_out": res["tokens_out"],
        "cost_usd": round(res["cost_usd"], 6),
        "fallback_reason": res.get("fallback_reason"),
    })
    rec["tokens"] = int(rec.get("tokens") or 0) + res["tokens_in"] + res["tokens_out"]
    rec["cost_usd"] = round(float(rec.get("cost_usd") or 0) + res["cost_usd"], 6)
    rec["provider"] = res["provider"]
    rec["model"] = res["model"]
    _save_run(rec)
    if res["provider"] != "azure":
        raise RuntimeError(
            "azure_unavailable: o modelo Astra nao respondeu agora ("
            + str(res.get("fallback_reason") or "fallback") + ").")
    return res


def _strip_fence(txt: str) -> str:
    t = str(txt or "").strip()
    if t.startswith("```"):
        t = t.split("\\n", 1)[1] if "\\n" in t else t[3:]
        if "```" in t:
            t = t.rsplit("```", 1)[0]
    return t.strip("\\n")


_OH_RULES = (
    "Use apenas biblioteca padrao Python. PROIBIDO eval(), exec(), compile(), "
    "__import__(), subprocess, os.system, ctypes e socket. GUI em tkinter protegida "
    "por if __name__ == '__main__':, com suporte a --smoke imprimindo OK e saindo 0. "
    "Inicialize todo o estado antes de usar. Testes unittest sem GUI, importando a "
    "logica sem abrir janela. Codigo compacto, sem comentarios longos."
)


def _oh_generate(rec, ws, prompt, user_id, norm_plan, want_exe, lim):
    _oh_progress(rec, "planning", "Planejando os arquivos do programa com o Astra...", 5)
    plan_sys = (
        "Voce e o arquiteto OpenHands da GAIA NEMISIS. Retorne SOMENTE JSON valido: "
        '{"plan":"resumo curto","entrypoint":"main.py","files":[{"path":"modulo.py",'
        '"purpose":"o que faz","exports":"classes/funcoes publicas com assinaturas"}]}. '
        "Maximo 8 arquivos, incluindo 1 arquivo test_*.py com testes reais e os arquivos "
        "de exemplo que a tarefa pedir (ex.: .xml). Um modulo por responsabilidade. "
        "Nao inclua README.md. " + _OH_RULES
    )
    res = _oh_call(rec, user_id, norm_plan, "planning", [
        {"role": "system", "content": plan_sys},
        {"role": "user", "content": prompt},
    ], max_tokens=2500)
    try:
        spec = _extract_json(res["text"])
    except Exception as exc:
        raise RuntimeError("generation_failed: plano de arquivos invalido (" + str(exc)[:120] + ")")
    files_spec = [f for f in (spec.get("files") or []) if f.get("path")][:8]
    if not files_spec:
        raise RuntimeError("generation_failed: plano sem arquivos.")
    if not any(str(f["path"]).split("/")[-1].startswith("test_") for f in files_spec):
        files_spec.append({"path": "test_app.py", "purpose": "testes unittest da logica",
                           "exports": "TestCase"})
    rec["plan_summary"] = str(spec.get("plan") or "")[:500]
    entrypoint = str(spec.get("entrypoint") or "main.py")
    interfaces = "\\n".join(
        f"- {f['path']}: {f.get('purpose','')} | exports: {f.get('exports','')}"
        for f in files_spec)
    changed, files_meta, total_bytes = [], [], 0
    n = len(files_spec)
    for i, f in enumerate(files_spec, 1):
        rel = _validate_rel_path(str(f["path"]))
        rel_norm = str(rel).replace("\\\\", "/")
        _oh_progress(rec, "generating",
                     f"Gerando arquivo {i}/{n}: {rel_norm} (Astra)...",
                     5 + int(60 * i / n))
        sys_msg = (
            "Voce e o executor OpenHands da GAIA NEMISIS. Retorne SOMENTE o conteudo "
            f"completo do arquivo {rel_norm}, sem markdown e sem explicacao. "
            + _OH_RULES
        )
        user_msg = (
            f"Tarefa: {prompt}\\n\\nArquitetura (todos os arquivos):\\n{interfaces}\\n\\n"
            f"Gere agora SOMENTE {rel_norm} ({f.get('purpose','')}). "
            f"Exports esperados: {f.get('exports','')}. "
            "Importe os outros modulos pelos nomes/assinaturas da arquitetura. "
            "Maximo aproximado de 220 linhas, completo e executavel."
        )
        content = ""
        for attempt in range(2):
            r = _oh_call(rec, user_id, norm_plan, f"file:{rel_norm}", [
                {"role": "system", "content": sys_msg},
                {"role": "user", "content": user_msg if attempt == 0 else
                 user_msg + "\\nA versao anterior foi cortada: seja mais compacto."},
            ], max_tokens=6000)
            content = _strip_fence(r["text"])
            if r["tokens_out"] < 5950 and content:
                break
        if not content:
            raise RuntimeError(f"generation_failed: arquivo {rel_norm} veio vazio.")
        cb = content.encode("utf-8")
        if len(cb) > lim["max_file_bytes"]:
            raise ValueError(f"file_too_large: {rel_norm} excede {lim['max_file_bytes']} bytes.")
        total_bytes += len(cb)
        if total_bytes > lim["max_run_bytes"]:
            raise ValueError(f"project_size_exceeded: total excede {lim['max_run_bytes']} bytes no plano {norm_plan}.")
        target = (ws / rel).resolve()
        if not str(target).startswith(str(ws.resolve()) + os.sep):
            raise ValueError(f"Unsafe path rejected: {rel}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(cb)  # checkpoint em disco a cada arquivo
        changed.append(rel_norm)
        files_meta.append({"path": rel_norm, "size_bytes": len(cb),
                           "sha256": hashlib.sha256(cb).hexdigest()[:16]})
        rec["files_changed"] = list(changed)
        rec["files_meta"] = list(files_meta)
        _save_run(rec)
    return spec, entrypoint, changed, files_meta, total_bytes


def _oh_repair(rec, ws, prompt, user_id, norm_plan, changed, test_out):
    bundle = []
    for rel_norm in changed:
        if rel_norm.endswith(".py"):
            bundle.append(f"### {rel_norm}\\n" + (ws / rel_norm).read_text(encoding="utf-8", errors="replace")[:6000])
    sys_msg = (
        "Voce e o executor OpenHands da GAIA NEMISIS em modo reparo. Retorne SOMENTE "
        'JSON valido: {"files":[{"path":"...","content":"..."}]} apenas com os arquivos '
        "corrigidos completos. " + _OH_RULES
    )
    r = _oh_call(rec, user_id, norm_plan, "repair", [
        {"role": "system", "content": sys_msg},
        {"role": "user", "content": f"Tarefa: {prompt}\\n\\nFalha dos testes:\\n{test_out[:3000]}\\n\\nArquivos atuais:\\n" + "\\n\\n".join(bundle)[:24000]},
    ], max_tokens=6000)
    fixed = _extract_json(r["text"])
    for f in fixed.get("files") or []:
        rel = _validate_rel_path(str(f["path"]))
        rel_norm = str(rel).replace("\\\\", "/")
        if rel_norm not in changed:
            continue
        (ws / rel).write_text(str(f.get("content") or ""), encoding="utf-8")


def _create_task_record(project, prompt, user_id, plan, build_exe):
    _load_azure_env()
    norm_plan = router.normalize_plan(plan)
    lim = PLAN_STORAGE_LIMITS.get(norm_plan, PLAN_STORAGE_LIMITS["free"])
    quota_before = _quota_snapshot(user_id, norm_plan)
    if quota_before["remaining"] <= 0:
        router._log(user_id, norm_plan, "openhands", "azure", "gpt-6.3-astra", 0, 0, 0.0, "quota_blocked")
        raise router.QuotaExceeded(
            f"quota_exceeded: Cota do plano {norm_plan} atingida ({quota_before['used']}/{quota_before['limit']}).")
    existing_user = list_user_runs(user_id, norm_plan, include_archived=False)["runs"]
    active = [r for r in existing_user if r.get("stage") not in ("failed",)]
    if len(active) >= lim["max_projects"]:
        raise ValueError(
            f"project_limit_reached: Limite de {lim['max_projects']} projetos ativos no plano {norm_plan}. Arquive ou exclua um projeto antigo.")
    want_exe = _should_auto_build_exe(prompt, build_exe)
    okey = owner_key_for(user_id)
    proj_slug = sanitize_project_name(project)
    run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:6]
    ws_rel = f"{okey}/{proj_slug}-{run_id}"
    now_dt = datetime.now(timezone.utc)
    rec = {
        "run_id": run_id, "kind": "code", "stage": "queued", "status": "running",
        "progress": "Na fila: o Astra vai planejar e gerar o programa em etapas...",
        "progress_pct": 2, "steps": [], "calls": [],
        "at": now_dt.isoformat(), "owner_key": okey,
        "user_masked": mask_user(user_id), "plan": norm_plan,
        "project": proj_slug, "workspace_rel": ws_rel,
        "prompt": prompt[:200], "prompt_full": prompt[:6000],
        "plan_summary": "", "provider": "azure", "model": "gpt-6.3-astra",
        "tokens": 0, "cost_usd": 0.0,
        "quota_before": quota_before, "quota_after": None,
        "quota_refunded": False,
        "files_changed": [], "files_meta": [], "total_bytes": 0,
        "test_exit_code": None, "test_stdout": "", "test_stderr": "",
        "git_commit": "", "error": "", "exe_info": None,
        "want_exe": bool(want_exe),
        "archived": False, "deleted": False, "share_token": None,
        "expires_at": (now_dt + timedelta(days=lim["retention_days"])).isoformat(),
    }
    _save_run(rec)
    return rec


def _execute_task(run_id: str) -> dict[str, Any]:
    rec = _load_run_raw(run_id)
    if not rec:
        raise FileNotFoundError("project_not_found")
    _load_azure_env()
    norm_plan = rec.get("plan") or "free"
    lim = PLAN_STORAGE_LIMITS.get(norm_plan, PLAN_STORAGE_LIMITS["free"])
    # user_id nao fica no record; owner_key basta p/ ledger via hash estavel abaixo
    user_id = rec.get("_user_id") or rec.get("owner_key") or "openhands-user"
    prompt = rec.get("prompt_full") or ""
    want_exe = bool(rec.get("want_exe"))
    ws = WS_ROOT / rec["workspace_rel"]
    try:
        _init_repo(ws)
        spec, entrypoint, changed, files_meta, total_bytes = _oh_generate(
            rec, ws, prompt, user_id, norm_plan, want_exe, lim)
        # README automatico (sem chamada)
        if not any(p.lower() == "readme.md" for p in changed):
            readme = (f"# {rec['project']}\\n\\nGerado pelo **OpenHands - GAIA Pandora One** "
                      f"com GPT-6.3 Astra em etapas.\\n\\n## Tarefa\\n{prompt}\\n\\n## Arquivos\\n"
                      + "\\n".join(f"- `{p}`" for p in changed)
                      + f"\\n\\n## Como executar\\n- Codigo-fonte: `python3 {entrypoint}`\\n"
                      "- Ou baixe o executavel Windows portatil (.exe) em Meus Projetos.\\n")
            rb = readme.encode("utf-8")
            (ws / "README.md").write_bytes(rb)
            changed.append("README.md")
            files_meta.append({"path": "README.md", "size_bytes": len(rb),
                               "sha256": hashlib.sha256(rb).hexdigest()[:16]})
            total_bytes += len(rb)
        rec["files_changed"] = changed
        rec["files_meta"] = files_meta
        rec["total_bytes"] = total_bytes
        # Testes + reparo em chamadas separadas
        test_cmd = ["python3", "-m", "unittest", "discover", "-v"]
        test_proc = None
        for attempt in range(3):
            _oh_progress(rec, "testing",
                         "Executando testes automatizados..." if attempt == 0
                         else f"Reexecutando testes apos reparo {attempt}/2...",
                         70 + attempt * 6)
            test_proc = subprocess.run(test_cmd, cwd=ws, capture_output=True, text=True, timeout=120)
            if test_proc.returncode == 0:
                break
            if attempt < 2:
                _oh_progress(rec, "repairing",
                             "Testes falharam: Astra corrigindo o codigo...", 74 + attempt * 6)
                _oh_repair(rec, ws, prompt, user_id, norm_plan, changed,
                           (test_proc.stdout + "\\n" + test_proc.stderr))
                for fm in files_meta:
                    fp = ws / fm["path"]
                    if fp.exists():
                        data = fp.read_bytes()
                        fm["size_bytes"] = len(data)
                        fm["sha256"] = hashlib.sha256(data).hexdigest()[:16]
        rec["test_exit_code"] = test_proc.returncode
        rec["test_stdout"] = test_proc.stdout.strip()[:1200]
        rec["test_stderr"] = test_proc.stderr.strip()[:1200]
        if test_proc.returncode != 0:
            raise RuntimeError("tests_failed: os testes nao passaram apos os reparos automaticos.")
        # Scan de seguranca p/ .exe
        if want_exe:
            payload = [{"path": p, "content": (ws / p).read_text(encoding="utf-8", errors="replace")}
                       for p in changed if p.endswith(".py")]
            safe, findings = _scan_sources_for_exe(payload)
            if not safe:
                _oh_progress(rec, "repairing", "Ajustando o codigo para o build .exe...", 88)
                _oh_repair(rec, ws, prompt, user_id, norm_plan, changed,
                           "Scanner de seguranca do .exe bloqueou: " + ", ".join(findings[:6])
                           + ". Remova eval/exec/subprocess/ctypes/socket mantendo a funcionalidade.")
                test_proc = subprocess.run(test_cmd, cwd=ws, capture_output=True, text=True, timeout=120)
                rec["test_exit_code"] = test_proc.returncode
                if test_proc.returncode != 0:
                    raise RuntimeError("tests_failed: testes falharam apos ajuste de seguranca.")
        subprocess.run(["git", "add", "-A"], cwd=ws, check=True, capture_output=True)
        subprocess.run(["git", "commit", "--allow-empty", "-m",
                        f"feat(openhands): {rec['project']} [{run_id}]"],
                       cwd=ws, capture_output=True, text=True)
        rec["git_commit"] = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"], cwd=ws,
            capture_output=True, text=True).stdout.strip()
        # Sucesso: consome exatamente 1 tarefa da cota
        router._log(user_id, norm_plan, "openhands", "azure", "gpt-6.3-astra",
                    0, 0, 0.0, "task_completed")
        rec["quota_after"] = _quota_snapshot(user_id, norm_plan)
        rec["status"] = "passed"
        has_py = any(p.lower().endswith(".py") for p in changed)
        if want_exe and has_py:
            rec["exe_info"] = {"status": "building", "available": False,
                               "security_scan": "pending", "error": "", "downloads": 0,
                               "engine": "azure-a10-pyinstaller"}
            _oh_progress(rec, "building_exe",
                         "Programa pronto e testes OK! Compilando executavel (.exe) na Azure A10...", 92)
            threading.Thread(target=_execute_exe_build_bg, args=(run_id,), daemon=True).start()
        else:
            _oh_progress(rec, "ready", "Programa pronto em Meus Projetos.", 100)
        _save_run(rec)
        return _public_run_view(rec)
    except Exception as exc:
        # Falha de servico/geracao: NAO consome cota (estorno registrado)
        router._log(user_id, norm_plan, "openhands", "azure", "gpt-6.3-astra",
                    0, 0, 0.0, "task_failed_refunded")
        rec["status"] = "failed"
        rec["quota_refunded"] = True
        rec["quota_after"] = _quota_snapshot(user_id, norm_plan)
        rec["error"] = str(exc)[:500]
        _oh_progress(rec, "failed",
                     "A geracao falhou e sua cota NAO foi consumida. Causa: "
                     + str(exc)[:220] + " Tente novamente.", 100)
        _save_run(rec)
        return _public_run_view(rec)


def start_task(project, prompt, test_cmd=None, user_id="openhands-admin",
               plan="studio", build_exe=None) -> dict:
    rec = _create_task_record(project, prompt, user_id, plan, build_exe)
    rec["_user_id"] = user_id
    _save_run(rec)
    threading.Thread(target=_execute_task, args=(rec["run_id"],), daemon=True).start()
    return _public_run_view(rec)


def run_task(project: str, prompt: str, test_cmd: list[str],
             user_id: str = "openhands-admin", plan: str = "studio",
             build_exe: Any = None) -> dict:
    rec = _create_task_record(project, prompt, user_id, plan, build_exe)
    rec["_user_id"] = user_id
    _save_run(rec)
    return _execute_task(rec["run_id"])

'''

s = RUNNER.read_text(encoding="utf-8")
start = s.index("\ndef run_task(")
end = s.index("\ndef get_admin_summary()")
if "Geracao iterativa multi-etapa" in s:
    print("ja aplicado: runner iterativo")
else:
    RUNNER.write_text(s[:start] + "\n" + NEW_RUNNER + s[end:], encoding="utf-8")
    print("patch: runner iterativo")

# _user_id nao pode vazar na view publica (view ja e whitelist) - ok.

# ---------------- App: 202 assincrono + prompt maior ----------------
sub(APP, "if len(prompt) < 10 or len(prompt) > 2000:",
    "if len(prompt) < 10 or len(prompt) > 6000:")
sub(APP, '"Prompt deve ter entre 10 e 2000 caracteres."',
    '"Prompt deve ter entre 10 e 6000 caracteres."')
sub(APP, """                    rec = _ohr.run_task(
                        proj, prompt, ["python3", "-m", "unittest", "discover", "-v"],
                        user_id=uid_s,
                        plan=plan_s,
                        build_exe=obj.get("build_exe"),
                    )
                    return self.send_json(200, {"success": True, "run": rec})""",
    """                    rec = _ohr.start_task(
                        proj, prompt, ["python3", "-m", "unittest", "discover", "-v"],
                        user_id=uid_s,
                        plan=plan_s,
                        build_exe=obj.get("build_exe"),
                    )
                    return self.send_json(202, {"success": True, "run": rec})""")

# ---------------- Frontend: progresso visivel ----------------
sub(UI, """    if (stage === 'building_exe') return T('Compilando executável Windows (.exe) na Azure A10...', 'Building Windows executable (.exe) on Azure A10...');""",
    """    if (stage === 'queued') return T('Na fila...', 'Queued...');
    if (stage === 'planning') return T('Planejando arquivos com o Astra...', 'Planning files with Astra...');
    if (stage === 'generating') return T('Gerando programa em etapas com o Astra...', 'Generating program in stages with Astra...');
    if (stage === 'testing') return T('Executando testes automatizados...', 'Running automated tests...');
    if (stage === 'repairing') return T('Corrigindo o código com o Astra...', 'Fixing code with Astra...');
    if (stage === 'building_exe') return T('Compilando executável Windows (.exe) na Azure A10...', 'Building Windows executable (.exe) on Azure A10...');""")
sub(UI, """          st.textContent = buildExe ? T('Código pronto! Compilando executável (.exe) na Azure A10 e abrindo detalhes...', 'Code ready! Building Windows (.exe) on Azure A10 and opening details...') : T('Concluído! Abrindo arquivos...', 'Done! Opening files...');""",
    """          st.textContent = (r.progress || T('Gerando em etapas com o Astra: acompanhe o progresso em Meus Projetos...', 'Generating in stages with Astra: follow progress in My Projects...'));""")
sub(UI, """      st.textContent = T('1/3 Gerando código e executando testes automatizados...', '1/3 Generating code and running automated tests...');""",
    """      st.textContent = T('Enviando para a fila: o Astra gera em etapas (plano, arquivos, testes, .exe) e você acompanha o progresso...', 'Queueing: Astra generates in stages (plan, files, tests, .exe) and you follow progress...');""")
sub(INDEX, "openhands-ui.js?v=20261221err1", "openhands-ui.js?v=20261221iter1")

print("PATCH_OK")
