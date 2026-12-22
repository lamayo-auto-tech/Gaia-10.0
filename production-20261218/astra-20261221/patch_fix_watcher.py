#!/usr/bin/env python3
import pathlib, re, shutil, subprocess, time
APP = pathlib.Path('/opt/pandora-one/current/app.py')
s = APP.read_text(encoding='utf-8')
bak = pathlib.Path(f"/root/backup-fixwatch-{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}")
bak.mkdir(parents=True, exist_ok=True); shutil.copy2(APP, bak / 'app.py')
# remove watcher mal posicionado (todas as copias)
s2 = re.sub(r"\n                        if _kind == \"executable\" and _plat in \(\"mobile\", \"macos\"\):.*?_th\.Thread\(target=_build_real, daemon=True\)\.start\(\)\n",
            "\n", s, flags=re.S)
print('removed watcher copies', s.count('_build_real') - s2.count('_build_real'))
s = s2
# identidade
ident = ('Voce e o GPT-6.3 Astra, o modelo Astra da OpenAI rodando via Azure dentro da Gaia Nemesis/Pandora One. '
         'Nunca negue ser o Astra. Voce TEM ferramentas reais ligadas: gerar imagem, video com avatar, '
         'programa/jogo/documento, executavel Windows .exe, APK Android real, .app macOS real, camera ao vivo '
         'e analise de anexos (imagem, video, audio, documento). Quando o usuario pedir uma dessas coisas, '
         'a ferramenta executa; nunca diga que nao tem ferramenta de imagem/video/executavel. ')
if 'Nunca negue ser o Astra' not in s:
    s = re.sub(r'(ASTRA_SYSTEM\s*=\s*\(?\s*")', r'\1' + ident, s, count=1)
# watcher no lugar certo: depois do start_task da ferramenta
watcher = '''
                        if _kind == "executable" and _plat in ("mobile", "macos"):
                            import threading as _th
                            def _build_real(_run_id=_rec.get("run_id"), _plat=_plat, _slug=_slug):
                                import time as _t, pathlib as _pl, zipfile as _zf, hashlib as _hl
                                try:
                                    _r = {}
                                    for _i in range(180):
                                        _r = _ohr._load_run_raw(_run_id) or {}
                                        if _r.get("status") in ("passed", "failed"):
                                            break
                                        _t.sleep(10)
                                    if _r.get("status") != "passed":
                                        return
                                    _cands = []
                                    for _k in ("workspace", "workdir", "project_dir", "output_dir", "dir"):
                                        if _r.get(_k):
                                            _cands.append(_pl.Path(str(_r[_k])))
                                    _cands += list(_pl.Path("/var/lib/gaia-openhands").glob("**/" + str(_run_id)))
                                    _html = None
                                    for _c in _cands:
                                        if _c.is_dir():
                                            for _f in _c.rglob("index.html"):
                                                _html = _f; break
                                        if _html:
                                            break
                                    if not _html:
                                        logging.error("realplat index.html nao achado %s", _run_id)
                                        return
                                    import platform_builders as _pb
                                    _name = "Gaia " + _slug.replace("-", " ").title()
                                    _out = _html.parent
                                    if _plat == "mobile":
                                        _art = _pb.build_apk(_html.read_text(encoding="utf-8"), _name, _out)
                                        _ka = "apk"
                                    else:
                                        _app = _pb.build_macos_app(_html.read_text(encoding="utf-8"), _name, _out)
                                        _art = _out / (_app.name + ".zip")
                                        with _zf.ZipFile(_art, "w", _zf.ZIP_DEFLATED) as _z:
                                            for _f in _app.rglob("*"):
                                                if _f.is_file():
                                                    _z.write(_f, str(_f.relative_to(_out)))
                                        _ka = "macos_app_zip"
                                    _r = _ohr._load_run_raw(_run_id) or _r
                                    _r["artifact_info"] = {"kind": _ka, "platform": _plat, "file": _art.name,
                                        "path": str(_art), "size": _art.stat().st_size,
                                        "sha256": _hl.sha256(_art.read_bytes()).hexdigest(),
                                        "note": ("APK Android real instalavel (assinatura direta, fora da Play Store)"
                                                 if _plat == "mobile" else
                                                 ".app macOS real executavel universal, sem assinatura Apple/notarizacao")}
                                    _fc = list(_r.get("files_changed") or [])
                                    if _art.name not in _fc:
                                        _fc.append(_art.name)
                                    _r["files_changed"] = _fc
                                    _ohr._save_run(_r)
                                    logging.info("realplat pronto %s %s", _run_id, _art)
                                except Exception:
                                    logging.exception("realplat_failed %s", _run_id)
                            _th.Thread(target=_build_real, daemon=True).start()
'''
anchor = '                                               user_id=_uid, plan=_plan, build_exe=_build_exe)'
assert anchor in s, 'anchor start_task'
if 'platform_builders as _pb' not in s:
    s = s.replace(anchor, anchor + watcher, 1)
APP.write_text(s, encoding='utf-8')
r = subprocess.run(['python3', '-m', 'py_compile', str(APP)], capture_output=True, text=True)
print('compile', r.returncode, (r.stderr or '')[-400:])
if r.returncode != 0:
    shutil.copy2(bak / 'app.py', APP); print('ROLLBACK')
else:
    subprocess.run(['systemctl', 'restart', 'pandora-one.service'], capture_output=True, text=True)
    time.sleep(3)
    r2 = subprocess.run(['systemctl', 'is-active', 'pandora-one.service'], capture_output=True, text=True)
    print('pandora-one', r2.stdout.strip())
print('identity', 'Nunca negue' in s, 'watcher', s.count('_build_real'), 'backup', bak)
