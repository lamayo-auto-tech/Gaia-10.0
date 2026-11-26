import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { publishInstaller } from "../../infra/aws/publish-installer.mjs";

test("installer publication rejects missing Windows proof, withdrawn candidates and the actual CRLF migration checksum before any provider call", async () => {
  const { version } = JSON.parse(await readFile("package.json", "utf8"));
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const root = await mkdtemp(join(tmpdir(), "gaia-publication-proof-")),
    file = join(root, `gaia-${version}-windows-x64.exe`),
    manifestFile = file + ".json",
    payload = Buffer.from("MZ-fixture-only");
  try {
    await writeFile(file, payload);
    const migrations = JSON.parse(
        await readFile("db/migrations/manifest.json", "utf8")
      ),
      proof = [];
    for (const m of migrations)
      proof.push({
        ...m,
        sha256: createHash("sha256")
          .update(await readFile("db/migrations/" + m.file))
          .digest("hex"),
      });
    const base = {
      version,
      sourceCommit: "be2ebf0188c15b38a8fef0ea845d021079f1994d",
      sha256: createHash("sha256").update(payload).digest("hex"),
      windowsExecutionValidated: true,
      migrationBytesVerified: true,
      migrationChecksums: proof,
    };
    const run = async () =>
        assert.fail(
          "Unvalidated installers must not reach Git/AWS or publish a download"
        ),
      download = async () =>
        assert.fail("No remote download is authorized in this fixture");
    await writeFile(manifestFile, JSON.stringify({ ...base, version: "0.0.0" }));
    await assert.rejects(
      publishInstaller({ region: "us-east-1", stack: "gaia-fixture", file, manifestFile }, run, download),
      /INSTALLER_MANIFEST_INVALID/
    );
    for (const patch of [
      { windowsExecutionValidated: false },
      { migrationBytesVerified: false },
      { withdrawn: true },
    ]) {
      await writeFile(manifestFile, JSON.stringify({ ...base, ...patch }));
      await assert.rejects(
        publishInstaller(
          { region: "us-east-1", stack: "gaia-fixture", file, manifestFile },
          run,
          download
        ),
        /INSTALLER_NOT_VALIDATED/
      );
    }
    const crlf = structuredClone(proof);
    crlf[0].sha256 =
      "9ee3b750c0ea80a7e7c9096347afa378d3ce27efeddd3791bbab8be08eb74e98";
    for (const migrationChecksums of [[], crlf]) {
      await writeFile(
        manifestFile,
        JSON.stringify({ ...base, migrationChecksums })
      );
      await assert.rejects(
        publishInstaller(
          { region: "us-east-1", stack: "gaia-fixture", file, manifestFile },
          run,
          download
        ),
        /INSTALLER_MIGRATION_PROOF_INVALID/
      );
    }
    await writeFile(manifestFile, JSON.stringify(base));
    await assert.rejects(
      publishInstaller(
        { region: "us-east-1", stack: "gaia-fixture", file, manifestFile },
        run,
        download
      ),
      /INSTALLER_SIZE_INVALID/
    );
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
