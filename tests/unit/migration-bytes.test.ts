import test from "node:test";
import assert from "node:assert/strict";
import {
  readFileSync,
  mkdtempSync,
  mkdirSync,
  cpSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { requireCommittedMigrationBytes } from "../../desktop/migration-bytes.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { migrations } from "../../server/src/bootstrap/migrations.js";
test("migration bytes retain the released1.3.1 checksum protocol on every checkout platform", () => {
  const release = JSON.parse(
    readFileSync("tests/fixtures/released-1.3.1-migrations.json", "utf8")
  ) as { migrations: { version: string; file: string; sha256: string }[] };
  const current = migrations();
  assert.equal(release.migrations.length, 15);
  for (const old of release.migrations) {
    assert.equal(
      current.find(m => m.version === old.version)?.checksum,
      old.sha256,
      `Released migration ${old.version} must not change bytes`
    );
  }
  for (const file of [
    ...current.map(m => "db/migrations/" + m.file),
    "db/migrations/manifest.json",
  ]) {
    const checkedOut = readFileSync(file),
      blob = execFileSync("git", ["show", "HEAD:" + file], {
        maxBuffer: 1024 * 1024,
      });
    assert.equal(
      createHash("sha256").update(checkedOut).digest("hex"),
      createHash("sha256").update(blob).digest("hex"),
      `${file} must match Git bytes, not platform line endings`
    );
    assert.match(
      execFileSync("git", ["check-attr", "eol", "--", file], {
        encoding: "utf8",
      }),
      /eol: lf\r?\n$/
    );
  }
});
test("packager rejects a converted staging snapshot even when Git clean filters would normalize it", () => {
  requireCommittedMigrationBytes(resolve("."));
  const snapshot = mkdtempSync(join(tmpdir(), "gaia-migration-bytes-"));
  try {
    mkdirSync(join(snapshot, "db"));
    cpSync("db/migrations", join(snapshot, "db/migrations"), {
      recursive: true,
    });
    requireCommittedMigrationBytes(resolve("."), snapshot);
    const file = join(snapshot, "db/migrations/0001_foundation.sql");
    writeFileSync(file, readFileSync(file, "utf8").replaceAll("\n", "\r\n"));
    assert.throws(
      () => requireCommittedMigrationBytes(resolve("."), snapshot),
      /DESKTOP_MIGRATION_BYTES_DIFFER/
    );
  } finally {
    rmSync(snapshot, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
