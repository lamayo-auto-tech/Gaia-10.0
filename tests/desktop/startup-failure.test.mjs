import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { legacyInstallation } from "../functional/native-fixture.mjs";
import { startDesktop } from "../../desktop/service.mjs";
import {
  NativeCommandError,
  safeStartupDiagnostic,
} from "../../desktop/native-process.mjs";
test("real PostgreSQL startup failure yields a safe configuration hint and preserves the cluster", async () => {
  const fixture = await legacyInstallation();
  let service;
  const configFile = join(fixture.dataRoot, "postgres/postgresql.conf");
  const original = await readFile(configFile);
  try {
    await fixture.stopPostgres();
    await writeFile(
      configFile,
      Buffer.concat([
        original,
        Buffer.from("\ngaia_invalid_setting_for_test=true\n"),
      ])
    );
    const options = {
      dataRoot: fixture.dataRoot,
      postgresRoot: fixture.postgresRoot,
      postgresToolsRoot: resolve(
        ".local/desktop-downloads/postgres-tools-" +
          (process.platform === "win32" ? "windows" : "linux")
      ),
      staticRoot: resolve("dist/public"),
      secretStore: fixture.secretStore,
    };
    await assert.rejects(startDesktop(options), error => {
      assert(error instanceof NativeCommandError);
      assert.equal(error.diagnostic.stage, "start");
      const report = safeStartupDiagnostic(error, "0.2.1");
      assert(report.hints.includes("CONFIGURATION_INVALID"));
      assert(!JSON.stringify(report).includes(fixture.dataRoot));
      assert(!JSON.stringify(report).includes(fixture.credentials.admin));
      return true;
    });
    assert(
      (await readFile(configFile, "utf8")).includes(
        "gaia_invalid_setting_for_test"
      )
    );
    assert.equal(
      (
        await readFile(join(fixture.dataRoot, "postgres/PG_VERSION"), "utf8")
      ).trim(),
      "15"
    );
    // Repair only this deliberately altered test fixture and prove it can reopen.
    await writeFile(configFile, original);
    service = await startDesktop(options);
    assert.equal(
      (await fetch(service.origin + "/api/v1/health/ready")).status,
      200
    );
  } finally {
    if (service) await service.stop();
    await fixture.cleanup();
  }
});
