import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, writeFile, rm, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  encryptDump,
  decryptDump,
  readKey,
} from "../../scripts/backup-lib.mjs";

test("authenticated backup roundtrip, wrong key and corruption", () => {
  const key = randomBytes(32);
  const input = Buffer.from("isolated test fixture only");
  const encrypted = encryptDump(input, key);
  assert(!encrypted.includes(input));
  assert.deepEqual(decryptDump(encrypted, key), input);
  assert.throws(
    () => decryptDump(encrypted, randomBytes(32)),
    /AUTHENTICATION_FAILED/
  );
  const damaged = Buffer.from(encrypted);
  damaged[damaged.length - 17] = (damaged[damaged.length - 17] ?? 0) ^ 1;
  assert.throws(() => decryptDump(damaged, key), /AUTHENTICATION_FAILED/);
  assert.throws(
    () => decryptDump(encrypted.subarray(0, 10), key),
    /FORMAT_INVALID/
  );
});
test("recovery keys must have restrictive permissions and correct size", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gaia-key-test-"));
  try {
    const key = join(dir, "key");
    await writeFile(key, randomBytes(32), { mode: 0o644 });
    await chmod(key, 0o644);
    await assert.rejects(readKey(key), /PERMISSIONS/);
    const short = join(dir, "short");
    await writeFile(short, randomBytes(16), { mode: 0o600 });
    // M0's POSIX key-file reader fails closed on Windows: chmod does not
    // establish restrictive ACLs. Desktop recovery uses DPAPI instead.
    await assert.rejects(
      readKey(short),
      process.platform === "win32" ? /PERMISSIONS/ : /INVALID/
    );
  } finally {
    await rm(dir, { recursive: true });
  }
});
