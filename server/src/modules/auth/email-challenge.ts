import { randomBytes } from "node:crypto";
import type { Vault } from "../../adapters/security/vault.js";
import { normalizedEmail, uuid } from "./domain.js";

export type EmailChallengePurpose = "confirm-email" | "reset-password";
export const emailChallengeLifetimeMs = 15 * 60 * 1000;
type ChallengeContext = {
  purpose: EmailChallengePurpose;
  userId: string;
  email: string;
};

function challengeHash(vault: Vault, context: ChallengeContext, code: string) {
  if (
    context.purpose !== "confirm-email" &&
    context.purpose !== "reset-password"
  )
    throw new Error("EMAIL_CHALLENGE_PURPOSE_INVALID");
  return vault.hash("email-challenge/v1", {
    purpose: context.purpose,
    userId: uuid(context.userId),
    email: normalizedEmail(context.email),
    code,
  });
}

/** The caller must persist only the hash, and deliver the code privately.
 * This primitive does not send email or activate any account. */
export function issueEmailChallenge(
  vault: Vault,
  context: ChallengeContext,
  now = Date.now()
) {
  if (!Number.isSafeInteger(now) || now < 0 ||
      now > 8_640_000_000_000_000 - emailChallengeLifetimeMs)
    throw new Error("EMAIL_CHALLENGE_TIME_INVALID");
  const code = randomBytes(32).toString("base64url");
  return {
    code,
    codeHash: challengeHash(vault, context, code),
    expiresAt: new Date(now + emailChallengeLifetimeMs),
  };
}

/** Must run under a database row lock; the caller must consume the challenge
 * in the same transaction as the account change. Never log the code. */
export function verifyEmailChallenge(
  vault: Vault,
  context: ChallengeContext,
  stored: { codeHash: string; expiresAt: Date; consumedAt: Date | null },
  code: unknown,
  now = Date.now()
): boolean {
  if (
    typeof code !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(code) ||
    Buffer.from(code, "base64url").toString("base64url") !== code ||
    !/^[a-f0-9]{64}$/.test(stored.codeHash) ||
    stored.consumedAt !== null ||
    !Number.isSafeInteger(now) ||
    now < 0 ||
    !Number.isFinite(stored.expiresAt.getTime()) ||
    stored.expiresAt.getTime() <= now ||
    stored.expiresAt.getTime() > now + emailChallengeLifetimeMs
  )
    return false;
  return vault.equal(stored.codeHash, challengeHash(vault, context, code));
}
