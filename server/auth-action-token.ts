import { createHash, randomBytes } from 'node:crypto';

export type AuthPurpose = 'password_reset' | 'email_verification';
export const ACTION_TTL_MS: Readonly<Record<AuthPurpose, number>> = Object.freeze({
  password_reset: 15 * 60 * 1000,
  email_verification: 24 * 60 * 60 * 1000
});
function validPurpose(purpose: unknown): purpose is AuthPurpose {
  return purpose === 'password_reset' || purpose === 'email_verification';
}
export function digestActionToken(purpose: AuthPurpose, token: unknown): string {
  if (!validPurpose(purpose) || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    throw new Error('Token de acao invalido');
  }
  return createHash('sha256').update('gaia-auth-action-v1\0').update(purpose).update('\0').update(token).digest('hex');
}
export function createActionToken(purpose: AuthPurpose, now = Date.now()) {
  if (!validPurpose(purpose) || !Number.isSafeInteger(now) || now < 0 ||
      !Number.isSafeInteger(now + ACTION_TTL_MS[purpose])) throw new Error('Parametros invalidos');
  const token = randomBytes(32).toString('hex');
  return { token, digest: digestActionToken(purpose, token), expiresAt: new Date(now + ACTION_TTL_MS[purpose]) };
}
export function actionIsUsable(record: {purpose: AuthPurpose; expiresAt: Date; consumedAt: Date | null}, purpose: AuthPurpose, now = Date.now()): boolean {
  return validPurpose(purpose) && record.purpose === purpose &&
    record.consumedAt === null && Number.isFinite(record.expiresAt.getTime()) &&
    Number.isFinite(now) && now < record.expiresAt.getTime();
}
