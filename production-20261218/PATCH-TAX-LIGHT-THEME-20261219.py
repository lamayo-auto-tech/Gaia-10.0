#!/usr/bin/env python3
"""Guarded Tax light/dark cascade fix for the production styles.css."""
from __future__ import annotations

import fcntl
import hashlib
import json
import os
import shutil
import time
from pathlib import Path

TARGET = Path("/opt/gaia-tax/app/tax/http/styles.css")
LOCK = Path("/var/lock/gaia-tax-theme-cascade.lock")
BACKUP_DIR = Path("/opt/gaia-tax/backups/tax-light-theme-20261219")
EXPECTED_SHA256 = "26c1456af851a81943033e7fdc49235b8d68d51015f7f80602688dd329f0bbd8"
MARKER = "gaia-tax-theme-cascade-fix-2026-12-19"

APPEND = r"""

/* gaia-tax-theme-cascade-fix-2026-12-19
   Overrides the legacy inline dark-only body rule injected by the edge shell.
   Keep the light theme selectors more specific and important than that overlay. */
html[data-gaia-theme="light"] body.tx-fintech-ui,
html[data-theme="light"] body.tx-fintech-ui {
  background-color: #f4f7fb !important;
  color: #0f172a !important;
}

html[data-gaia-theme="light"] body.tx-fintech-ui a,
html[data-theme="light"] body.tx-fintech-ui a {
  color: #0f766e !important;
}

html[data-gaia-theme="light"] body.tx-fintech-ui .tx-header,
html[data-gaia-theme="light"] body.tx-fintech-ui .tx-card,
html[data-theme="light"] body.tx-fintech-ui .tx-header,
html[data-theme="light"] body.tx-fintech-ui .tx-card {
  background-color: #ffffff !important;
  background-image: none !important;
  border-color: #cbd5e1 !important;
  color: #0f172a !important;
}

@media (prefers-reduced-motion: no-preference) {
  html[data-gaia-theme] body.tx-fintech-ui,
  html[data-gaia-theme] body.tx-fintech-ui .tx-header,
  html[data-gaia-theme] body.tx-fintech-ui .tx-card,
  html[data-gaia-theme] body.tx-fintech-ui .tx-chat-thread,
  html[data-gaia-theme] body.tx-fintech-ui .tx-chat-msg,
  html[data-gaia-theme] body.tx-fintech-ui .tx-theme-toggle {
    transition: background-color 220ms ease, color 220ms ease,
                border-color 220ms ease, box-shadow 220ms ease !important;
  }
}
"""

def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def main() -> int:
    LOCK.parent.mkdir(parents=True, exist_ok=True)
    with LOCK.open("a+") as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        original = TARGET.read_bytes()
        before = digest(original)
        text = original.decode("utf-8")

        if MARKER in text:
            print(json.dumps({"status": "already_patched", "sha256": before}))
            return 0
        if before != EXPECTED_SHA256:
            raise RuntimeError(f"BASELINE_MISMATCH expected={EXPECTED_SHA256} actual={before}")
        if text.count("{") != text.count("}"):
            raise RuntimeError("BASELINE_CSS_BRACE_MISMATCH")

        BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
        backup = BACKUP_DIR / f"styles.css.prepatch.{stamp}.{before[:12]}.bak"
        shutil.copy2(TARGET, backup)
        if digest(backup.read_bytes()) != before:
            raise RuntimeError("BACKUP_HASH_MISMATCH")

        patched = (text.rstrip() + APPEND + "\n").encode("utf-8")
        if patched.count(b"{") != patched.count(b"}"):
            raise RuntimeError("PATCHED_CSS_BRACE_MISMATCH")

        temp = TARGET.with_name(TARGET.name + ".themefix.tmp")
        if temp.exists():
            raise RuntimeError("TEMP_FILE_ALREADY_EXISTS")
        try:
            temp.write_bytes(patched)
            os.chmod(temp, TARGET.stat().st_mode & 0o777)
            os.replace(temp, TARGET)
            after = digest(TARGET.read_bytes())
            evidence = {
                "status": "patched",
                "target": str(TARGET),
                "backup": str(backup),
                "before_sha256": before,
                "after_sha256": after,
                "backup_sha256": digest(backup.read_bytes()),
                "css_braces": "PASS",
                "changed_scope": "Tax light/dark CSS cascade only",
                "utc": stamp,
            }
            (BACKUP_DIR / f"evidence.{stamp}.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
            print(json.dumps(evidence))
            return 0
        except Exception:
            if temp.exists():
                temp.unlink()
            shutil.copy2(backup, TARGET)
            if digest(TARGET.read_bytes()) != before:
                raise RuntimeError("ROLLBACK_HASH_MISMATCH")
            raise

if __name__ == "__main__":
    raise SystemExit(main())
