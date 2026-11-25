import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Vault } from "../server/dist/adapters/security/vault.js";

export async function nativeSecurity(
  dataRoot,
  secretStore,
  businessSchemaExists
) {
  const file = join(dataRoot, "security.dpapi");
  const recovery = () =>
    new Error("DESKTOP_SECURITY_CONFIGURATION_REQUIRES_RECOVERY");
  let config;
  let encrypted;
  let missing = false;
  try {
    encrypted = await readFile(file);
  } catch (error) {
    // Only the file read may authorize creation. A decrypt/parse failure
    // must never be interpreted as a missing vault.
    if (error?.code !== "ENOENT" || businessSchemaExists) throw recovery();
    missing = true;
  }
  if (missing) {
    config = {
      format: 1,
      activeKeyId: "k1",
      keys: { k1: randomBytes(32).toString("base64") },
      authKey: randomBytes(32).toString("base64"),
      authPassword: randomBytes(32).toString("hex"),
      bootstrapToken: randomBytes(32).toString("base64url"),
    };
    try {
      await writeFile(file, await secretStore.encrypt(JSON.stringify(config)), {
        mode: 0o600,
        flag: "wx",
      });
    } catch {
      // Never leak encryption or filesystem errors; never overwrite a vault
      // that appeared between the read and the exclusive write.
      throw recovery();
    }
  } else {
    try {
      config = JSON.parse(await secretStore.decrypt(encrypted));
    } catch {
      throw recovery();
    }
  }
  if (!config || typeof config !== "object" || Array.isArray(config) ||
      config.format !== 1) throw recovery();
  try {
    new Vault(config);
  } catch {
    throw recovery();
  }
  return config;
}
