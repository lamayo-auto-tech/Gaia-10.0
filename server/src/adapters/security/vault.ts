import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export interface KeyringConfig {
  activeKeyId: string;
  keys: Record<string, string>;
  authKey: string;
  bootstrapToken: string;
  authPassword: string;
}
export interface Envelope {
  format: 1;
  keyId: string;
  nonce: string;
  ciphertext: string;
  tag: string;
}
export function canonical(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value))
    return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (
    typeof value === "object" &&
    value !== null &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map(
          key =>
            JSON.stringify(key) +
            ":" +
            canonical((value as Record<string, unknown>)[key])
        )
        .join(",") +
      "}"
    );
  throw new Error("CANONICAL_VALUE_INVALID");
}
function keyBytes(value: string): Buffer {
  const bytes = Buffer.from(value, "base64");
  if (bytes.length !== 32 || bytes.toString("base64") !== value)
    throw new Error("SECURITY_KEY_INVALID");
  return bytes;
}
export class Vault {
  private readonly keys: Record<string, Buffer> = Object.create(null) as Record<
    string,
    Buffer
  >;
  private readonly auth: Buffer;
  constructor(private readonly config: KeyringConfig) {
    for (const [id, value] of Object.entries(config.keys)) {
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(id))
        throw new Error("SECURITY_KEY_ID_INVALID");
      this.keys[id] = keyBytes(value);
    }
    if (!this.keys[config.activeKeyId])
      throw new Error("SECURITY_ACTIVE_KEY_MISSING");
    this.auth = keyBytes(config.authKey);
    if (
      !/^[A-Za-z0-9_-]{43}$/.test(config.bootstrapToken) ||
      !/^[a-f0-9]{64}$/.test(config.authPassword)
    )
      throw new Error("SECURITY_CONFIGURATION_INVALID");
  }
  hash(purpose: string, value: unknown): string {
    return createHmac("sha256", this.auth)
      .update(purpose + "\0" + canonical(value))
      .digest("hex");
  }
  equal(left: string, right: string): boolean {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  seal(
    purpose:
      | "credential"
      | "idempotency"
      | "contact-phone"
      | "message-body"
      | "ad-operation-review"
      | "native-review",
    context: unknown,
    plaintext: string
  ): Envelope {
    if (Buffer.byteLength(plaintext, "utf8") > 65536)
      throw new Error("VAULT_VALUE_TOO_LARGE");
    const key = this.keys[this.config.activeKeyId]!;
    const derived = Buffer.from(
      hkdfSync("sha256", key, Buffer.alloc(0), "gaia/" + purpose, 32)
    );
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", derived, nonce);
    cipher.setAAD(Buffer.from(canonical({ format: 1, purpose, context })));
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    return {
      format: 1,
      keyId: this.config.activeKeyId,
      nonce: nonce.toString("base64"),
      ciphertext: ciphertext.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"),
    };
  }
  open(
    purpose:
      | "credential"
      | "idempotency"
      | "contact-phone"
      | "message-body"
      | "ad-operation-review"
      | "native-review",
    context: unknown,
    envelope: Envelope
  ): string {
    try {
      if (envelope.format !== 1 || !this.keys[envelope.keyId])
        throw new Error();
      const nonce = Buffer.from(envelope.nonce, "base64");
      const tag = Buffer.from(envelope.tag, "base64");
      if (
        nonce.length !== 12 ||
        tag.length !== 16 ||
        nonce.toString("base64") !== envelope.nonce ||
        tag.toString("base64") !== envelope.tag
      )
        throw new Error();
      const ciphertext = Buffer.from(envelope.ciphertext, "base64");
      if (
        ciphertext.length > 65536 ||
        ciphertext.toString("base64") !== envelope.ciphertext
      )
        throw new Error();
      const derived = Buffer.from(
        hkdfSync(
          "sha256",
          this.keys[envelope.keyId]!,
          Buffer.alloc(0),
          "gaia/" + purpose,
          32
        )
      );
      const cipher = createDecipheriv("aes-256-gcm", derived, nonce);
      cipher.setAAD(Buffer.from(canonical({ format: 1, purpose, context })));
      cipher.setAuthTag(tag);
      return Buffer.concat([
        cipher.update(ciphertext),
        cipher.final(),
      ]).toString("utf8");
    } catch {
      throw new Error("VAULT_AUTHENTICATION_FAILED");
    }
  }
}
