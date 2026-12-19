#!/usr/bin/env python3
"""Surgical GAIA TAX workspace chat response/timeout correction.

Run on Pandora 3 with Python 3.12. It patches exactly one block in the
production-served app.js, requires the captured SHA-256 baseline, creates a
verified backup, runs node --check, and automatically restores on failure.
No backend, auth, quota, price, payment, or provider code is changed.
"""
from __future__ import annotations

import fcntl
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

TARGET = Path("/opt/gaia-tax/app/tax/http/app.js")
LOCK = Path("/var/lock/gaia-tax-chat-empty-response.lock")
BACKUP_DIR = Path("/opt/gaia-tax/backups/tax-chat-empty-response-20261219")
EXPECTED_SHA256 = "df9eb2a4e38fc1ee8e79e6a323bd5b33dc066a1c1543f313dcdbb35d3a3577b8"

OLD = '''          if (res && res.job_id && res.status !== "completed") {
            txActiveJobId = res.job_id;
            var cur = 0;
            var fullRep = "";
            var t0 = Date.now();
            while (Date.now() - t0 < 120000) {
              if (txCancelReq) throw new Error("Geração interrompida.");
              var st = await apiFetch("/api/tax/v1/client/ai-chat/status", {
                method: "POST",
                body: JSON.stringify({ job_id: res.job_id, cursor: cur, wait_ms: 450 })
              });
              if (txCancelReq || st.status === "cancelled") throw new Error("Geração interrompida.");
              var nxt = typeof st.reply === "string" && st.reply.length >= fullRep.length ? st.reply : (fullRep + String(st.delta || ""));
              if (nxt.length > fullRep.length && botBox) {
                fullRep = nxt;
                cur = typeof st.cursor === "number" ? st.cursor : fullRep.length;
                botBox.metaEl.textContent = (st.agent_label || ag) + " · streaming";
                botBox.bodyEl.textContent = fullRep;
                if (txChatThread) txChatThread.scrollTop = txChatThread.scrollHeight;
              } else if (!fullRep && Date.now() - t0 > 4000) {
                setStatus("Processando resposta na Pandora 3...", false);
              }
              if (st.status === "completed") { res = st; break; }
              if (st.status === "failed") throw new Error(st.error || "CHAT_UNAVAILABLE");
            }
          }
          var rep = res && res.reply ? String(res.reply) : "";
          if (!rep.trim()) throw new Error("Resposta vazia.");'''

NEW = '''          var fullRep = "";
          if (res && res.job_id && res.status !== "completed") {
            txActiveJobId = res.job_id;
            var cur = 0;
            var t0 = Date.now();
            var completed = false;
            while (Date.now() - t0 < 120000) {
              if (txCancelReq) throw new Error("Geração interrompida.");
              var st = await apiFetch("/api/tax/v1/client/ai-chat/status", {
                method: "POST",
                body: JSON.stringify({ job_id: res.job_id, cursor: cur, wait_ms: 450 })
              });
              if (!st || typeof st !== "object" || !["queued", "running", "completed", "failed", "cancelled"].includes(st.status)) {
                throw new Error("CHAT_STATUS_INVALID");
              }
              if (txCancelReq || st.status === "cancelled") throw new Error("Geração interrompida.");
              var nxt = typeof st.reply === "string" && st.reply.length >= fullRep.length ? st.reply : (fullRep + String(st.delta || ""));
              if (nxt.length > fullRep.length && botBox) {
                fullRep = nxt;
                cur = typeof st.cursor === "number" ? st.cursor : fullRep.length;
                botBox.metaEl.textContent = (st.agent_label || ag) + " · streaming";
                botBox.bodyEl.textContent = fullRep;
                if (txChatThread) txChatThread.scrollTop = txChatThread.scrollHeight;
              } else if (!fullRep && Date.now() - t0 > 4000) {
                setStatus("Processando resposta na Pandora 3...", false);
              }
              if (st.status === "failed") throw new Error(st.error || "CHAT_UNAVAILABLE");
              if (st.status === "completed") { res = st; completed = true; break; }
            }
            if (!completed) {
              apiFetch("/api/tax/v1/client/ai-chat/status", {
                method: "POST",
                body: JSON.stringify({ job_id: res.job_id, action: "cancel" })
              }).catch(function () {});
              throw new Error("CHAT_TIMEOUT");
            }
          }
          var rep = res && typeof res.reply === "string" && res.reply.trim() ? String(res.reply) : fullRep;
          if (!rep.trim()) throw new Error("CHAT_EMPTY_REPLY");'''

def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def main() -> int:
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    LOCK.parent.mkdir(parents=True, exist_ok=True)
    with LOCK.open("a+") as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        original = TARGET.read_bytes()
        before = digest(original)

        if b"CHAT_TIMEOUT" in original and b"CHAT_EMPTY_REPLY" in original:
            print(json.dumps({"status": "already_patched", "sha256": before}))
            return 0
        if before != EXPECTED_SHA256:
            raise RuntimeError(f"BASELINE_MISMATCH expected={EXPECTED_SHA256} actual={before}")

        text = original.decode("utf-8")
        if text.count(OLD) != 1:
            raise RuntimeError(f"PATCH_ANCHOR_COUNT={text.count(OLD)}")

        BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
        backup = BACKUP_DIR / f"app.js.prepatch.{stamp}.{before[:12]}.bak"
        shutil.copy2(TARGET, backup)
        if digest(backup.read_bytes()) != before:
            raise RuntimeError("BACKUP_HASH_MISMATCH")

        patched = text.replace(OLD, NEW, 1).encode("utf-8")
        temp = TARGET.with_name(TARGET.name + ".chatfix.tmp")
        if temp.exists():
            raise RuntimeError("TEMP_FILE_ALREADY_EXISTS")
        try:
            temp.write_bytes(patched)
            os.chmod(temp, TARGET.stat().st_mode & 0o777)
            os.replace(temp, TARGET)
            check = subprocess.run(["node", "--check", str(TARGET)], capture_output=True, text=True)
            if check.returncode != 0:
                raise RuntimeError("NODE_CHECK_FAILED: " + (check.stderr or check.stdout)[:600])
            after = digest(TARGET.read_bytes())
            if after == before:
                raise RuntimeError("PATCH_DID_NOT_CHANGE_FILE")
            evidence = {
                "status": "patched",
                "target": str(TARGET),
                "backup": str(backup),
                "before_sha256": before,
                "after_sha256": after,
                "backup_sha256": digest(backup.read_bytes()),
                "node_check": "PASS",
                "changed_scope": "Tax workspace frontend chat polling/final reply only",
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
