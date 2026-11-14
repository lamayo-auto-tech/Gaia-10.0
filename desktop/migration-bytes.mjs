import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

/** Git's clean filters can hide CRLF conversions. Persisted database checksums cannot. */
export function requireCommittedMigrationBytes(
  repository,
  snapshot = repository
) {
  const manifest = JSON.parse(
    readFileSync(join(snapshot, "db/migrations/manifest.json"), "utf8")
  );
  if (
    !Array.isArray(manifest) ||
    manifest.some(m => !/^\d{4}_[a-z_]+\.sql$/.test(m.file ?? ""))
  )
    throw new Error("DESKTOP_MIGRATION_MANIFEST_INVALID");
  for (const file of [
    "db/migrations/manifest.json",
    ...manifest.map(m => "db/migrations/" + m.file),
  ]) {
    const committed = execFileSync("git", ["show", "HEAD:" + file], {
      cwd: repository,
      maxBuffer: 1024 * 1024,
    });
    if (!readFileSync(join(snapshot, file)).equals(committed))
      throw new Error("DESKTOP_MIGRATION_BYTES_DIFFER");
  }
}
