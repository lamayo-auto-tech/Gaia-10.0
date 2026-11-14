"""Fail before packaging if a pinned Windows PostgreSQL runtime cannot load."""
from pathlib import Path
import ctypes
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import re

def initialize_cluster():
    with tempfile.TemporaryDirectory(prefix="gaia-runtime-test-") as directory:
        base = root / "postgres-windows" / "bin"
        result = subprocess.run([str(base / "initdb.exe"), "-D", str(Path(directory) / "isolated cluster"),
                                 "-U", "gaia_runtime_probe", "--encoding=UTF8", "--locale=C", "--auth=trust"],
                                cwd=base, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
        status = result.returncode & 0xffffffff
        print(json.dumps({"operation": "isolated_cluster_without_network_server", "status": hex(status)}), flush=True)
        return status

if sys.platform != "win32":
    raise RuntimeError("WINDOWS_RUNTIME_CHECK_REQUIRES_WINDOWS")

root = Path(__file__).resolve().parent.parent / ".local" / "desktop-downloads"
failed = False
for directory, names in [("postgres-windows", ["initdb", "pg_ctl", "postgres"]),
                         ("postgres-tools-windows", ["pg_dump", "pg_restore"])]:
    base = root / directory / "bin"
    for name in names:
        result = subprocess.run([str(base / (name + ".exe")), "--version"],
                                cwd=base, env={k:v for k,v in os.environ.items() if not k.upper().startswith("PG")},
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=15)
        status = result.returncode & 0xffffffff
        print(json.dumps({"runtime": directory, "binary": name, "status": hex(status)}), flush=True)
        failed |= status != 0
    if failed:
        # Names and hashes of public, pinned binaries only; never environment values.
        for name in ["libintl-9.dll", "libiconv-2.dll", "libwinpthread-1.dll", "libpq.dll", "libssl-3-x64.dll", "libcrypto-3-x64.dll", "vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll"]:
            path = base / name
            record = {"runtime": directory, "library": name, "exists": path.is_file()}
            if path.is_file():
                record["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
                try:
                    ctypes.WinDLL(str(path), winmode=0x1100)
                    record["loaded"] = True
                except OSError as error:
                    record["loaded"] = False
                    record["winerror"] = error.winerror
            print(json.dumps(record), flush=True)
if failed:
    raise RuntimeError("WINDOWS_POSTGRES_RUNTIME_NOT_LOADABLE")
status = initialize_cluster()
if status == 0xc0000135:
    # Diagnostic experiment: explicit read/execute for this user only. PostgreSQL
    # drops administrator group rights; never bypass that restricted token.
    sid = subprocess.check_output(["whoami", "/user", "/fo", "csv", "/nh"], text=True)
    match = re.search(r"S-1-[0-9-]+", sid)
    if not match:
        raise RuntimeError("WINDOWS_RUNTIME_USER_IDENTITY_INVALID")
    for runtime in ["postgres-windows", "postgres-tools-windows"]:
        result = subprocess.run(["icacls", str(root / runtime), "/grant", "*" + match.group(0) + ":(OI)(CI)RX", "/T", "/C"],
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
        print(json.dumps({"runtime": runtime, "current_user_read_execute_grant": result.returncode}), flush=True)
    status = initialize_cluster()
if status:
    raise RuntimeError("WINDOWS_POSTGRES_RESTRICTED_INITIALIZATION_FAILED")
