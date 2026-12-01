import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024},
      (err, key) => err ? reject(err) : resolve(key));
  });
}

export function validPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 12 && Buffer.byteLength(value, 'utf8') <= 256;
}

export async function hashPassword(password: string): Promise<string> {
  if (!validPassword(password)) throw new Error('Senha fora da politica');
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return 'scrypt-v1$' + salt.toString('hex') + '$' + key.toString('hex');
}

export async function verifyPassword(password: string, stored: unknown): Promise<boolean> {
  if (!validPassword(password)) return false;
  const encoded = typeof stored === 'string' && /^scrypt-v1\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(stored);
  const salt = encoded ? Buffer.from((stored as string).split('$')[1], 'hex') : Buffer.alloc(16);
  const expected = encoded ? Buffer.from((stored as string).split('$')[2], 'hex') : Buffer.alloc(64);
  const actual = await derive(password, salt);
  return timingSafeEqual(actual, expected) && encoded;
}
