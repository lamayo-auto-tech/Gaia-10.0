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
  let config;
  try {
    config = JSON.parse(await secretStore.decrypt(await readFile(file)));
  } catch (error) {
    if (error?.code !== "ENOENT" || businessSchemaExists) {
      // eslint-disable-next-line preserve-caught-error -- Native errors may contain private key material; return only the recovery code.
      throw new Error("DESKTOP_SECURITY_CONFIGURATION_REQUIRES_RECOVERY");
    }
    config = {
      format: 1,
      activeKeyId: "k1",
      keys: { k1: randomBytes(32).toString("base64") },
      authKey: randomBytes(32).toString("base64"),
      authPassword: randomBytes(32).toString("hex"),
      bootstrapToken: randomBytes(32).toString("base64url"),
    };
    await writeFile(file, await secretStore.encrypt(JSON.stringify(config)), {
      mode: 0o600,
      flag: "wx",
    });
  }
  if (config.format !== 1)
    throw new Error("DESKTOP_SECURITY_CONFIGURATION_REQUIRES_RECOVERY");
  try {
    new Vault(config);
  } catch {
    throw new Error("DESKTOP_SECURITY_CONFIGURATION_REQUIRES_RECOVERY");
  }
  return config;
}
