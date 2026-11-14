import test from "node:test";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import pg from "pg";
import { startDesktop } from "../../desktop/service.mjs";

function isolatedTestStore() {
  const key = randomBytes(32);
  return {
    encrypt(value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      return Buffer.concat([
        iv,
        cipher.update(value, "utf8"),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
    },
    decrypt(value) {
      const cipher = createDecipheriv(
        "aes-256-gcm",
        key,
        value.subarray(0, 12)
      );
      cipher.setAuthTag(value.subarray(-16));
      return Buffer.concat([
        cipher.update(value.subarray(12, -16)),
        cipher.final(),
      ]).toString("utf8");
    },
  };
}
const postgresRoot = resolve(
  process.env.GAIA_NATIVE_POSTGRES ||
    `.local/desktop-downloads/postgres-${process.platform === "win32" ? "windows" : "linux"}`
);
const staticRoot = resolve("dist/public");

test("native desktop runs PostgreSQL without Docker, rejects foreign origins, and preserves data on reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(), "gaia-native-"));
  const dataRoot = join(directory, "Dados com espaços");
  const secretStore = isolatedTestStore();
  let service, failure;
  try {
    service = await startDesktop({
      dataRoot,
      postgresRoot,
      postgresToolsRoot: resolve(
        `.local/desktop-downloads/postgres-tools-${process.platform === "win32" ? "windows" : "linux"}`
      ),
      staticRoot,
      secretStore,
    });
    assert(new URL(service.origin).hostname === "127.0.0.1");
    const ready = await fetch(`${service.origin}/api/v1/health/ready`);
    assert.equal(ready.status, 200);
    assert.equal((await ready.json()).schema_version, "0017");
    const home = await fetch(service.origin);
    assert.equal(home.status, 200);
    assert((await home.text()).includes('<div id="root">'));
    assert(
      home.headers
        .get("content-security-policy")
        .includes("frame-ancestors 'none'")
    );
    const rejected = await fetch(`${service.origin}/api/v1/health/ready`, {
      headers: { Origin: "https://foreign.invalid" },
    });
    assert.equal(rejected.status, 404);
    const absent = await fetch(`${service.origin}/api/v1/campaigns`);
    assert.equal(absent.status, 404);

    const encrypted = await readFile(join(dataRoot, "credentials.dpapi"));
    const credentials = JSON.parse(secretStore.decrypt(encrypted));
    assert(!encrypted.includes(Buffer.from(credentials.admin)));
    assert(!encrypted.includes(Buffer.from(credentials.app)));
    const pid = (
      await readFile(join(dataRoot, "postgres/postmaster.pid"), "utf8")
    ).split(/\r?\n/);
    const databaseUrl = new URL(
      `postgresql://127.0.0.1:${Number(pid[3])}/gaia_m0`
    );
    databaseUrl.username = "gaia_app";
    databaseUrl.password = credentials.app;
    let db = new pg.Pool({ connectionString: databaseUrl.href });
    try {
      await db.query(
        "INSERT INTO gaia_m0.process_heartbeats(role,instance,seen_at) VALUES('worker','persistence-proof',now())"
      );
      await assert.rejects(
        db.query(
          "UPDATE gaia_m0.installation_settings SET global_kill_switch=false"
        ),
        { code: "42501" }
      );
    } finally {
      await db.end();
    }
    const oldOrigin = service.origin;
    await service.stop();
    await service.stop();
    await assert.rejects(fetch(`${oldOrigin}/api/v1/health/live`));

    execFileSync(
      join(
        postgresRoot,
        "bin",
        process.platform === "win32" ? "pg_ctl.exe" : "pg_ctl"
      ),
      [
        "start",
        "-D",
        join(dataRoot, "postgres"),
        "-l",
        join(dataRoot, "postgres/startup.log"),
        "-w",
        "-t",
        "30",
      ],
      { stdio: "ignore", timeout: 45000 }
    );
    service = await startDesktop({
      dataRoot,
      postgresRoot,
      postgresToolsRoot: resolve(
        `.local/desktop-downloads/postgres-tools-${process.platform === "win32" ? "windows" : "linux"}`
      ),
      staticRoot,
      secretStore,
    });
    assert(
      encrypted.equals(await readFile(join(dataRoot, "credentials.dpapi")))
    );
    const newPid = (
      await readFile(join(dataRoot, "postgres/postmaster.pid"), "utf8")
    ).split(/\r?\n/);
    databaseUrl.port = newPid[3].trim();
    db = new pg.Pool({ connectionString: databaseUrl.href });
    try {
      const result = await db.query(
        "SELECT count(*)::int AS count FROM gaia_m0.process_heartbeats WHERE instance='persistence-proof'"
      );
      assert.equal(result.rows[0].count, 1);
    } finally {
      await db.end();
    }
    assert.equal(
      (await fetch(`${service.origin}/api/v1/health/ready`)).status,
      200
    );
    await service.stop();
    service = undefined;
    const wrongStore = isolatedTestStore();
    await assert.rejects(
      startDesktop({
        dataRoot,
        postgresRoot,
        postgresToolsRoot: resolve(
          `.local/desktop-downloads/postgres-tools-${process.platform === "win32" ? "windows" : "linux"}`
        ),
        staticRoot,
        secretStore: wrongStore,
      }),
      /DESKTOP_CREDENTIALS_REQUIRE_RECOVERY/
    );
    assert(
      encrypted.equals(await readFile(join(dataRoot, "credentials.dpapi")))
    );
  } catch (error) {
    failure = error;
  } finally {
    try {
      if (service) await service.stop();
      await rm(directory, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    } catch (cleanupError) {
      if (failure)
        failure = new AggregateError(
          [failure, cleanupError],
          "NATIVE_FIXTURE_AND_CLEANUP_FAILED",
          { cause: cleanupError }
        );
      else failure = cleanupError;
    }
  }
  if (failure) throw failure;
});

test("an existing native database is never initialized or overwritten without its protected credentials", async () => {
  const dataRoot = await mkdtemp(join(tmpdir(), "gaia-existing-"));
  try {
    await mkdir(join(dataRoot, "postgres"));
    await writeFile(
      join(dataRoot, "postgres", "preserve.txt"),
      "existing data"
    );
    await assert.rejects(
      startDesktop({
        dataRoot,
        postgresRoot,
        postgresToolsRoot: resolve(
          `.local/desktop-downloads/postgres-tools-${process.platform === "win32" ? "windows" : "linux"}`
        ),
        staticRoot,
        secretStore: isolatedTestStore(),
      }),
      /DESKTOP_DATABASE_REQUIRES_RECOVERY/
    );
    assert.equal(
      await readFile(join(dataRoot, "postgres", "preserve.txt"), "utf8"),
      "existing data"
    );
  } finally {
    await rm(dataRoot, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
