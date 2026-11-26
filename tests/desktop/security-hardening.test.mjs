import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { nativeSecurity } from "../../desktop/security.mjs";
import { checkGaiaRelease } from "../../desktop/update-checker.mjs";

const recovery = /DESKTOP_SECURITY_CONFIGURATION_REQUIRES_RECOVERY/;
const checkFailed = /GAIA_UPDATE_CHECK_FAILED/;
const currentVersion = "1.8.0";

test("vault refuses decrypt errors, invalid JSON and invalid configuration without rewriting", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-vault-hardening-"));
  try {
    const file = join(root, "security.dpapi");
    const original = Buffer.from("encrypted-fixture");
    await writeFile(file, original);
    let encryptCalls = 0;
    for (const decrypt of [
      async () => { throw Object.assign(new Error("private-key-fixture"), { code: "ENOENT" }); },
      async () => "{",
      async () => "null",
      async () => "[]",
      async () => '{"format":1}',
    ]) {
      await assert.rejects(nativeSecurity(root, {
        decrypt,
        encrypt: async () => { encryptCalls++; throw new Error("must not encrypt"); },
      }, false), recovery);
      assert.deepEqual(await readFile(file), original);
    }
    assert.equal(encryptCalls, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("vault creates only for a genuinely missing fresh profile and never for existing business data", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-vault-fresh-"));
  try {
    const file = join(root, "security.dpapi");
    let writes = 0;
    const store = {
      encrypt: async value => { writes++; return Buffer.from(value); },
      decrypt: async value => value.toString("utf8"),
    };
    await assert.rejects(nativeSecurity(root, store, true), recovery);
    await assert.rejects(readFile(file), { code: "ENOENT" });
    assert.equal(writes, 0);
    const config = await nativeSecurity(root, store, false);
    assert.equal(config.format, 1);
    assert.equal(writes, 1);
    assert.deepEqual(await nativeSecurity(root, store, true), config);
    assert.equal(writes, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("vault creation errors are sanitized and do not expose the encryption failure", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-vault-write-"));
  try {
    await assert.rejects(nativeSecurity(root, {
      encrypt: async () => { throw new Error("private-key-fixture"); },
      decrypt: async () => { throw new Error("unexpected"); },
    }, false), error => recovery.test(error.message) && !error.message.includes("private"));
    await assert.rejects(readFile(join(root, "security.dpapi")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("update check accepts a small UTF-8 manifest and rejects over-limit headers", async () => {
  const body = JSON.stringify({ schema: "gaia.public.release.v1", channel: "candidate" });
  assert.deepEqual(await checkGaiaRelease({
    currentVersion,
    fetchImpl: async () => new Response(body),
  }), { status: "no_approved_release", currentVersion });
  for (const length of ["8193", "invalid", "-1"]) {
    await assert.rejects(checkGaiaRelease({
      currentVersion,
      fetchImpl: async () => new Response(body, { headers: { "content-length": length } }),
    }), checkFailed);
  }
});

test("update check cancels oversized streams without buffering the full body", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(8193)); },
    cancel() { cancelled = true; },
  });
  await assert.rejects(checkGaiaRelease({
    currentVersion,
    fetchImpl: async () => new Response(stream),
  }), checkFailed);
  assert.equal(cancelled, true);
});

test("update check enforces byte limits rather than characters and rejects malformed UTF-8", async () => {
  const multibyte = JSON.stringify({ note: "é".repeat(5000) });
  assert.ok(multibyte.length < 8192);
  for (const body of [multibyte, new Uint8Array([0xc3, 0x28])]) {
    await assert.rejects(checkGaiaRelease({
      currentVersion,
      fetchImpl: async () => new Response(body),
    }), checkFailed);
  }
});
