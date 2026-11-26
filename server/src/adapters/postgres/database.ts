import pg from "pg";
import { migrations } from "../../bootstrap/migrations.js";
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
  schema_version:
    | "0001"
    | "0005"
    | "0006"
    | "0007"
    | "0008"
    | "0009"
    | "0010"
    | "0011"
    | "0012"
    | "0013"
    | "0014"
    | "0015"
    | "0016"
    | "0017"
    | "0018";
  database: "connected";
  queue_schema_version: number;
}
export interface DatabasePort {
  readiness(): Promise<Readiness>;
  close(): Promise<void>;
}

/** Local M0 database access. Never reads or modifies legacy business tables. */
export function createDatabase(
  config: Config,
  current = false,
  ssl: false | { ca: string; rejectUnauthorized: true } = false
) {
  const expected = current
    ? migrations()
    : [{ version: SCHEMA_VERSION, checksum: migrationChecksum() }];
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: config.poolMax,
    connectionTimeoutMillis: config.dbTimeoutMs,
    query_timeout: config.dbTimeoutMs,
    statement_timeout: config.dbTimeoutMs,
    ssl,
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
        result.rows.length !== expected.length ||
        result.rows.some(
          (r, i) =>
            r.version !== expected[i]?.version ||
            r.checksum !== expected[i]?.checksum
        )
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
        schema_version: expected.at(-1)!.version as Readiness["schema_version"],
        database: "connected",
        queue_schema_version: version,
      };
    },
    close: () => pool.end(),
  };
}
