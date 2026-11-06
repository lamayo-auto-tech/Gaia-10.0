import { join } from "node:path";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { legacyInstallation } from "./native-fixture.mjs";
import { nativeSecurity } from "../../desktop/security.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import { createProduct } from "../../server/dist/bootstrap/product.js";
export async function commercialFixture(transport) {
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
    join(native.dataRoot, "media")
  );
  await product.worker.stop();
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
      await app.end();
      await admin.end();
      await native.cleanup();
    },
  };
}
