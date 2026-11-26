import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { fixture } from "./native-execution-fixture.mjs";
import {
  portableRecovery,
  decryptPortable,
  encryptPortable,
} from "../../desktop/portable-backup.mjs";
import { stripNative, stripBilling } from "./inventory-fixture.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import { dropNativeSql } from "./inventory-fixture.mjs";

test(
  "native restore preserves ACKs and reservations, revokes reviews, cancels queued and quarantines running; exact prefix14 upgrades safely",
  { timeout: 120000 },
  async () => {
    const f = await fixture({ timeoutOnWrite: 2 });
    try {
      const queue = async d => f.approve(d, await f.review(d));
      const a = await f.create(),
        pending = await f.review(a),
        queued = await queue(a);
      const b = await f.create(),
        running = await queue(b);
      await f.admin.query(
        "UPDATE gaia_business.native_jobs SET state='running',lease_token=$2,lease_until=clock_timestamp()+interval '1 minute' WHERE id=$1",
        [running.id, randomUUID()]
      );
      await f.admin.query(
        "INSERT INTO gaia_business.native_steps(workspace_id,job_id,key,request_hash,intent,state) VALUES($1,$2,'sending','hash','{}','sending')",
        [f.workspace, running.id]
      );
      const c = await f.create(),
        uncertain = await queue(c);
      await f.product.nativeExecution.tick();
      const original = await f.admin.query(
        "SELECT state FROM gaia_business.native_jobs WHERE id=$1",
        [queued.id]
      );
      // A known ACK remains evidence even if a later write has timed out.
      const source = await f.admin.query(
        "SELECT count(*)::int n FROM gaia_business.native_steps WHERE receipt IS NOT NULL"
      );
      assert.ok(source.rows[0].n > 0);
      const password = "Native-recovery-isolated-test-password-2026!";
      const recovery = root =>
        portableRecovery({
          connectionString: f.native.adminUrl,
          root,
          profileRoot: f.native.dataRoot,
          security: f.security,
          secretStore: f.native.secretStore,
          appPassword: f.native.credentials.app,
        });
      const bytes = await recovery(f.native.dataRoot).export(password);
      const payload = await decryptPortable(bytes, password);
      assert.equal(payload.ledger.at(-1).version, "0018");
      const inspect = async (bytes, label, expected) => {
        const root = join(f.native.root, label);
        await recovery(root).restore(bytes, password);
        const profile = JSON.parse(
          await readFile(join(root, "active-profile.json"), "utf8")
        );
        const url = new URL(f.native.adminUrl);
        url.pathname = "/" + profile.database;
        const db = new pg.Pool({ connectionString: url.href });
        try {
          assert.equal(
            (
              await db.query(
                "SELECT count(*)::int n FROM gaia_business.native_destinations"
              )
            ).rows[0].n,
            expected
          );
          if (expected) {
            const states = (
              await db.query("SELECT id,state FROM gaia_business.native_jobs")
            ).rows;
            assert.equal(
              states.find(j => j.id === queued.id).state,
              original.rows[0].state === "queued" ? "cancelled" : "uncertain"
            );
            assert.equal(
              states.find(j => j.id === running.id).state,
              "uncertain"
            );
            assert.equal(
              states.find(j => j.id === uncertain.id).state,
              "cancelled"
            );
            assert.ok(
              (
                await db.query(
                  "SELECT consumed_at FROM gaia_business.native_reviews WHERE id=$1",
                  [pending.approvalId]
                )
              ).rows[0].consumed_at
            );
            assert.equal(
              (
                await db.query(
                  "SELECT count(*)::int n FROM gaia_business.native_steps WHERE state='sending'"
                )
              ).rows[0].n,
              0
            );
            assert.equal(
              (
                await db.query(
                  "SELECT count(*)::int n FROM gaia_business.native_steps WHERE receipt IS NOT NULL"
                )
              ).rows[0].n,
              source.rows[0].n
            );
            assert.ok(
              (
                await db.query(
                  "SELECT reservation_minor FROM gaia_business.native_jobs WHERE id=$1",
                  [running.id]
                )
              ).rows[0].reservation_minor !== "0"
            );
          }
        } finally {
          await db.end();
        }
      };
      assert.equal(Object.hasOwn(payload.data, "gaia_identity.password_recovery"), false);
      await inspect(bytes, "native-current-restore", 3);
      const prefix17 = structuredClone(payload);
      prefix17.ledger = prefix17.ledger.slice(0, 17);
      await inspect(await encryptPortable(prefix17, password), "native-prefix17-restore", 3);
      const drifted = structuredClone(prefix17);
      drifted.ledger[16].checksum = "0".repeat(64);
      await assert.rejects(
        recovery(join(f.native.root, "native-prefix17-drift")).restore(
          await encryptPortable(drifted, password), password
        ), /DESKTOP_PORTABLE_BACKUP_INVALID/
      );
      const prefix16 = structuredClone(payload);
      prefix16.ledger = prefix16.ledger.slice(0, 16);
      stripBilling(prefix16.data);
      await inspect(
        await encryptPortable(prefix16, password),
        "native-prefix16-restore",
        3
      );
      const prefix15 = structuredClone(payload);
      prefix15.ledger = prefix15.ledger.slice(0, 15);
      stripBilling(prefix15.data);
      for (const job of prefix15.data["gaia_business.native_jobs"]) {
        delete job.available_at;
        delete job.report_deadline_at;
        delete job.report_polls;
        delete job.report_failures;
      }
      await inspect(
        await encryptPortable(prefix15, password),
        "native-prefix15-restore",
        3
      );
      payload.ledger = payload.ledger.slice(0, 14);
      stripNative(payload.data);
      await inspect(
        await encryptPortable(payload, password),
        "native-prefix14-restore",
        0
      );
      const corrupt = await decryptPortable(bytes, password);
      corrupt.data["gaia_business.native_reviews"][0].envelope = {};
      await assert.rejects(
        recovery(join(f.native.root, "native-corrupt")).restore(
          await encryptPortable(corrupt, password),
          password
        )
      );
      assert.equal(
        (
          await f.admin.query(
            "SELECT count(*)::int n FROM gaia_business.native_destinations"
          )
        ).rows[0].n,
        3
      );
      await f.admin.query(
        dropNativeSql +
          "DELETE FROM gaia_m0.schema_migrations WHERE version IN ('0015','0016','0017','0018')"
      );
      await migrateAll(
        f.native.adminUrl,
        f.native.credentials.app,
        f.security.authPassword,
        async () => {}
      );
      assert.equal(
        (
          await f.admin.query(
            "SELECT count(*)::int n FROM gaia_business.native_destinations"
          )
        ).rows[0].n,
        0
      );
    } finally {
      await f.close();
    }
  }
);
