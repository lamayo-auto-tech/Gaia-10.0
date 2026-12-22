#!/usr/bin/env python3
"""Um unico sistema Google: slot GIS oficial renderizado pelo gaia-onda2.
Remove botao estatico do HTML e sistema gx-google-btn do gaia-nexus."""
import pathlib, shutil, time, re
stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
BASES = ["/opt/gaia-nemisis-client/current-release",
         "/opt/gaia-nemisis-client/releases/gaia-client-pandora-design-20261210T032440Z"]
for base in BASES:
    b = pathlib.Path(base)
    for name in ["cliente.html", "cadastro.html", "gaia-nexus.js"]:
        p = b / name
        if p.exists():
            shutil.copy2(p, f"/root/backup-google-raiz-{stamp}-{b.name}-{name}")
    for name in ["cliente.html", "cadastro.html"]:
        p = b / name
        if not p.exists(): continue
        s = p.read_text(encoding="utf-8", errors="ignore")
        # remove botao estatico duplicado, mantem slot GIS
        s2 = re.sub(r'<button[^>]*class="gaia-google-btn"[^>]*>.*?</button>', '', s, flags=re.S)
        if name == "cadastro.html" and "gaia-onda2.js" not in s2:
            s2 = s2.replace("</body>", '<script src="/gaia-onda2.js?v=20261222raiz1" defer></script></body>', 1)
        if s2 != s:
            p.write_text(s2, encoding="utf-8"); print("html", base, name)
    p = b / "gaia-nexus.js"
    if p.exists():
        s = p.read_text(encoding="utf-8", errors="ignore")
        # desativa sistema gx: container nunca cria botao
        s2 = s.replace("function container(){", "function container(){return null; // sistema unico: slot GIS do formulario\n", 1)
        if s2 != s:
            p.write_text(s2, encoding="utf-8"); print("nexus gx off", base)
print("google raiz ok")
