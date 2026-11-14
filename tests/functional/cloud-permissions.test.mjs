import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { join } from "node:path";
import pg from "pg";
import { legacyInstallation } from "./native-fixture.mjs";
import { nativeSecurity } from "../../desktop/security.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import { configureCloudPrivileges } from "../../scripts/cloud-privileges.mjs";
import { createProduct } from "../../server/dist/bootstrap/product.js";

test(
  "non-superuser migration owner supports real registration, RLS isolation and durable native claims",
  { timeout: 90000 },
  async () => {
    const native = await legacyInstallation(),
      security = await nativeSecurity(
        native.dataRoot,
        native.secretStore,
        false
      );
    let root, migrator, app, product;
    try {
      root = new pg.Pool({ connectionString: native.adminUrl, max: 1 });
      const rootPassword = randomBytes(32).toString("hex");
      await root.query("SELECT set_config('gaia.fixture_password',$1,false)", [
        rootPassword,
      ]);
      await root.query(
        "DO $$ BEGIN EXECUTE format('CREATE ROLE fixture_cloud_admin LOGIN SUPERUSER PASSWORD %L',current_setting('gaia.fixture_password')); END $$"
      );
      const rootUrl = new URL(native.adminUrl);
      rootUrl.username = "fixture_cloud_admin";
      rootUrl.password = rootPassword;
      await root.end();
      root = new pg.Pool({ connectionString: rootUrl.href, max: 1 });
      // Emulate the relevant RDS constraints without claiming an actual RDS deployment.
      await root.query(
        "ALTER ROLE gaia_migrator NOSUPERUSER NOBYPASSRLS CREATEROLE CREATEDB"
      );
      await root.query("GRANT gaia_owner TO gaia_migrator");
      const adminUrl = new URL(native.adminUrl);
      adminUrl.pathname = "/gaia_cloud_fixture";
      const provision = new pg.Pool({
        connectionString: native.adminUrl,
        max: 1,
      });
      try {
        await provision.query("CREATE DATABASE gaia_cloud_fixture");
      } finally {
        await provision.end();
      }
      await migrateAll(
        adminUrl.href,
        native.credentials.app,
        security.authPassword,
        async () => {}
      );
      migrator = new pg.Pool({ connectionString: adminUrl.href, max: 1 });
      const client = await migrator.connect();
      try {
        await configureCloudPrivileges(client);
        await configureCloudPrivileges(client);
      } finally {
        client.release();
      }
      const appUrl = new URL(adminUrl);
      appUrl.username = "gaia_app";
      appUrl.password = native.credentials.app;
      const authUrl = new URL(adminUrl);
      authUrl.username = "gaia_auth";
      authUrl.password = security.authPassword;
      app = new pg.Pool({ connectionString: appUrl.href, max: 2 });
      product = await createProduct(
        app,
        authUrl.href,
        security,
        async () => {
          assert.fail("No provider calls in cloud privilege test");
        },
        join(native.dataRoot, "media")
      );
      await product.nativeWorker.stop();
      await product.inventoryWorker.stop();
      await product.worker.stop();
      const owner = await product.auth.register(
        {
          name: "Cloud Fixture",
          email: "owner-cloud@example.invalid",
          password: "An-isolated-cloud-password-2026!",
          workspaceName: "Cloud fixture",
        },
        randomUUID(),
        security.bootstrapToken,
        "local"
      );
      const login = await product.auth.login(
          "owner-cloud@example.invalid",
          "An-isolated-cloud-password-2026!",
          "local"
        ),
        actor = await product.auth.authenticate(login.body.accessToken);
      await product.store.run(actor, owner.workspaceId, "owner", async t => {
        await product.campaigns.save(
          t,
          {
            name: "Real scoped cloud campaign",
            objective: "awareness",
            channel: "undecided",
            budgetMinor: "1000",
            currency: "BRL",
            audience: "Adult fixture",
            notes: "Fixture only",
            startsOn: null,
            endsOn: null,
          },
          randomUUID()
        );
        assert.equal((await product.campaigns.list(t)).items.length, 1);
      });
      assert.equal(
        (await app.query("SELECT count(*) AS n FROM gaia_business.campaigns"))
          .rows[0].n,
        "0"
      );
      for (const role of ["gaia_migrator", "gaia_owner"])
        await assert.rejects(
          app.query("SET ROLE " + role),
          e => e.code === "42501"
        );
      await assert.rejects(
        app.query("SELECT * FROM gaia_business.claim_native_job()"),
        e => e.code === "42501"
      );
      const auth = new pg.Pool({ connectionString: authUrl.href, max: 1 });
      try {
        assert.equal(
          (
            await auth.query(
              "SELECT count(*) AS n FROM gaia_business.claim_native_job()"
            )
          ).rows[0].n,
          "0"
        );
        for (const role of ["gaia_migrator", "gaia_owner"])
          await assert.rejects(
            auth.query("SET ROLE " + role),
            e => e.code === "42501"
          );
      } finally {
        await auth.end();
      }
      const policies = (
        await migrator.query(
          "SELECT roles::text[] AS roles FROM pg_policies WHERE policyname='gaia_cloud_migrator'"
        )
      ).rows;
      assert.ok(policies.length > 15);
      assert.ok(
        policies.every(
          p => p.roles.length === 1 && p.roles[0] === "gaia_migrator"
        )
      );
      await migrator.query(
        "ALTER POLICY gaia_cloud_migrator ON gaia_business.campaigns TO gaia_app"
      );
      const driftClient = await migrator.connect();
      try {
        await assert.rejects(
          configureCloudPrivileges(driftClient),
          /MIGRATION_CLOUD_POLICY_DRIFT/
        );
      } finally {
        driftClient.release();
      }
    } finally {
      await product?.close();
      await app?.end();
      await migrator?.end();
      await root?.end();
      await native.cleanup();
    }
  }
);
