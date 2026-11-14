import { mkdir, writeFile, stat } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { buildCAFile } from "./build-ca.mjs";

const dir = resolve(".local");
await mkdir(dir, { recursive: true, mode: 0o700 });
const target = resolve(dir, "runtime.env");
try {
  await stat(target);
  console.log(
    "Local configuration already exists; preserved without replacement."
  );
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  const ca = await buildCAFile();
  if (/[\r\n]/.test(ca))
    throw new Error("INVALID_CERTIFICATE_PATH", { cause: error });
  const content = `COMPOSE_PROJECT_NAME=gaia-m0\nGAIA_HTTPS_PORT=8443\nGAIA_MIGRATOR_PASSWORD=${randomBytes(32).toString("hex")}\nGAIA_APP_PASSWORD=${randomBytes(32).toString("hex")}\nGAIA_BUILD_CA_FILE=${ca}\n`;
  await writeFile(target, content, { flag: "wx", mode: 0o600 });
  console.log(
    "Created private local configuration; secret values are not displayed."
  );
}
try {
  await writeFile(resolve(dir, "backup.key"), randomBytes(32), {
    flag: "wx",
    mode: 0o600,
  });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
