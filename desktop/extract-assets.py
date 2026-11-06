"""Extract only the pinned archives. User databases are never build inputs."""

from pathlib import Path
import io
import json
import shutil
import tarfile
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DOWNLOADS = ROOT / ".local" / "desktop-downloads"


def safe_zip(source, destination):
    with zipfile.ZipFile(source) as archive:
        for member in archive.infolist():
            target = (destination / member.filename).resolve()
            if not target.is_relative_to(destination.resolve()):
                raise RuntimeError("DESKTOP_UNSAFE_ARCHIVE_PATH")
        archive.extractall(destination)


if __name__ == "__main__":
    versions = json.loads((ROOT / "desktop" / "assets.json").read_text())
    for platform in ["windows", "linux"]:
        destination = DOWNLOADS / ("postgres-" + platform)
        destination.mkdir(exist_ok=True)
        with zipfile.ZipFile(DOWNLOADS / ("pg-" + platform + ".jar")) as jar:
            inner = next(name for name in jar.namelist() if name.endswith(".txz"))
            with tarfile.open(fileobj=io.BytesIO(jar.read(inner)), mode="r:xz") as archive:
                archive.extractall(destination, filter="data")
    for platform, target in [("windows", "x86_64-pc-windows-msvc"), ("linux", "x86_64-unknown-linux-gnu")]:
        tools_destination = DOWNLOADS / ("postgres-tools-" + platform)
        if tools_destination.exists():
            shutil.rmtree(tools_destination)
        tools_destination.mkdir()
        with tarfile.open(DOWNLOADS / ("postgresql-15.19.0-" + target + ".tar.gz")) as archive:
            for member in archive.getmembers():
                member.name = "/".join(member.name.split("/")[1:])
                if member.name:
                    archive.extract(member, tools_destination, filter="data")
    notices = DOWNLOADS / "postgres-windows" / "licenses"
    notices.mkdir(exist_ok=True)
    for name in ["vcruntime140", "vcruntime140_1", "msvcp140"]:
        with zipfile.ZipFile(DOWNLOADS / (name + ".nupkg")) as package:
            for notice in ["LICENSE.txt", "ThirdPartyNotices.txt", "README.md"]:
                (notices / (name + "-" + notice)).write_bytes(package.read(notice))
            for member in package.namelist():
                if member.lower().endswith(".dll"):
                    (DOWNLOADS / "postgres-windows" / "bin" / Path(member).name).write_bytes(package.read(member))
    for platform in ["win32", "linux"]:
        safe_zip(DOWNLOADS / ("electron-v" + versions["electron"] + "-" + platform + "-x64.zip"), DOWNLOADS / ("electron-" + platform))
