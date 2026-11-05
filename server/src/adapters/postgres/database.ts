import pg from "pg";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Config } from "../../bootstrap/config.js";

export const SCHEMA_VERSION = "0001";
export const migrationChecksum = () =>
  createHash("sha256")
    .update(readFileSync(resolve("db/migrations/0001_foundation.sql")))
    .digest("hex");
export interface Readiness {
  status: "ready";
  schema_version: "0001";
  database: "connected";
  queue_schema_version: number;
}
export interface DatabasePort {
  readiness(): Promise<Readiness>;
  close(): Promise<void>;
}

/** Local M0 database access. Never reads or modifies legacy business tables. */
export function createDatabase(config: Config) {
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: config.poolMax,
    connectionTimeoutMillis: config.dbTimeoutMs,
    query_timeout: config.dbTimeoutMs,
    statement_timeout: config.dbTimeoutMs,
    ssl: false,
  });
  pool.on("error", () => {
    /* Health checks report unavailable without logging connection errors. */
  });
  return {
    pool,
    async readiness(): Promise<Readiness> {
      const result = await pool.query<{
        version: string;
        checksum: string;
        queue_schema_version: number;
      }>(
        "SELECT version, checksum, queue_schema_version FROM gaia_m0.schema_migrations ORDER BY version"
      );
      if (
        result.rows.length !== 1 ||
        result.rows[0]?.version !== SCHEMA_VERSION ||
        result.rows[0]?.checksum !== migrationChecksum()
      )
        throw new Error("SCHEMA_INCOMPATIBLE");
      const queue = await pool.query<{ version: number }>(
        "SELECT version FROM pgboss.version"
      );
      const version = Number(queue.rows[0]?.version);
      if (
        !Number.isInteger(version) ||
        version < 1 ||
        version !== result.rows[0]?.queue_schema_version ||
        queue.rows.length !== 1
      )
        throw new Error("QUEUE_SCHEMA_INCOMPATIBLE");
      return {
        status: "ready",
        schema_version: SCHEMA_VERSION,
        database: "connected",
        queue_schema_version: version,
      };
    },
    close: () => pool.end(),
  };
}
