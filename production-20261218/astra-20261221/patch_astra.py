#!/usr/bin/env python3
"""Liga GPT-6.3 Astra (Azure Global Standard) em OpenHands, tela 6.3 e diretor de video.
Aplicado em producao Pandora 3 apos backup. Sem segredos neste arquivo."""
import pathlib, re, shutil, sys, datetime

TS = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
BACKUP = pathlib.Path(f"/root/backup-astra-{TS}")
FILES = {
    "router": pathlib.Path("/opt/pandora-one/current/gaia_model_router.py"),
    "app": pathlib.Path("/opt/pandora-one/current/app.py"),
    "runner": pathlib.Path("/opt/gaia-developer/openhands_runner.py"),
}

def sub(text, old, new, name, count=1):
    if old not in text:
        raise SystemExit(f"ANCHOR MISSING: {name}")
    return text.replace(old, new, count)

def patch_router(t):
    t = sub(t, '''        "tpm_k": 200,
    },
}''', '''        "tpm_k": 200,
    },
    "gpt-6.3-astra": {
        "api_version": "2025-04-01-preview",
        "api": "responses",
        "price_in_1m": 9.00,
        "price_out_1m": 45.00,
        "price_estimated": True,
        "use_max_completion_tokens": True,
        "region": "australiaeast",
        "sku": "GlobalStandard",
        "tpm_k": 125,
    },
}''', "astra deployment entry")
    t = sub(t, '''    rm = (requested_mode or "").strip().lower()
    if rm in ("gpt-5.4-mini"''', '''    rm = (requested_mode or "").strip().lower()
    if rm in ("astra", "gpt-6.3-astra", "6.3-astra", "astra-6.3", "openhands",
              "video_director", "video_review", "video_script"):
        return "gpt-6.3-astra"
    if rm in ("gpt-5.4-mini"''', "resolve astra modes")
    t = sub(t, '''def estimate_cost_usd_for_model(tokens_in, tokens_out, model=None):
    meta = AZURE_DEPLOYMENTS.get(model or "", None)''', '''def estimate_cost_usd_for_model(tokens_in, tokens_out, model=None):
    if model == "gpt-6.3-astra":
        pin = float(_env("GAIA_ASTRA_PRICE_IN_PER_1M", "9.00"))
        pout = float(_env("GAIA_ASTRA_PRICE_OUT_PER_1M", "45.00"))
        return tokens_in / 1e6 * pin + tokens_out / 1e6 * pout
    meta = AZURE_DEPLOYMENTS.get(model or "", None)''', "astra price estimate")
    t = sub(t, '''    if not endpoint or not key:
        raise RuntimeError("azure_not_configured")
    url = f"{endpoint}/openai/deployments/{dep}/chat/completions?api-version={version}"''', '''    if not endpoint or not key:
        raise RuntimeError("azure_not_configured")
    if dep == "gpt-6.3-astra":
        # GPT-6 family: Responses API (tool calling e texto). Preco oficial ainda
        # nao publicado; ledger usa estimativa configuravel por env.
        url = f"{endpoint}/openai/v1/responses"
        payload = {"model": dep, "input": messages,
                   "max_output_tokens": max(int(max_out), 64)}
        body = json.dumps(payload).encode()
        if transport is not None:
            return transport(url, body)
        req = urllib.request.Request(
            url, data=body, method="POST",
            headers={"Content-Type": "application/json", "api-key": key},
        )
        timeout = float(_env("GAIA_ASTRA_TIMEOUT_S", "120"))
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode())
        text = data.get("output_text") or ""
        if not text:
            parts = []
            for item in data.get("output") or []:
                for part in item.get("content") or []:
                    if part.get("text"):
                        parts.append(part["text"])
            text = "".join(parts)
        usage = data.get("usage") or {}
        return {"choices": [{"message": {"content": text}}],
                "usage": {"prompt_tokens": int(usage.get("input_tokens") or 0),
                          "completion_tokens": int(usage.get("output_tokens") or 0)},
                "model": dep}
    url = f"{endpoint}/openai/deployments/{dep}/chat/completions?api-version={version}"''', "astra responses call")
    t = sub(t, '"astra_6_3_status": "blocked_external (AWS Bedrock INVALID_PAYMENT_INSTRUMENT; Azure East US quota denied; never disguised)"',
            '"astra_6_3_status": "active_azure_global_standard (deployment gpt-6.3-astra, pandora-astra-australiaeast, 125K TPM; price estimated until official table publishes)"',
            "admin astra status")
    return t

NEW_ASTRA_BLOCK = '''# === GAIA ASTRA 6.3 (Azure Global Standard, deployment gpt-6.3-astra) ===
# Ligado em 2026-12-21: deployment real em pandora-astra-australiaeast.
# Cota por usuario/plano e ledger ficam no gaia_model_router (backend).
# Sem trava global de custo: custo global e so monitoramento/alerta no router.
# Fallback honesto: se Azure falhar, quem chama cai para modelo local rotulado.
GAIA_ASTRA_ENABLED = os.environ.get("GAIA_ASTRA_ENABLED", "1") == "1"
GAIA_ASTRA_MODEL = os.environ.get("GAIA_ASTRA_MODEL", "gpt-6.3-astra")
_ASTRA_SLOT = threading.BoundedSemaphore(4)

def _astra_chat(messages, max_predict, identity, plan="free"):
    if not GAIA_ASTRA_ENABLED:
        raise RuntimeError("astra_disabled")
    if not _ASTRA_SLOT.acquire(timeout=10):
        raise RuntimeError("astra_busy")
    try:
        import gaia_model_router as _gmr
        def _no_local(m, o):
            raise RuntimeError("astra_azure_unavailable")
        res = _gmr.route_chat(
            user_id=str(identity or "astra-guest"),
            plan=plan or "free",
            module="astra_chat",
            requested_mode="astra",
            messages=messages,
            local_fallback=_no_local,
            max_tokens=min(int(max_predict or 700), 2048),
        )
        if res.get("provider") != "azure" or res.get("model") != "gpt-6.3-astra":
            raise RuntimeError("astra_fallback:" + str(res.get("fallback_reason")))
        text = (res.get("text") or "").strip()
        if not text:
            raise RuntimeError("astra_empty")
        usage = {"input_tokens": res.get("tokens_in", 0),
                 "output_tokens": res.get("tokens_out", 0),
                 "cost_usd": res.get("cost_usd", 0.0),
                 "model": res.get("model"),
                 "quota_used": res.get("quota_used"),
                 "quota_limit": res.get("quota_limit")}
        return text, usage
    finally:
        _ASTRA_SLOT.release()

'''

def patch_app(t):
    pat = re.compile(r"# === GAIA ASTRA.*?def _astra_chat\(.*?\n(?=FAST_SYSTEM)", re.S)
    if not pat.search(t):
        raise SystemExit("ANCHOR MISSING: astra block")
    t = pat.sub(NEW_ASTRA_BLOCK, t, count=1)
    t = sub(t, '''    _astra_done = False
    if mode in ("chat", "astra"):
        try:
            _astra_answer, _astra_usage = _astra_chat(messages, max_predict, c.get("sub"))''',
'''    _astra_done = False
    if mode == "astra":
        try:
            _astra_plan = "studio" if is_admin else str(c.get("plan") or "free").lower()
            _astra_answer, _astra_usage = _astra_chat(messages, max_predict, c.get("sub"), plan=_astra_plan)''',
            "astra mode only + plan")
    return t

def patch_runner(t):
    t = sub(t, 'router._log(user_id, norm_plan, "openhands", "azure", "gpt-4o", 0, 0, 0.0, "quota_blocked")',
            'router._log(user_id, norm_plan, "openhands", "azure", "gpt-6.3-astra", 0, 0, 0.0, "quota_blocked")',
            "openhands quota log model")
    old_director = '''                sys_m = (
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
                    spoken = cand'''
    new_director = '''                sys_m = (
                    "Você é o diretor de vídeo da GAIA (GPT-6.3 Astra). Responda SOMENTE JSON válido: "
                    '{"spoken": "texto falado pelo apresentador, 25 a 45 palavras, sem marcações nem emojis", '
                    '"storyboard": [{"cena": 1, "visual": "descrição da cena", "legenda": "texto na tela"}], '
                    '"on_screen_text": "frase curta de tela", "captions": ["legenda 1", "legenda 2"]} '
                    + ("Idioma: inglês natural." if voice_lang == "en" else "Idioma: português do Brasil natural e persuasivo.")
                )
                r_sc = router.route_chat(
                    user_id=params.get("user_id") or "video-director",
                    plan=rec.get("plan") or "pro",
                    module="video_director",
                    requested_mode="astra",
                    messages=[{"role": "system", "content": sys_m}, {"role": "user", "content": prompt}],
                    local_fallback=lambda m, o: prompt,
                    max_tokens=700,
                )
                director = {"model": r_sc.get("model"), "provider": r_sc.get("provider"),
                            "tokens_in": r_sc.get("tokens_in", 0), "tokens_out": r_sc.get("tokens_out", 0),
                            "cost_usd": r_sc.get("cost_usd", 0.0), "fallback_reason": r_sc.get("fallback_reason")}
                try:
                    _dj = _extract_json(r_sc.get("text") or "")
                    cand = str(_dj.get("spoken") or "").strip().strip('"')
                    director["storyboard"] = _dj.get("storyboard") or []
                    director["on_screen_text"] = str(_dj.get("on_screen_text") or "")
                    director["captions"] = _dj.get("captions") or []
                except Exception:
                    cand = (r_sc.get("text") or "").strip().strip('"')
                rec["director"] = director
                if len(cand) >= 18:
                    spoken = cand'''
    t = sub(t, old_director, new_director, "video director astra")
    t = sub(t, '''        ws = _workspace_for_run(rec)
        ws.mkdir(parents=True, exist_ok=True)
        (ws / "roteiro.txt").write_text(spoken + "\\n", encoding="utf-8")''',
'''        ws = _workspace_for_run(rec)
        ws.mkdir(parents=True, exist_ok=True)
        (ws / "roteiro.txt").write_text(spoken + "\\n", encoding="utf-8")
        try:
            (ws / "storyboard.json").write_text(json.dumps(rec.get("director") or {}, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception:
            pass''', "storyboard file")
    t = sub(t, '"on_screen_text": params.get("on_screen_text") or "",',
            '"on_screen_text": params.get("on_screen_text") or (rec.get("director") or {}).get("on_screen_text") or "",',
            "director on screen text")
    t = sub(t, '''        rec["total_bytes"] = len(mp4_bytes)
        rec["stage"] = "ready"''',
'''        # Revisao do diretor Astra sobre metadados do render (chamada pequena)
        try:
            _load_azure_env()
            _rev = router.route_chat(
                user_id=params.get("user_id") or "video-director",
                plan=rec.get("plan") or "pro",
                module="video_review",
                requested_mode="astra",
                messages=[{"role": "system", "content": "Você é o diretor de vídeo GAIA revisando um render. Responda em 1 frase curta em português se os metadados estão coerentes com um vídeo vertical de avatar com voz e legenda, ou aponte o defeito."},
                          {"role": "user", "content": json.dumps({"aspect": resp.get("aspect"), "resolution": resp.get("resolution"), "duration_sec": resp.get("duration_sec"), "voice": resp.get("voice"), "avatar": resp.get("avatar"), "captions": resp.get("captions"), "engine": resp.get("engine"), "spoken": spoken[:300]}, ensure_ascii=False)}],
                local_fallback=lambda m, o: "",
                max_tokens=120,
            )
            rec["director_review"] = {"model": _rev.get("model"), "provider": _rev.get("provider"),
                                      "tokens_in": _rev.get("tokens_in", 0), "tokens_out": _rev.get("tokens_out", 0),
                                      "cost_usd": _rev.get("cost_usd", 0.0), "text": (_rev.get("text") or "")[:400]}
        except Exception as _re:
            rec["director_review"] = {"error": type(_re).__name__}
        rec["total_bytes"] = len(mp4_bytes)
        rec["stage"] = "ready"''', "director review")
    t = sub(t, '"cost_usd": rec.get("cost_usd", 0.0),',
            '"cost_usd": rec.get("cost_usd", 0.0),\n        "director": rec.get("director"),\n        "director_review": rec.get("director_review"),',
            "public view director")
    return t

def main():
    BACKUP.mkdir(parents=True, exist_ok=True)
    originals = {}
    for name, path in FILES.items():
        originals[name] = path.read_text(encoding="utf-8")
        shutil.copy2(path, BACKUP / path.name)
    print("backup:", BACKUP)
    patched = {
        "router": patch_router(originals["router"]),
        "app": patch_app(originals["app"]),
        "runner": patch_runner(originals["runner"]),
    }
    for name, text in patched.items():
        compile(text, str(FILES[name]), "exec")
        print(name, "compile ok", len(text))
    for name, text in patched.items():
        FILES[name].write_text(text, encoding="utf-8")
        print(name, "written", FILES[name])
    print("PATCH_OK", TS)

if __name__ == "__main__":
    main()
