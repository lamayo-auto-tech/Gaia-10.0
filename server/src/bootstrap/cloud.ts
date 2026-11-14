import { hkdfSync } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Config } from "./config.js";
import type { KeyringConfig } from "../adapters/security/vault.js";

export function publicOrigin(value: string): string {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
        url.hostname
      ) ||
      value !== url.origin
    )
      throw new Error();
    return url.origin;
  } catch {
    throw new Error("CONFIG_PUBLIC_ORIGIN_INVALID");
  }
}

/** Separate from the local-only M0 configuration. No database administrator identity. */
export function loadCloudConfig(env: NodeJS.ProcessEnv = process.env) {
  const origin = publicOrigin(env.GAIA_PUBLIC_ORIGIN ?? ""),
    seed = env.GAIA_RUNTIME_SEED ?? "",
    bootstrapToken = env.GAIA_BOOTSTRAP_TOKEN ?? "",
    originToken = env.GAIA_ORIGIN_TOKEN ?? "",
    hostname = env.GAIA_DB_HOST ?? "",
    database = env.GAIA_DB_NAME ?? "gaia";
  if (!/^[A-Za-z0-9]{64}$/.test(seed))
    throw new Error("CONFIG_RUNTIME_SEED_INVALID");
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(bootstrapToken) ||
    !/^[A-Za-z0-9_-]{43}$/.test(originToken) ||
    bootstrapToken === originToken
  )
    throw new Error("CONFIG_CLOUD_TOKENS_INVALID");
  if (
    !/^[a-z0-9][a-z0-9.-]+\.[a-z0-9-]+\.rds\.amazonaws\.com$/.test(hostname) ||
    !/^[a-z][a-z0-9_]{0,40}$/.test(database)
  )
    throw new Error("CONFIG_CLOUD_DATABASE_INVALID");
  const derive = (purpose: string) =>
    Buffer.from(
      hkdfSync(
        "sha256",
        Buffer.from(seed),
        Buffer.alloc(0),
        "gaia/cloud/v1/" + purpose,
        32
      )
    );
  const security: KeyringConfig = {
    activeKeyId: "cloud-v1",
    keys: { "cloud-v1": derive("vault").toString("base64") },
    authKey: derive("authentication").toString("base64"),
    authPassword: derive("auth-password").toString("hex"),
    bootstrapToken,
  };
  const appPassword = derive("app-password").toString("hex");
  const url = new URL("postgresql://" + hostname + ":5432/" + database);
  url.username = "gaia_app";
  url.password = appPassword;
  const config: Config = {
    databaseUrl: url.href,
    port: 3001,
    poolMax: 6,
    dbTimeoutMs: 5000,
    shutdownMs: 25000,
    logLevel: "info",
  };
  url.username = "gaia_auth";
  url.password = security.authPassword;
  let ca: string;
  try {
    ca = readFileSync(
      env.GAIA_DB_CA_FILE ?? "/app/infra/aws/rds-ca.pem",
      "utf8"
    );
    if (!ca.includes("-----BEGIN CERTIFICATE-----")) throw new Error();
  } catch {
    throw new Error("CONFIG_CLOUD_DATABASE_CA_INVALID");
  }
  return {
    config,
    authUrl: url.href,
    security,
    appPassword,
    origin,
    originToken,
    ssl: { ca, rejectUnauthorized: true as const },
    mediaRoot: "/data/media",
    staticDirectory: "/app/dist/public",
  };
}
