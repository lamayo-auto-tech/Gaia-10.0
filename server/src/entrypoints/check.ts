import { loadConfig } from "../bootstrap/config.js";
import { createDatabase } from "../adapters/postgres/database.js";
import { hostname } from "node:os";

const db = createDatabase(loadConfig());
try {
  await db.readiness();
  const result = await db.pool.query(
    "SELECT 1 FROM gaia_m0.process_heartbeats WHERE role=$1 AND instance=$2 AND seen_at > now() - interval '40 seconds'",
    [process.argv[2], hostname()]
  );
  if (result.rowCount !== 1) process.exitCode = 1;
} catch {
  process.exitCode = 1;
} finally {
  await db.close();
}
