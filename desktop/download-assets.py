"""Fetch pinned desktop distributions using normal proxy and TLS verification."""

import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import ssl
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
DESTINATION = ROOT / ".local" / "desktop-downloads"
CONTEXT = ssl.create_default_context()
if os.environ.get("CODEX_PROXY_CERT"):
    CONTEXT.load_verify_locations(os.environ["CODEX_PROXY_CERT"])


def download(asset):
    target = DESTINATION / asset["file"]
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == asset["sha256"]:
        return asset["file"]
    temporary = target.with_suffix(target.suffix + ".partial")
    try:
        with urllib.request.urlopen(asset["url"], context=CONTEXT, timeout=90) as response, temporary.open("wb") as output:
            while chunk := response.read(1024 * 1024):
                output.write(chunk)
        if hashlib.sha256(temporary.read_bytes()).hexdigest() != asset["sha256"]:
            raise RuntimeError("DESKTOP_ASSET_CHECKSUM_MISMATCH")
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
    return asset["file"]


if __name__ == "__main__":
    DESTINATION.mkdir(parents=True, exist_ok=True)
    assets = json.loads((ROOT / "desktop" / "assets.json").read_text())["assets"]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for name in pool.map(download, assets):
            print("Verified " + name, flush=True)
