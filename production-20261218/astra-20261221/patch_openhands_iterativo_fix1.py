import pathlib
p = pathlib.Path("/opt/pandora-one/current/gaia_model_router.py")
s = p.read_text(encoding="utf-8")
old = '''    _task = ("SUM(CASE WHEN status NOT LIKE 'quota_blocked%' "'''
new = '''    _task = ("COALESCE(SUM(CASE WHEN status NOT LIKE 'quota_blocked%' "'''
assert old in s
s = s.replace(old, new, 1)
old2 = '''             "- SUM(CASE WHEN status='task_refund' THEN 1 ELSE 0 END)")'''
new2 = '''             "- COALESCE(SUM(CASE WHEN status='task_refund' THEN 1 ELSE 0 END),0),0)")'''
assert old2 in s
s = s.replace(old2, new2, 1)
p.write_text(s, encoding="utf-8")
print("FIX1_OK")
