#!/usr/bin/env python3
"""Mobile APK real + macOS .app Mach-O real (ordem David 05:20)."""
import pathlib, shutil, time
APP = pathlib.Path('/opt/pandora-one/current/app.py')
s = APP.read_text(encoding='utf-8')
bak = pathlib.Path(f"/root/backup-realplat-{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}")
bak.mkdir(parents=True, exist_ok=True); shutil.copy2(APP, bak / 'app.py')

s = s.replace(
    '_full = (_prompt + "\\n\\nEntregue um app mobile instalavel como PWA completo: index.html, "\n                                     "manifest.webmanifest, sw.js, icone e README com instrucoes de instalacao no Android/iOS "\n                                     "e de empacotamento APK. Sem senha, sem login padrao. Interface em portugues, pronta para uso.")',
    '_full = (_prompt + "\\n\\nEntregue SOMENTE um index.html unico, completo e autonomo (CSS/JS inline, sem CDN), "\n                                     "interface mobile em portugues pronta para uso, sem senha e sem login padrao. "\n                                     "Ele sera embutido num APK Android real instalavel. Inclua test_app.py simples.")')
s = s.replace(
    '_msg = ("App mobile (PWA instalavel) sendo gerado; ZIP em Meus Projetos. "\n                                    "APK assinado de loja exige conta/assinatura do desenvolvedor — nao fingimos binario de loja."',
    '_msg = ("APK Android real sendo gerado e assinado para instalacao direta; baixe em Meus Projetos. "\n                                    "Publicacao na Play Store exige conta de desenvolvedor — nao fingimos loja."')
s = s.replace(
    '"Mobile app (installable PWA) generating; ZIP in My Projects. "',
    '"Real Android APK generating and signing for direct install; download in My Projects. "')
s = s.replace(
    '_full = (_prompt + "\\n\\nEntregue um app macOS: estrutura Nome.app/Contents/MacOS com script executavel, "\n                                     "Info.plist, codigo-fonte e README de instalacao. Sem senha. Pronto para abrir no Mac apos permitir "\n                                     "app de desenvolvedor nao identificado.")',
    '_full = (_prompt + "\\n\\nEntregue SOMENTE um index.html unico, completo e autonomo (CSS/JS inline, sem CDN), "\n                                     "interface em portugues pronta para uso, sem senha e sem login padrao. "\n                                     "Ele sera embutido num .app macOS real com binario executavel universal. Inclua test_app.py simples.")')
s = s.replace(
    '_msg = ("App macOS (.app) sendo gerado; ZIP em Meus Projetos. "',
    '_msg = ("App macOS real (.app com executavel universal) sendo gerado; baixe em Meus Projetos. "')
s = s.replace(
    '"macOS app (.app) generating; ZIP in My Projects. "',
    '"Real macOS app (.app with universal executable) generating; download in My Projects. "')

watcher = '''
                        if _kind == "executable" and _plat in ("mobile", "macos"):
                            import threading as _th
                            def _build_real(_run_id=_rec.get("run_id"), _plat=_plat, _slug=_slug):
                                import time as _t, pathlib as _pl, zipfile as _zf, hashlib as _hl
                                try:
                                    for _i in range(180):
                                        _r = _ohr._load_run_raw(_run_id) or {}
                                        if _r.get("status") in ("passed", "failed"):
                                            break
                                        _t.sleep(10)
                                    if (_r.get("status") != "passed"):
                                        return
                                    _cands = []
                                    for _k in ("workspace", "workdir", "project_dir", "output_dir", "dir"):
                                        if _r.get(_k):
                                            _cands.append(_pl.Path(str(_r[_k])))
                                    _cands += list(_pl.Path("/var/lib/gaia-openhands").glob(f"**/{_run_id}"))
                                    _html = None
                                    for _c in _cands:
                                        for _f in _c.rglob("index.html"):
                                            _html = _f; break
                                        if _html:
                                            break
                                    if not _html:
                                        logging.error("realplat index.html nao achado %s %s", _run_id, _cands)
                                        return
                                    import platform_builders as _pb
                                    _name = "Gaia " + _slug.replace("-", " ").title()
                                    _out = _html.parent
                                    if _plat == "mobile":
                                        _art = _pb.build_apk(_html.read_text(encoding="utf-8"), _name, _out)
                                        _kind_art = "apk"
                                    else:
                                        _app = _pb.build_macos_app(_html.read_text(encoding="utf-8"), _name, _out)
                                        _art = _out / (_app.name + ".zip")
                                        with _zf.ZipFile(_art, "w", _zf.ZIP_DEFLATED) as _z:
                                            for _f in _app.rglob("*"):
                                                if _f.is_file():
                                                    _z.write(_f, str(_f.relative_to(_out)))
                                        _kind_art = "macos_app_zip"
                                    _r = _ohr._load_run_raw(_run_id) or _r
                                    _r["artifact_info"] = {"kind": _kind_art, "platform": _plat,
                                        "file": _art.name, "path": str(_art),
                                        "size": _art.stat().st_size,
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
anchor = '                except Exception as _e:\n                    if "quota" in str(_e).lower():'
assert anchor in s
if 'platform_builders as _pb' not in s:
    s = s.replace(anchor, watcher + anchor, 1)
APP.write_text(s, encoding='utf-8')
print('real platforms patched', 'APK Android real' in s, 'platform_builders' in s, 'backup', bak)
