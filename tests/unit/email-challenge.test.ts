import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Vault } from "../../server/src/adapters/security/vault.js";
import {
  emailChallengeLifetimeMs,
  issueEmailChallenge,
  verifyEmailChallenge,
} from "../../server/src/modules/auth/email-challenge.js";

test("email challenge binds random codes to user, email, purpose and expiry", () => {
  const vault = new Vault({
    activeKeyId: "fixture",
    keys: { fixture: randomBytes(32).toString("base64") },
    authKey: randomBytes(32).toString("base64"),
    bootstrapToken: randomBytes(32).toString("base64url"),
    authPassword: randomBytes(32).toString("hex"),
  });
  const context = {
    purpose: "confirm-email" as const,
    userId: randomUUID(),
    email: "person@example.com",
  };
  const now = 1_800_000_000_000;
  const issued = issueEmailChallenge(vault, context, now);
  const stored = {
    codeHash: issued.codeHash,
    expiresAt: issued.expiresAt,
    consumedAt: null,
  };
  const other = issueEmailChallenge(vault, context, now);
  assert.notEqual(issued.code, other.code);
  assert.notEqual(issued.codeHash, issued.code);
  assert.equal(issued.expiresAt.getTime(), now + emailChallengeLifetimeMs);
  assert.equal(verifyEmailChallenge(vault, context, stored, issued.code, now), true);
  assert.equal(verifyEmailChallenge(vault, context, stored, other.code, now), false);
  assert.equal(verifyEmailChallenge(vault, context, stored, null, now), false);
  assert.equal(verifyEmailChallenge(vault, context, stored, issued.code, now + emailChallengeLifetimeMs), false);
  assert.equal(verifyEmailChallenge(vault, context, { ...stored, consumedAt: new Date(now) }, issued.code, now), false);
  assert.equal(verifyEmailChallenge(vault, { ...context, userId: randomUUID() }, stored, issued.code, now), false);
  assert.equal(verifyEmailChallenge(vault, { ...context, email: "other@example.com" }, stored, issued.code, now), false);
  assert.equal(verifyEmailChallenge(vault, { ...context, purpose: "reset-password" }, stored, issued.code, now), false);
  assert.equal(verifyEmailChallenge(vault, context, { ...stored, expiresAt: new Date(NaN) }, issued.code, now), false);
});
