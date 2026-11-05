import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Vault, canonical } from "../../server/dist/adapters/security/vault.js";
import {
  hashPassword,
  verifyPassword,
} from "../../server/dist/adapters/security/passwords.js";
import {
  requireEditor,
  requireOwner,
  authorizeInvitation,
  authorizeMemberChange,
  normalizedName,
} from "../../server/dist/modules/workspaces/domain.js";
import {
  normalizedEmail,
  validatePassword,
  assertToken,
  uuid,
} from "../../server/dist/modules/auth/domain.js";
const configuration = () => ({
  activeKeyId: "k1",
  keys: { k1: randomBytes(32).toString("base64") },
  authKey: randomBytes(32).toString("base64"),
  bootstrapToken: randomBytes(32).toString("base64url"),
  authPassword: randomBytes(32).toString("hex"),
});
test("vault authenticates content, workspace context and purpose, with retained-key rotation", () => {
  const config = configuration(),
    vault = new Vault(config),
    context = {
      workspaceId: randomUUID(),
      credentialId: randomUUID(),
      version: 1,
    };
  const envelope = vault.seal("credential", context, "secret in fixture only");
  assert.equal(
    vault.open("credential", context, envelope),
    "secret in fixture only"
  );
  for (const change of [
    { format: 2 },
    { keyId: "missing" },
    { nonce: "bad" },
    { tag: "bad" },
    { ciphertext: "!!!!" },
    { ciphertext: Buffer.alloc(65537).toString("base64") },
    { tag: Buffer.alloc(16).toString("base64") },
  ])
    assert.throws(
      () => vault.open("credential", context, { ...envelope, ...change }),
      /VAULT_AUTHENTICATION_FAILED/
    );
  assert.throws(() =>
    vault.open(
      "credential",
      { ...context, workspaceId: randomUUID() },
      envelope
    )
  );
  assert.throws(() => vault.open("idempotency", context, envelope));
  assert.throws(() => vault.seal("credential", context, "x".repeat(65537)));
  const rotated = new Vault({
    ...config,
    activeKeyId: "k2",
    keys: { ...config.keys, k2: randomBytes(32).toString("base64") },
  });
  assert.equal(
    rotated.open("credential", context, envelope),
    "secret in fixture only"
  );
  assert.equal(rotated.seal("credential", context, "new").keyId, "k2");
  assert(
    vault.equal(
      vault.hash("request", { a: 1, b: 2 }),
      vault.hash("request", { b: 2, a: 1 })
    )
  );
  assert(!vault.equal("a", "long"));
  assert(!vault.equal("a", "b"));
  for (const invalid of [
    { ...config, keys: { k1: "invalid" } },
    { ...config, keys: { "invalid key": config.keys.k1 } },
    { ...config, activeKeyId: "missing" },
    { ...config, authKey: "bad" },
    { ...config, bootstrapToken: "bad" },
    { ...config, authPassword: "bad" },
  ])
    assert.throws(() => new Vault(invalid));
  assert.equal(
    canonical([null, true, 1, "x", { a: 1 }]),
    '[null,true,1,"x",{"a":1}]'
  );
  for (const invalid of [undefined, Infinity, NaN, new Date(), () => {}])
    assert.throws(() => canonical(invalid));
});
test("RBAC permissions reject self changes and privilege escalation", () => {
  for (const role of ["owner", "admin", "analyst"]) {
    if (role === "analyst") assert.throws(() => requireEditor(role));
    else requireEditor(role);
    if (role === "owner") requireOwner(role);
    else assert.throws(() => requireOwner(role));
    for (const target of ["owner", "admin", "analyst"]) {
      if (role === "analyst" || (role === "admin" && target !== "analyst"))
        assert.throws(() => authorizeInvitation(role, target));
      else authorizeInvitation(role, target);
    }
  }
  assert.throws(
    () => authorizeMemberChange("same", "same", "owner", "owner", "analyst"),
    { code: "SELF_ROLE_CHANGE" }
  );
  for (const before of ["owner", "admin", "analyst"])
    for (const after of ["owner", "admin", "analyst", undefined]) {
      if (before !== "analyst" || (after && after !== "analyst"))
        assert.throws(() =>
          authorizeMemberChange("a", "b", "admin", before, after)
        );
      else authorizeMemberChange("a", "b", "admin", before, after);
      authorizeMemberChange("a", "b", "owner", before, after);
    }
  assert.throws(() => authorizeMemberChange("a", "b", "analyst", "analyst"));
  assert.equal(normalizedName("  Cafe\u0301  "), "Café");
  for (const value of [
    "",
    "x".repeat(101),
    "a\nb",
    "a" + String.fromCharCode(127),
  ])
    assert.throws(() => normalizedName(value));
});
test("identity parsing rejects ambiguous tokens and input bounds", () => {
  assert.equal(
    normalizedEmail(" Person@Example.invalid "),
    "person@example.invalid"
  );
  for (const value of [
    "missing",
    "@example.invalid",
    "user@localhost",
    "x".repeat(255) + "@example.invalid",
  ])
    assert.throws(() => normalizedEmail(value));
  validatePassword("valid-password-2026!");
  for (const value of [
    "short",
    "x".repeat(129),
    "password-1234" + String.fromCharCode(0),
  ])
    assert.throws(() => validatePassword(value));
  assertToken(randomBytes(32).toString("base64url"));
  for (const value of [
    undefined,
    "",
    "x".repeat(42),
    "x".repeat(44),
    "!".repeat(43),
  ])
    assert.throws(() => assertToken(value));
  assert.equal(uuid(randomUUID()).length, 36);
  assert.throws(() => uuid("bad"));
});
test("Argon2id verifies passwords and bounds parallel memory work without weakening parameters", async () => {
  const hash = await hashPassword("A-password-fixture-2026!");
  assert(await verifyPassword("A-password-fixture-2026!", hash));
  assert.equal(await verifyPassword("wrong", hash), false);
  assert.equal(await verifyPassword("x".repeat(129), hash), false);
  assert.equal(await verifyPassword("whatever", "invalid"), false);
  const outcomes = await Promise.allSettled(
    Array.from({ length: 14 }, () =>
      verifyPassword("A-password-fixture-2026!", hash)
    )
  );
  assert(outcomes.filter(r => r.status === "rejected").length >= 2);
  assert(
    outcomes.every(r =>
      r.status === "fulfilled"
        ? r.value === true
        : r.reason.code === "RATE_LIMITED"
    )
  );
});
