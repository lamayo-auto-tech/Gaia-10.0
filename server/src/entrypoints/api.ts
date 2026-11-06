import { loadConfig } from "../bootstrap/config.js";
import { createDatabase } from "../adapters/postgres/database.js";
import { createApp } from "../http/app.js";
import { installShutdown } from "../bootstrap/shutdown.js";
import { log } from "../adapters/observability/logger.js";

async function main() {
  const config = loadConfig();
  const db = createDatabase(config);
  try {
    await db.readiness();
  } catch {
    await db.close();
    throw new Error("BOOTSTRAP_DEPENDENCY_UNAVAILABLE");
  }
  const server = createApp(db).listen(config.port, "0.0.0.0", () =>
    log("api_started", { port: config.port })
  );
  server.requestTimeout = 10000;
  server.headersTimeout = 5000;
  server.on("error", () => {
    log("listen_failed", {}, "error");
    void db.close();
    process.exitCode = 1;
  });
  installShutdown(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close(error => (error ? reject(error) : resolve()))
    );
    await db.close();
  }, config.shutdownMs);
}
main().catch((error: unknown) => {
  const code =
    error instanceof Error &&
    /^(CONFIG_|BOOTSTRAP_)[A-Z_]+$/.test(error.message)
      ? error.message
      : "BOOTSTRAP_FAILED";
  log("bootstrap_failed", { code }, "error");
  process.exitCode = 1;
});
