"""Verify and reuse pinned runtimes; never truncate libraries of a running app."""
from pathlib import Path
import hashlib
import inspect
import io
import json
import os
import shutil
import tarfile
import tempfile
import zipfile
import subprocess
import re

ROOT = Path(__file__).resolve().parent.parent
DOWNLOADS = ROOT / ".local" / "desktop-downloads"
MARKER = ".gaia-extracted.json"

def windows_user_sid():
    executable = Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32" / "whoami.exe"
    identity = subprocess.check_output([str(executable), "/user", "/fo", "csv", "/nh"], text=True)
    match = re.search(r"S-1-[0-9-]+", identity)
    if not match:
        raise RuntimeError("DESKTOP_WINDOWS_IDENTITY_INVALID")
    return match.group(0)

def windows_read_execute(directory, sid):
    # PostgreSQL deliberately drops administrator group rights. Python's secure
    # temporary directory can grant only that group when running elevated;
    # explicitly allow the current user's SID, without granting other users.
    executable = Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32" / "icacls.exe"
    result = subprocess.run([str(executable), str(directory), "/grant", "*" + sid + ":(OI)(CI)RX", "/T", "/C"],
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60)
    if result.returncode:
        raise RuntimeError("DESKTOP_WINDOWS_RUNTIME_PERMISSIONS_FAILED")


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def files(directory):
    result = {}
    for path in directory.rglob("*"):
        if path.name == MARKER:
            continue
        name = path.relative_to(directory).as_posix()
        if path.is_symlink():
            if not path.resolve().is_relative_to(directory.resolve()):
                raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_PATH")
            result[name] = {"link": os.readlink(path)}
        elif path.is_file():
            result[name] = {"sha256": digest(path)}
    return result


def safe_zip(source, destination):
    with zipfile.ZipFile(source) as archive:
        for member in archive.infolist():
            target = (destination / member.filename).resolve()
            if not target.is_relative_to(destination.resolve()):
                raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_PATH")
        archive.extractall(destination)


def safe_tar_extract(archive, destination, members=None):
    """Extract only safe regular data, including on older Python without PEP 706.

    Reject path escapes, special devices, unsafe link targets and elevated
    permission bits. Retain Python's data filter wherever supported.
    """
    base = destination.resolve()
    supports_filter = "filter" in inspect.signature(archive.extract).parameters
    for member in (archive.getmembers() if members is None else members):
        if not member.name:
            continue
        path = Path(member.name)
        if path.is_absolute() or ".." in path.parts or "\\\\" in member.name:
            raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_PATH")
        target = (base / path).resolve()
        if not target.is_relative_to(base):
            raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_PATH")
        if not (member.isdir() or member.isfile() or member.issym() or member.islnk()):
            raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_MEMBER")
        if member.issym():
            link = (target.parent / member.linkname).resolve()
            if not link.is_relative_to(base):
                raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_LINK")
        elif member.islnk():
            link = (base / member.linkname).resolve()
            if not link.is_relative_to(base):
                raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_LINK")
        if supports_filter:
            archive.extract(member, destination, filter="data")
        else:
            # On Python 3.11 and earlier, avoid tarfile's unsafe defaults.
            # Do not preserve setuid/setgid or group/world writable bits.
            member.mode &= 0o755
            archive.extract(member, destination)

def prepare(destination, inputs, extract):
    # This function only owns extracted distributions, never a user's database.
    identity = {p.name: digest(p) for p in inputs}
    sid = windows_user_sid() if os.name == "nt" else None
    if sid:
        identity["windows_current_user_rx_v1"] = sid
    marker = destination / MARKER
    if marker.is_file():
        cached = json.loads(marker.read_text())
        if cached.get("inputs") == identity and cached.get("files") == files(destination):
            print("Reused verified " + destination.name, flush=True)
            return
        raise RuntimeError("DESKTOP_RUNTIME_CHANGED_RESTART_REQUIRED")
    stage = Path(tempfile.mkdtemp(prefix=".extract-", dir=DOWNLOADS))
    try:
        extract(stage)
        if sid:
            windows_read_execute(stage, sid)
        expected = files(stage)
        if destination.exists():
            # Legacy extraction: adopt only byte-identical files, without writing
            # over a single executable/shared library. Unknown extras are unsafe.
            if files(destination) != expected:
                raise RuntimeError("DESKTOP_RUNTIME_CHANGED_RESTART_REQUIRED")
            if sid:
                windows_read_execute(destination, sid)
        else:
            stage.rename(destination)
        marker.write_text(json.dumps({"inputs": identity, "files": expected}, sort_keys=True))
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def extract_all():
    versions = json.loads((ROOT / "desktop" / "assets.json").read_text())
    # Verification also applies when invoked directly, not only via prepare.mjs.
    for asset in versions["assets"]:
        if digest(DOWNLOADS / asset["file"]) != asset["sha256"]:
            raise RuntimeError("DESKTOP_ASSET_CHECKSUM_MISMATCH")
    for platform in ["windows", "linux"]:
        inputs = [DOWNLOADS / ("pg-" + platform + ".jar")]
        if platform == "windows":
            inputs += [DOWNLOADS / (name + ".nupkg") for name in ["vcruntime140", "vcruntime140_1", "msvcp140"]]
        def extract_postgres(stage):
            with zipfile.ZipFile(inputs[0]) as jar:
                inner = next(name for name in jar.namelist() if name.endswith(".txz"))
                with tarfile.open(fileobj=io.BytesIO(jar.read(inner)), mode="r:xz") as archive:
                    safe_tar_extract(archive, stage)
            if platform == "windows":
                notices = stage / "licenses"
                notices.mkdir(exist_ok=True)
                for source in inputs[1:]:
                    with zipfile.ZipFile(source) as package:
                        for notice in ["LICENSE.txt", "ThirdPartyNotices.txt", "README.md"]:
                            (notices / (source.stem + "-" + notice)).write_bytes(package.read(notice))
                        for member in package.namelist():
                            if member.lower().endswith(".dll"):
                                (stage / "bin" / Path(member).name).write_bytes(package.read(member))
        prepare(DOWNLOADS / ("postgres-" + platform), inputs, extract_postgres)
    for platform, target in [("windows", "x86_64-pc-windows-msvc"), ("linux", "x86_64-unknown-linux-gnu")]:
        source = DOWNLOADS / ("postgresql-15.19.0-" + target + ".tar.gz")
        tool_inputs = [source]
        if platform == "windows":
            tool_inputs += [DOWNLOADS / (name + ".nupkg") for name in ["vcruntime140", "vcruntime140_1", "msvcp140"]]
        def extract_tools(stage):
            with tarfile.open(source) as archive:
                for member in archive.getmembers():
                    member.name = "/".join(member.name.split("/")[1:])
                    if member.name:
                        safe_tar_extract(archive, stage, [member])
            if platform == "windows":
                notices = stage / "licenses"
                notices.mkdir(exist_ok=True)
                for runtime in tool_inputs[1:]:
                    with zipfile.ZipFile(runtime) as package:
                        for notice in ["LICENSE.txt", "ThirdPartyNotices.txt", "README.md"]:
                            (notices / (runtime.stem + "-" + notice)).write_bytes(package.read(notice))
                        for member in package.namelist():
                            if member.lower().endswith(".dll"):
                                (stage / "bin" / Path(member).name).write_bytes(package.read(member))
        prepare(DOWNLOADS / ("postgres-tools-" + platform), tool_inputs, extract_tools)
    for platform in ["win32", "linux"]:
        source = DOWNLOADS / ("electron-v" + versions["electron"] + "-" + platform + "-x64.zip")
        prepare(DOWNLOADS / ("electron-" + platform), [source], lambda stage: safe_zip(source, stage))


if __name__ == "__main__":
    # Avoid two extraction processes installing the same destination concurrently.
    lock = DOWNLOADS / ".extract-lock"
    lock.mkdir()
    try:
        extract_all()
    finally:
        lock.rmdir()
