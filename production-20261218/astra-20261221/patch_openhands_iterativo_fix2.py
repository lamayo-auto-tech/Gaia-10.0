import pathlib
p = pathlib.Path("/opt/gaia-developer/openhands_runner.py")
s = p.read_text(encoding="utf-8")
old = '''    res = _oh_call(rec, user_id, norm_plan, "planning", [
        {"role": "system", "content": plan_sys},
        {"role": "user", "content": prompt},
    ], max_tokens=2500)
    try:
        spec = _extract_json(res["text"])
    except Exception as exc:
        raise RuntimeError("generation_failed: plano de arquivos invalido (" + str(exc)[:120] + ")")'''
new = '''    spec = None
    for _try in range(2):
        res = _oh_call(rec, user_id, norm_plan, "planning", [
            {"role": "system", "content": plan_sys + " Seja ULTRA-COMPACTO: purpose e exports com no maximo 12 palavras cada."},
            {"role": "user", "content": prompt},
        ], max_tokens=4000)
        try:
            spec = _extract_json(res["text"])
            break
        except Exception:
            spec = None
    if spec is None:
        raise RuntimeError("generation_failed: plano de arquivos invalido apos 2 tentativas.")'''
assert old in s
p.write_text(s.replace(old, new, 1), encoding="utf-8")
print("FIX2_OK")
