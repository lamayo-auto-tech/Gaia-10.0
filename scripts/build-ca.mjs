import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

/** Public trust material only, mounted as a BuildKit secret and never copied into images. */
export async function buildCAFile() {
  const source =
    process.env.CODEX_PROXY_CERT || process.env.NODE_EXTRA_CA_CERTS;
  if (source && /[\r\n]/.test(source))
    throw new Error("INVALID_CERTIFICATE_PATH");
  const bytes = source ? await readFile(source) : Buffer.alloc(0);
  if (
    bytes.length > 1024 * 1024 ||
    (source && !bytes.toString().includes("-----BEGIN CERTIFICATE-----"))
  )
    throw new Error("INVALID_CERTIFICATE_FILE");
  const dir = resolve(".local");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const target = resolve(
    dir,
    "build-ca-" +
      createHash("sha256").update(bytes).digest("hex").slice(0, 16) +
      ".pem"
  );
  try {
    await writeFile(target, bytes, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST" || !bytes.equals(await readFile(target)))
      throw new Error("BUILD_CERTIFICATE_CONFLICT", { cause: error });
  }
  return target;
}
