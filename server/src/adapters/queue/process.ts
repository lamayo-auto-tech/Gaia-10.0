import { PgBoss } from "pg-boss";
import { hostname } from "node:os";
import { loadConfig, type Config } from "../../bootstrap/config.js";
import { installShutdown } from "../../bootstrap/shutdown.js";
import { createDatabase } from "../postgres/database.js";
import { log } from "../observability/logger.js";

/** Run real queue connectivity and process monitoring, without business handlers in M0. */
export async function startProcess(
  role: "worker" | "scheduler",
  config: Config = loadConfig(),
  currentSchema = false
) {
  const db = createDatabase(config, currentSchema);
  const boss = new PgBoss({
    connectionString: config.databaseUrl,
    schema: "pgboss",
    migrate: false,
    createSchema: false,
    supervise: false,
    schedule: false,
    max: 2,
    connectionTimeoutMillis: config.dbTimeoutMs,
  });
  boss.on("error", () => log("queue_error", { role }, "error"));
  try {
    await db.readiness();
    await boss.start();
  } catch {
    await boss.stop().catch(() => {});
    await db.close();
    throw new Error("QUEUE_BOOTSTRAP_FAILED");
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopping = false;
  let current: Promise<void> = Promise.resolve();
  const heartbeat = async () => {
    try {
      await db.pool.query(
        "INSERT INTO gaia_m0.process_heartbeats(role,instance,seen_at) VALUES($1,$2,now()) ON CONFLICT(role,instance) DO UPDATE SET seen_at=EXCLUDED.seen_at",
        [role, hostname()]
      );
    } catch {
      log("heartbeat_failed", { role }, "error");
    }
    if (!stopping)
      timer = setTimeout(() => {
        current = heartbeat();
      }, 10000);
  };
  current = heartbeat();
  await current;
  log("process_started", { role });
  return async () => {
    stopping = true;
    clearTimeout(timer);
    await current;
    await db.pool
      .query(
        "DELETE FROM gaia_m0.process_heartbeats WHERE role=$1 AND instance=$2",
        [role, hostname()]
      )
      .catch(() => {});
    await boss.stop();
    await db.close();
  };
}

export async function runProcess(role: "worker" | "scheduler") {
  const config = loadConfig();
  const stop = await startProcess(role, config);
  installShutdown(stop, config.shutdownMs);
}
