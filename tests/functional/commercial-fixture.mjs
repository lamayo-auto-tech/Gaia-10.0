import { join } from "node:path";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { legacyInstallation } from "./native-fixture.mjs";
import { nativeSecurity } from "../../desktop/security.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import { createProduct } from "../../server/dist/bootstrap/product.js";
// pg-pool can resolve end() after removing an idle client from its list,
// before that client's socket has actually emitted its close/remove event.
// Do not stop the disposable PostgreSQL server until those sockets are closed.
async function drainPool(pool) {
  let remaining = pool.totalCount;
  if (remaining === 0) return pool.end();
  let drained;
  const closed = new Promise(resolve => {
    drained = resolve;
  });
  const removed = () => {
    if (--remaining === 0) drained();
  };
  pool.on("remove", removed);
  try {
    await pool.end();
    await closed;
  } finally {
    pool.off("remove", removed);
  }
}
export async function commercialFixture(transport, billingOptions = {}) {
  const native = await legacyInstallation(),
    security = await nativeSecurity(native.dataRoot, native.secretStore, false);
  await migrateAll(
    native.adminUrl,
    native.credentials.app,
    security.authPassword,
    async () => {}
  );
  const authUrl = new URL(native.adminUrl);
  authUrl.username = "gaia_auth";
  authUrl.password = security.authPassword;
  const app = new pg.Pool({ connectionString: native.appUrl, max: 4 }),
    admin = new pg.Pool({ connectionString: native.adminUrl, max: 2 });
  const product = await createProduct(
    app,
    authUrl.href,
    security,
    transport,
    join(native.dataRoot, "media"),
    undefined,
    false,
    billingOptions
  );
  await product.nativeWorker.stop();
  await product.inventoryWorker.stop();
  await product.worker.stop();
  await product.billing.stop();
  const password = "A-commercial-isolated-password-2026!",
    registration = await product.auth.register(
      {
        name: "Fixture Owner",
        email: "fixture@example.invalid",
        password,
        workspaceName: "Fixture Workspace",
      },
      randomUUID(),
      security.bootstrapToken,
      "local"
    ),
    login = await product.auth.login(
      "fixture@example.invalid",
      password,
      "local"
    ),
    actor = await product.auth.authenticate(login.body.accessToken),
    workspace = registration.workspaceId;
  return {
    native,
    security,
    app,
    admin,
    product,
    password,
    actor,
    workspace,
    login,
    async close() {
      await product.close();
      await drainPool(app);
      await drainPool(admin);
      await native.cleanup();
    },
  };
}
