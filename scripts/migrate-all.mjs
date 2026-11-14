import pg from "pg";
import { migrate } from "./migrate.mjs";
import { migrations } from "../server/dist/bootstrap/migrations.js";
import { migrationDatabase } from "./migration-database.mjs";
import { configureCloudPrivileges } from "./cloud-privileges.mjs";

/** Additive, checksum-validated upgrades; caller must protect pre-existing data. */
export async function migrateAll(
  connectionString,
  appPassword,
  authPassword,
  beforeUpgrade,
  cloud
) {
  const database = migrationDatabase(connectionString, cloud);
  if (!/^[a-f0-9]{64}$/.test(authPassword))
    throw new Error("MIGRATION_CONFIGURATION_INVALID");
  const pool = new pg.Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
    query_timeout: 30000,
    ...database,
  });
  let client;
  try {
    client = await pool.connect();
    await client.query("SELECT pg_advisory_lock(7480174009915)");
    const expected = migrations();
    const ledger = await client.query(
      "SELECT to_regclass('gaia_m0.schema_migrations') AS name"
    );
    if (!ledger.rows[0].name) {
      await migrate(connectionString, appPassword, cloud);
    }
    const unknown = await client.query(
      "SELECT 1 FROM pg_tables WHERE schemaname NOT IN ('gaia_m0','pgboss','gaia_identity','gaia_business','information_schema') AND schemaname NOT LIKE 'pg_%' LIMIT 1"
    );
    if (unknown.rowCount)
      throw new Error("LEGACY_DATABASE_REQUIRES_ADOPTION_PLAN");
    const rows = (
      await client.query(
        "SELECT version,checksum,queue_schema_version FROM gaia_m0.schema_migrations ORDER BY version"
      )
    ).rows;
    const queue = (await client.query("SELECT version FROM pgboss.version"))
      .rows;
    if (
      queue.length !== 1 ||
      rows.length > expected.length ||
      rows.some(
        (row, i) =>
          row.version !== expected[i]?.version ||
          row.checksum !== expected[i]?.checksum ||
          row.queue_schema_version !== queue[0].version
      )
    )
      throw new Error("MIGRATION_DRIFT");
    if (rows.length === expected.length) {
      if (cloud) await configureCloudPrivileges(client);
      return { version: expected.at(-1).version, applied: false };
    }
    if (
      rows.length === 1 &&
      (
        await client.query(
          "SELECT 1 FROM pg_namespace WHERE nspname IN ('gaia_identity','gaia_business')"
        )
      ).rowCount
    )
      throw new Error("UNRECOGNIZED_BUSINESS_SCHEMA");
    if (!beforeUpgrade) throw new Error("MIGRATION_BACKUP_REQUIRED");
    await beforeUpgrade({
      from: rows.at(-1).version,
      to: expected.at(-1).version,
    });
    if (cloud) await client.query("GRANT gaia_owner TO gaia_migrator");
    await client.query("SELECT set_config('gaia.auth_password',$1,false)", [
      authPassword,
    ]);
    await client.query(`DO $$ BEGIN
      IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='gaia_auth') THEN
        EXECUTE format('CREATE ROLE gaia_auth LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',current_setting('gaia.auth_password'));
      END IF;
    END $$`);
    const flags = (
      await client.query(
        "SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolinherit FROM pg_roles WHERE rolname='gaia_auth'"
      )
    ).rows[0];
    if (!flags || Object.values(flags).some(Boolean))
      throw new Error("AUTHENTICATION_ROLE_UNSAFE");
    await client.query("GRANT gaia_app TO gaia_auth");
    await client.query("BEGIN");
    try {
      for (const migration of expected.slice(rows.length)) {
        await client.query(migration.sql);
        await client.query(
          "INSERT INTO gaia_m0.schema_migrations(version,checksum,queue_schema_version) VALUES($1,$2,$3)",
          [migration.version, migration.checksum, queue[0].version]
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    if (cloud) await configureCloudPrivileges(client);
    return { version: expected.at(-1).version, applied: true };
  } finally {
    if (client) {
      await client
        .query("SELECT pg_advisory_unlock(7480174009915)")
        .catch(() => {});
      client.release();
    }
    await pool.end();
  }
}
