#!/usr/bin/env python3
"""Remove botao Google duplicado: nexus nao cria gx-google-btn em pagina que ja
tem botao/slot Google do formulario; onda2 esconde fallback de forma robusta."""
import pathlib, shutil, time
BASE = pathlib.Path("/opt/gaia-nemisis-client/current-release")
stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
for name in ["gaia-nexus.js", "gaia-onda2.js", "cliente.html", "cadastro.html"]:
    p = BASE / name
    if p.exists():
        shutil.copy2(p, f"/root/backup-google-dup-{stamp}-{name}")
nexus = BASE / "gaia-nexus.js"
s = nexus.read_text(encoding="utf-8", errors="ignore")
old = "function container(){\r\n var old=document.getElementById('gx-google-btn');if(old)return old;"
if old not in s:
    old = "function container(){\n var old=document.getElementById('gx-google-btn');if(old)return old;"
assert old in s, "container anchor"
s = s.replace(old, old + "\r\n if(document.querySelector('.gaia-google-gis-slot,.gaia-google-btn'))return null; // pagina ja tem botao Google unico do formulario", 1)
nexus.write_text(s, encoding="utf-8")
onda = BASE / "gaia-onda2.js"
s = onda.read_text(encoding="utf-8", errors="ignore")
old2 = """        var sib = slot.nextElementSibling;
        if (sib && sib.classList && sib.classList.contains('gaia-google-btn')) {
          setTimeout(function () {
            if (slot.querySelector('iframe')) sib.style.display = 'none';
          }, 900);
        }"""
assert old2 in s, "onda anchor"
s = s.replace(old2, """        var sib = slot.nextElementSibling;
        if (sib && sib.classList && sib.classList.contains('gaia-google-btn')) {
          var hideTries = 0;
          var hideIv = setInterval(function () {
            if (slot.querySelector('iframe')) { sib.style.display = 'none'; clearInterval(hideIv); }
            else if (++hideTries > 20) clearInterval(hideIv);
          }, 400);
        }""", 1)
onda.write_text(s, encoding="utf-8")
for name in ["cliente.html", "cadastro.html"]:
    p = BASE / name
    if not p.exists(): continue
    s = p.read_text(encoding="utf-8", errors="ignore")
    s = s.replace("gaia-nexus.js?v=20261220v9", "gaia-nexus.js?v=20261222dup1")
    s = s.replace("gaia-nexus.js?v=20261217v11", "gaia-nexus.js?v=20261222dup1")
    s = s.replace("gaia-onda2.js?v=20261220v3", "gaia-onda2.js?v=20261222dup1")
    p.write_text(s, encoding="utf-8")
print("google dup patch ok", stamp)
