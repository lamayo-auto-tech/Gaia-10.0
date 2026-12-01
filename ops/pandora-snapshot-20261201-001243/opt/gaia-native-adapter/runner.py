import sys
import os
import json
import runpy
from pathlib import Path

root=Path(
    "/usr/local/lib/gaia-nemisis-creative/v2"
)

modules={
    "PDF":("documents.py","run"),
    "SHEET":("spreadsheets.py","make"),
    "EBOOK":("ebooks.py","run"),
    "DESIGN":("design.py","run")
}

service=sys.argv[1]

assert service in modules

filename,entrypoint=modules[service]

module=root/filename

assert module.is_file()

spec=json.loads(
    Path(
        os.environ["CREDENTIALS_DIRECTORY"]
    ).joinpath("spec.json").read_text()
)

assert isinstance(spec,dict)

sys.path.insert(0,str(root))

namespace=runpy.run_path(
    str(module),
    run_name="gaia_native_module"
)

function=namespace[entrypoint]

globals_=function.__globals__

palettes=globals_.get("PALETTES")

if isinstance(palettes,dict) and palettes:

    if spec.get("palette")=="auto":

        spec["palette"]=(
            "navy" if "navy" in palettes
            else next(iter(palettes))
        )

output=Path.cwd()/"output"

output.mkdir(mode=0o700,exist_ok=True)

if "ROOT" not in globals_:
    raise RuntimeError(
        "DIRETORIO ORIGINAL NAO IDENTIFICADO"
    )

original=globals_["ROOT"]

globals_["ROOT"]=(
    str(output)
    if isinstance(original,str)
    else output
)

globals_["validate"](spec)

Path("spec-resolved.json").write_text(
    json.dumps(
        spec,
        ensure_ascii=False,
        indent=2
    )
)

print("MOTOR:",filename,flush=True)
print("ESPECIFICACAO VALIDADA",flush=True)

function(spec)

print("MOTOR NATIVO FINALIZADO",flush=True)
