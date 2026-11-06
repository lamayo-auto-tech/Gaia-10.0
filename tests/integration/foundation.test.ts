import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { PgBoss } from "pg-boss";
import { migrate } from "../../scripts/migrate.mjs";
import { backup, restore } from "../../scripts/backup-lib.mjs";
import { conforms } from "../../server/src/http/contracts.js";

if (
  process.env.GAIA_TEST_STACK !== "gaia-m0-test" ||
  !process.env.TEST_DATABASE_URL ||
  !process.env.TEST_MIGRATION_DATABASE_URL ||
  !process.env.TEST_APP_PASSWORD
)
  throw new Error("RUN_VIA_NPM_TEST_STACK_ONLY");
const appUrl = process.env.TEST_DATABASE_URL;
const ownerUrl = process.env.TEST_MIGRATION_DATABASE_URL;
const appPassword = process.env.TEST_APP_PASSWORD;
const container = "gaia-m0-test-postgres-1";
const pool = new pg.Pool({ connectionString: appUrl, max: 1 });
const owner = new pg.Pool({ connectionString: ownerUrl, max: 1 });
test.after(async () => {
  await pool.end();
  await owner.end();
});

test("compiled production endpoint reads real schema and queue state", async () => {
  const response = await fetch(
    `${process.env.GAIA_TEST_URL}/api/v1/health/ready`
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert(conforms("Ready", body));
  const result = await pool.query(
    "SELECT version FROM gaia_m0.schema_migrations"
  );
  assert.equal(result.rows[0].version, body.schema_version);
  const workers = await pool.query(
    "SELECT role FROM gaia_m0.process_heartbeats WHERE seen_at>now()-interval '40 seconds'"
  );
  assert(workers.rows.some(x => x.role === "worker"));
  assert(workers.rows.some(x => x.role === "scheduler"));
});
test("migration repeatability and application role privileges", async () => {
  assert.deepEqual(await migrate(ownerUrl, appPassword), {
    version: "0001",
    applied: false,
  });
  const role = await pool.query(
    "SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user"
  );
  assert(Object.values(role.rows[0]).every(value => value === false));
  await assert.rejects(
    pool.query(
      "UPDATE gaia_m0.installation_settings SET global_kill_switch=false"
    ),
    { code: "42501" }
  );
  await assert.rejects(
    pool.query("CREATE TABLE gaia_m0.permission_probe(id integer)"),
    { code: "42501" }
  );
});
test("unknown legacy tables block migration without changing their contents", async () => {
  const name = `gaia_m0_legacy_${randomUUID().replaceAll("-", "")}`;
  await owner.query(`CREATE DATABASE ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  const legacy = new pg.Pool({ connectionString: url.href, max: 1 });
  try {
    await legacy.query(
      "CREATE TABLE public.users(id integer PRIMARY KEY); INSERT INTO public.users VALUES(1)"
    );
    await assert.rejects(
      migrate(url.href, appPassword),
      /LEGACY_DATABASE_REQUIRES_ADOPTION_PLAN/
    );
    assert.equal(
      (await legacy.query("SELECT count(*)::int AS n FROM public.users"))
        .rows[0].n,
      1
    );
    assert.equal(
      (
        await legacy.query(
          "SELECT to_regclass('gaia_m0.schema_migrations') AS name"
        )
      ).rows[0].name,
      null
    );
  } finally {
    await legacy.end();
    await owner.query(`DROP DATABASE ${name}`);
  }
});
test("checksum drift refuses migration and readiness, preserving the original ledger", async () => {
  const original = (
    await owner.query("SELECT checksum FROM gaia_m0.schema_migrations")
  ).rows[0].checksum;
  try {
    await owner.query("UPDATE gaia_m0.schema_migrations SET checksum=$1", [
      "0".repeat(64),
    ]);
    await assert.rejects(migrate(ownerUrl, appPassword), /MIGRATION_DRIFT/);
    const response = await fetch(
      `${process.env.GAIA_TEST_URL}/api/v1/health/ready`
    );
    assert.equal(response.status, 503);
  } finally {
    await owner.query("UPDATE gaia_m0.schema_migrations SET checksum=$1", [
      original,
    ]);
  }
});
test("an existing unrelated queue schema is never adopted implicitly", async () => {
  const name = `gaia_m0_queue_${randomUUID().replaceAll("-", "")}`;
  await owner.query(`CREATE DATABASE ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  const other = new pg.Pool({ connectionString: url.href, max: 1 });
  try {
    await other.query(
      "CREATE SCHEMA pgboss; CREATE TABLE pgboss.version(version int); INSERT INTO pgboss.version VALUES(46)"
    );
    await assert.rejects(
      migrate(url.href, appPassword),
      /UNRECOGNIZED_QUEUE_SCHEMA/
    );
    assert.equal(
      (await other.query("SELECT version FROM pgboss.version")).rows[0].version,
      46
    );
    assert.equal(
      (
        await other.query(
          "SELECT to_regclass('gaia_m0.schema_migrations') AS name"
        )
      ).rows[0].name,
      null
    );
  } finally {
    await other.end();
    await owner.query(`DROP DATABASE ${name}`);
  }
});
test("real PostgreSQL queue transports one job, handler exists only in this test", async () => {
  const admin = new PgBoss({
    connectionString: ownerUrl,
    migrate: false,
    supervise: false,
    schedule: false,
  });
  const consumer = new PgBoss({
    connectionString: appUrl,
    migrate: false,
    supervise: false,
    schedule: false,
  });
  admin.on("error", () => {});
  consumer.on("error", () => {});
  const queue = `m0-proof-${randomUUID()}`;
  try {
    await admin.start();
    await admin.createQueue(queue);
    await consumer.start();
    const id = await admin.send(queue, { operation: "transport-proof" });
    assert(id);
    const batch = await consumer.fetch<{ operation: string }>(queue);
    assert.equal(batch.length, 1);
    assert.equal(batch[0]?.id, id);
    assert.equal(batch[0]?.data.operation, "transport-proof");
    await consumer.complete(queue, id);
    assert.equal((await consumer.fetch(queue)).length, 0);
  } finally {
    await consumer.stop();
    await admin.stop();
  }
});
test("encrypted dump restores to a new database and damaged backup creates none", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gaia-recovery-"));
  const keyFile = join(dir, "key");
  await writeFile(keyFile, randomBytes(32), { mode: 0o600 });
  let restoredDatabase: string | undefined;
  try {
    const saved = await backup({
      container,
      database: "gaia_m0",
      user: "gaia_migrator",
      destination: dir,
      keyFile,
    });
    const originalChecksum = (
      await owner.query("SELECT checksum FROM gaia_m0.schema_migrations")
    ).rows[0].checksum;
    const restored = await restore({
      container,
      user: "gaia_migrator",
      file: saved.file,
      keyFile,
    });
    restoredDatabase = restored.database;
    const result = execFileSync(
      "docker",
      [
        "exec",
        container,
        "psql",
        "-U",
        "gaia_migrator",
        "-d",
        restoredDatabase,
        "-Atqc",
        "SELECT checksum FROM gaia_m0.schema_migrations",
      ],
      { encoding: "utf8" }
    );
    assert.equal(result.trim(), originalChecksum);
    const before = (
      await owner.query("SELECT count(*)::int AS n FROM pg_database")
    ).rows[0].n;
    const data = await readFile(saved.file);
    data[data.length - 1] = (data[data.length - 1] ?? 0) ^ 1;
    await writeFile(saved.file, data);
    await assert.rejects(
      restore({ container, user: "gaia_migrator", file: saved.file, keyFile }),
      /CHECKSUM/
    );
    assert.equal(
      (await owner.query("SELECT count(*)::int AS n FROM pg_database")).rows[0]
        .n,
      before
    );
    assert.equal(
      (await owner.query("SELECT checksum FROM gaia_m0.schema_migrations"))
        .rows[0].checksum,
      originalChecksum
    );
  } finally {
    if (restoredDatabase)
      await owner.query(`DROP DATABASE ${restoredDatabase}`);
    await rm(dir, { recursive: true });
  }
});
test("missing mandatory config exits compiled process before opening HTTP", async () => {
  const { spawn } = await import("node:child_process");
  const child = spawn(process.execPath, ["server/dist/entrypoints/api.js"], {
    env: { ...process.env, DATABASE_URL: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const parts: Buffer[] = [];
  child.stdout.on("data", part => parts.push(part));
  const [code] = await once(child, "exit");
  assert.equal(code, 1);
  assert(Buffer.concat(parts).toString().includes("bootstrap_failed"));
});
