import { randomBytes } from "node:crypto";
import hashWasm from "hash-wasm";
import { validatePassword } from "../../modules/auth/domain.js";
import { ApplicationError } from "../../domain/errors.js";

let active = 0;
const waiting: Array<() => void> = [];
async function bounded<T>(operation: () => Promise<T>): Promise<T> {
  if (waiting.length >= 10) throw new ApplicationError("RATE_LIMITED");
  if (active >= 2) await new Promise<void>(resolve => waiting.push(resolve));
  else active++;
  try {
    return await operation();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}
export async function hashPassword(password: string): Promise<string> {
  validatePassword(password);
  return bounded(() =>
    hashWasm.argon2id({
      password,
      salt: randomBytes(16),
      parallelism: 1,
      iterations: 3,
      memorySize: 65536,
      hashLength: 32,
      outputType: "encoded",
    })
  );
}
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  if (
    password.length > 128 ||
    !/^\$argon2id\$v=19\$m=65536,t=3,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/.test(
      hash
    )
  )
    return false;
  return bounded(() => hashWasm.argon2Verify({ password, hash }));
}
