import { loadCloudConfig } from "../bootstrap/cloud.js";
import { createProduct } from "../bootstrap/product.js";
import { createDatabase } from "../adapters/postgres/database.js";
import { createApp } from "../http/app.js";
import { installShutdown } from "../bootstrap/shutdown.js";
import { log } from "../adapters/observability/logger.js";
import { loadBillingConfig } from "../bootstrap/billing.js";

async function main() {
  const cloud = loadCloudConfig(),
    db = createDatabase(cloud.config, true, cloud.ssl);
  let product: Awaited<ReturnType<typeof createProduct>>;
  try {
    await db.readiness();
    product = await createProduct(
      db.pool,
      cloud.authUrl,
      cloud.security,
      undefined,
      cloud.mediaRoot,
      undefined,
      cloud.ssl,
      { required: true, config: loadBillingConfig() }
    );
  } catch {
    await db.close();
    throw new Error("BOOTSTRAP_DEPENDENCY_UNAVAILABLE");
  }
  const close = async () => {
    await product.close();
    await db.close();
  };
  const server = createApp(
    db,
    {
      staticDirectory: cloud.staticDirectory,
      web: { publicOrigin: cloud.origin, originToken: cloud.originToken },
    },
    product
  ).listen(cloud.config.port, "0.0.0.0", () =>
    log("api_started", { port: cloud.config.port })
  );
  server.requestTimeout = 70000;
  server.headersTimeout = 10000;
  server.on("error", () => {
    log("listen_failed", {}, "error");
    void close().finally(() => {
      process.exitCode = 1;
    });
  });
  installShutdown(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close(error => (error ? reject(error) : resolve()))
    );
    await close();
  }, cloud.config.shutdownMs);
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
