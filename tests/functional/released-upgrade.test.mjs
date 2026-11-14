import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import pg from "pg";
import { legacyInstallation } from "./native-fixture.mjs";
import { nativeSecurity } from "../../desktop/security.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import {
  portableRecovery,
  decryptPortable,
} from "../../desktop/portable-backup.mjs";
import { Vault } from "../../server/dist/adapters/security/vault.js";
import { hashPassword } from "../../server/dist/adapters/security/passwords.js";
import { createProduct } from "../../server/dist/bootstrap/product.js";

test(
  "the released1.3.1 LF ledger upgrades15→17 with encrypted backup and preserves owner login and campaign data",
  { timeout: 120000 },
  async () => {
    const native = await legacyInstallation(),
      security = await nativeSecurity(
        native.dataRoot,
        native.secretStore,
        false
      ),
      originalCwd = process.cwd(),
      admin = new pg.Pool({ connectionString: native.adminUrl });
    let product, app;
    try {
      const release = JSON.parse(
          await readFile(
            "tests/fixtures/released-1.3.1-migrations.json",
            "utf8"
          )
        ),
        oldRoot = join(native.root, "released131-source");
      await mkdir(join(oldRoot, "db", "migrations"), { recursive: true });
      for (const m of release.migrations) {
        const bytes = await readFile("db/migrations/" + m.file);
        assert.equal(
          createHash("sha256").update(bytes).digest("hex"),
          m.sha256
        );
        await writeFile(join(oldRoot, "db", "migrations", m.file), bytes);
      }
      await writeFile(
        join(oldRoot, "db", "migrations", "manifest.json"),
        JSON.stringify(
          release.migrations.map(({ version, file }) => ({ version, file }))
        )
      );
      // Only this test process temporarily uses a frozen15-file source tree; the application checkout is untouched.
      try {
        process.chdir(oldRoot);
        const old = await migrateAll(
          native.adminUrl,
          native.credentials.app,
          security.authPassword,
          async () => {}
        );
        assert.equal(old.version, "0015");
      } finally {
        process.chdir(originalCwd);
      }
      const oldLedger = (
        await admin.query(
          "SELECT version,checksum FROM gaia_m0.schema_migrations ORDER BY version"
        )
      ).rows;
      assert.deepEqual(
        oldLedger,
        release.migrations.map(m => ({
          version: m.version,
          checksum: m.sha256,
        }))
      );
      const user = randomUUID(),
        workspace = randomUUID(),
        campaign = randomUUID(),
        password = "A-released131-owner-password-2026!",
        vault = new Vault(security);
      await admin.query(
        "INSERT INTO gaia_identity.users(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
        [
          user,
          "released-owner@example.invalid",
          "Released Owner",
          await hashPassword(password),
        ]
      );
      await admin.query(
        "INSERT INTO gaia_identity.installation(id,bootstrap_hash,owner_user_id,consumed_at) VALUES(1,$1,$2,clock_timestamp())",
        [vault.hash("bootstrap", security.bootstrapToken), user]
      );
      await admin.query(
        "INSERT INTO gaia_business.workspaces(id,created_by,name) VALUES($1,$2,$3)",
        [workspace, user, "Released Workspace"]
      );
      await admin.query(
        "INSERT INTO gaia_business.memberships(workspace_id,user_id,role) VALUES($1,$2,'owner')",
        [workspace, user]
      );
      await admin.query(
        "INSERT INTO gaia_business.campaigns(workspace_id,id,name,objective,channel,budget_minor,currency,audience,notes,created_by) VALUES($1,$2,'Preserved1.3.1 campaign','traffic','undecided',12345,'BRL','Fixture audience','Existing notes',$3)",
        [workspace, campaign, user]
      );
      const recovery = portableRecovery({
          connectionString: native.adminUrl,
          root: native.dataRoot,
          profileRoot: native.dataRoot,
          security,
          secretStore: native.secretStore,
          appPassword: native.credentials.app,
        }),
        passphrase = "A-released131-upgrade-backup-password-2026!";
      let backup;
      const upgraded = await migrateAll(
        native.adminUrl,
        native.credentials.app,
        security.authPassword,
        async ({ from, to }) => {
          assert.equal(from, "0015");
          assert.equal(to, "0017");
          backup = await recovery.export(passphrase);
        }
      );
      assert.equal(upgraded.version, "0017");
      assert(backup);
      const decoded = await decryptPortable(backup, passphrase);
      assert.equal(decoded.ledger.at(-1).version, "0015");
      assert.equal(decoded.data["gaia_business.campaigns"][0].id, campaign);
      assert.deepEqual(
        (
          await admin.query(
            "SELECT version,checksum FROM gaia_m0.schema_migrations WHERE version<='0015' ORDER BY version"
          )
        ).rows,
        oldLedger
      );
      const authUrl = new URL(native.adminUrl);
      authUrl.username = "gaia_auth";
      authUrl.password = security.authPassword;
      app = new pg.Pool({ connectionString: native.appUrl });
      product = await createProduct(
        app,
        authUrl.href,
        security,
        undefined,
        join(native.dataRoot, "media")
      );
      await product.nativeWorker.stop();
      await product.inventoryWorker.stop();
      await product.worker.stop();
      const login = await product.auth.login(
          "released-owner@example.invalid",
          password,
          "local"
        ),
        actor = await product.auth.authenticate(login.body.accessToken);
      assert.equal(actor.userId, user);
      assert.equal(await product.auth.needsBootstrap(), false);
      const list = await product.store.run(actor, workspace, "read", t =>
        product.campaigns.list(t)
      );
      assert.equal(list.items.length, 1);
      assert.equal(list.items[0].id, campaign);
      assert.equal(list.items[0].budgetMinor, "12345");
      assert.equal(list.items[0].notes, "Existing notes");
      assert(
        (await product.billing.snapshot(actor, workspace)).publishingAllowed
      );
    } finally {
      process.chdir(originalCwd);
      await product?.close();
      await app?.end();
      await admin.end();
      await native.cleanup();
    }
  }
);
