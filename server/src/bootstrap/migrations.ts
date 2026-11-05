import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
export interface Migration {
  version: string;
  file: string;
  checksum: string;
  sql: string;
}
export function migrations(): Migration[] {
  const manifest: unknown = JSON.parse(
    readFileSync(resolve("db/migrations/manifest.json"), "utf8")
  );
  if (!Array.isArray(manifest) || manifest.length < 1)
    throw new Error("MIGRATION_MANIFEST_INVALID");
  const values = manifest.map((entry: unknown, index: number) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      !("version" in entry) ||
      !("file" in entry) ||
      typeof entry.version !== "string" ||
      typeof entry.file !== "string" ||
      entry.version !== String(index + 1).padStart(4, "0") ||
      !/^\d{4}_[a-z_]+\.sql$/.test(entry.file)
    )
      throw new Error("MIGRATION_MANIFEST_INVALID");
    const sql = readFileSync(resolve("db/migrations", entry.file), "utf8");
    return {
      version: entry.version,
      file: entry.file,
      sql,
      checksum: createHash("sha256").update(sql).digest("hex"),
    };
  });
  return values;
}
