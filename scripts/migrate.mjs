import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import pg from "pg";
import { getConstructionPlans } from "pg-boss";

/** Apply M0 only to a blank database or a recognized, unchanged M0 installation. */
export async function migrate(connectionString, appPassword) {
  if (
    !connectionString ||
    !appPassword ||
    appPassword.length < 32 ||
    appPassword.length > 256
  )
    throw new Error("MIGRATION_CONFIGURATION_REQUIRED");
  try {
    const url = new URL(connectionString);
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !["localhost", "127.0.0.1", "postgres", "[::1]"].includes(url.hostname) ||
      url.search
    )
      throw new Error();
  } catch {
    throw new Error("MIGRATION_DATABASE_URL_INVALID");
  }
  const pool = new pg.Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
    query_timeout: 30000,
  });
  const sql = await readFile(
    new URL("../db/migrations/0001_foundation.sql", import.meta.url),
    "utf8"
  );
  const checksum = createHash("sha256").update(sql).digest("hex");
  const client = await pool.connect().catch(async error => {
    await pool.end();
    throw error;
  });
  let locked = false;
  try {
    await client.query("SELECT pg_advisory_lock(7480174009914)");
    locked = true;
    const foreign = await client.query(
      "SELECT 1 FROM pg_tables WHERE schemaname NOT IN ('pgboss','gaia_m0','information_schema') AND schemaname NOT LIKE 'pg_%' LIMIT 1"
    );
    if (foreign.rowCount)
      throw new Error("LEGACY_DATABASE_REQUIRES_ADOPTION_PLAN");
    const ledger = await client.query(
      "SELECT to_regclass('gaia_m0.schema_migrations') AS name"
    );
    if (ledger.rows[0].name) {
      const entries = await client.query(
        "SELECT version,checksum,queue_schema_version FROM gaia_m0.schema_migrations ORDER BY version"
      );
      const queue = await client.query("SELECT version FROM pgboss.version");
      if (
        entries.rowCount !== 1 ||
        entries.rows[0].version !== "0001" ||
        entries.rows[0].checksum !== checksum ||
        entries.rows[0].queue_schema_version !== queue.rows[0]?.version
      )
        throw new Error("MIGRATION_DRIFT");
      return { version: "0001", applied: false };
    }
    const unknown = await client.query(
      "SELECT 1 FROM pg_namespace WHERE nspname='gaia_m0'"
    );
    if (unknown.rowCount) throw new Error("UNRECOGNIZED_FOUNDATION_SCHEMA");
    const existingQueue = await client.query(
      "SELECT 1 FROM pg_namespace WHERE nspname='pgboss'"
    );
    if (existingQueue.rowCount) throw new Error("UNRECOGNIZED_QUEUE_SCHEMA");
    await client.query("SELECT set_config('gaia.app_password',$1,false)", [
      appPassword,
    ]);
    await client.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='gaia_owner') THEN CREATE ROLE gaia_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS; END IF;
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='gaia_app') THEN EXECUTE format('CREATE ROLE gaia_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',current_setting('gaia.app_password')); END IF;
    END $$`);
    const role = await client.query(
      "SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname='gaia_app'"
    );
    if (Object.values(role.rows[0]).some(Boolean))
      throw new Error("APPLICATION_ROLE_UNSAFE");
    await client.query(getConstructionPlans("pgboss"));
    const queue = await client.query("SELECT version FROM pgboss.version");
    const queueVersion = queue.rows[0]?.version;
    if (!Number.isInteger(queueVersion))
      throw new Error("QUEUE_SCHEMA_INVALID");
    await client.query("BEGIN");
    await client.query(sql);
    await client.query(
      "INSERT INTO gaia_m0.schema_migrations(version,checksum,queue_schema_version) VALUES($1,$2,$3)",
      ["0001", checksum, queueVersion]
    );
    await client.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
    await client.query(
      "GRANT USAGE ON SCHEMA pgboss TO gaia_app; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA pgboss TO gaia_app; GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA pgboss TO gaia_app"
    );
    await client.query(
      "ALTER DEFAULT PRIVILEGES FOR ROLE gaia_migrator IN SCHEMA pgboss GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO gaia_app; ALTER DEFAULT PRIVILEGES FOR ROLE gaia_migrator IN SCHEMA pgboss GRANT USAGE,SELECT ON SEQUENCES TO gaia_app"
    );
    await client.query("COMMIT");
    return { version: "0001", applied: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    if (locked)
      await client
        .query("SELECT pg_advisory_unlock(7480174009914)")
        .catch(() => {});
    client.release();
    await pool.end();
  }
}

if (
  process.argv[1] &&
  import.meta.url === new URL(process.argv[1], "file://").href
) {
  try {
    console.log(
      JSON.stringify(
        await migrate(
          process.env.MIGRATION_DATABASE_URL,
          process.env.GAIA_APP_PASSWORD
        )
      )
    );
  } catch (error) {
    const known = new Set([
      "MIGRATION_CONFIGURATION_REQUIRED",
      "MIGRATION_DATABASE_URL_INVALID",
      "LEGACY_DATABASE_REQUIRES_ADOPTION_PLAN",
      "MIGRATION_DRIFT",
      "UNRECOGNIZED_FOUNDATION_SCHEMA",
      "UNRECOGNIZED_QUEUE_SCHEMA",
      "APPLICATION_ROLE_UNSAFE",
      "QUEUE_SCHEMA_INVALID",
    ]);
    console.error(
      JSON.stringify({
        code:
          error instanceof Error && known.has(error.message)
            ? error.message
            : "MIGRATION_FAILED",
        database_code:
          typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)
            ? error.code
            : undefined,
      })
    );
    process.exitCode = 1;
  }
}
