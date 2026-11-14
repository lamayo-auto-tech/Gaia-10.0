import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { operationFixture } from "./operations-fixture.mjs";
import { conforms } from "../../server/dist/http/contracts.js";
import {
  portableRecovery,
  decryptPortable,
  encryptPortable,
} from "../../desktop/portable-backup.mjs";
import { stripOperations, dropOperationsSql } from "./inventory-fixture.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
const approve = (f, r, key = randomUUID()) =>
  f.run(t =>
    f.product.operations.approve(
      t,
      { approvalId: r.approvalId, confirmation: r.confirmation },
      key
    )
  );

test("parent review seals approvals, preserves mixed children and consumes once with idempotent replay", async () => {
  const f = await operationFixture();
  try {
    const a = await f.plan("Eligible"),
      b = await f.plan("Archived", "archived");
    const blocked = await f.run(t =>
      f.product.operations.review(t, { action: "pause", items: [b] })
    );
    assert.equal(blocked.canApprove, false);
    assert.equal(blocked.approvalId, null);
    assert.equal(
      (
        await f.admin.query(
          "SELECT count(*)::int n FROM gaia_business.ad_operation_reviews"
        )
      ).rows[0].n,
      0
    );
    const r = await f.run(t =>
      f.product.operations.review(t, { action: "pause", items: [a, b] })
    );
    assert(conforms("OperationReview", r));
    assert(r.canApprove);
    assert.deepEqual(
      r.items.map(i => i.status),
      ["ready", "blocked"]
    );
    assert.equal(r.items[1].code, "ACTION_NOT_ALLOWED");
    const row = (
      await f.admin.query(
        "SELECT * FROM gaia_business.ad_operation_reviews WHERE id=$1",
        [r.approvalId]
      )
    ).rows[0];
    assert(!JSON.stringify(row).includes(r.confirmation));
    assert(!JSON.stringify(row.envelope).includes("approvalId"));
    const key = randomUUID(),
      o = await approve(f, r, key);
    assert(conforms("UnifiedOperation", o));
    assert.equal(o.state, "running");
    assert.deepEqual(
      o.items.map(i => i.state),
      ["queued", "blocked"]
    );
    assert.deepEqual(await approve(f, r, key), o);
    await assert.rejects(approve(f, r), { code: "APPROVAL_EXPIRED" });
    assert.equal(
      (
        await f.admin.query(
          "SELECT count(*)::int n FROM gaia_business.marketing_jobs"
        )
      ).rows[0].n,
      1
    );
    assert(
      !JSON.stringify(await f.run(t => f.product.operations.list(t))).includes(
        r.confirmation
      )
    );
    const cancelKey = randomUUID(),
      cancelled = await f.run(t =>
        f.product.operations.cancel(t, o.id, cancelKey)
      );
    assert.equal(cancelled.items[0].state, "cancelled");
    assert.equal(cancelled.state, "partial");
    assert.deepEqual(
      await f.run(t => f.product.operations.cancel(t, o.id, cancelKey)),
      cancelled
    );
    assert.equal(f.calls(), 0);
  } finally {
    await f.close();
  }
});

test("parent confirmation revalidates versions, bindings, session, expiry and shared budget exposure", async () => {
  const f = await operationFixture();
  try {
    const a = await f.plan("Version changed"),
      b = await f.plan("Current");
    let r = await f.run(t =>
      f.product.operations.review(t, { action: "pause", items: [a, b] })
    );
    await assert.rejects(
      f.run(t =>
        f.product.operations.approve(
          t,
          { approvalId: r.approvalId, confirmation: "wrong" },
          randomUUID()
        )
      ),
      { code: "APPROVAL_EXPIRED" }
    );
    const otherLogin = await f.product.auth.login(
        "fixture@example.invalid",
        f.password,
        "local"
      ),
      other = await f.product.auth.authenticate(otherLogin.body.accessToken);
    await assert.rejects(
      f.product.store.run(other, f.workspace, "owner", t =>
        f.product.operations.approve(
          t,
          { approvalId: r.approvalId, confirmation: r.confirmation },
          randomUUID()
        )
      ),
      { code: "APPROVAL_EXPIRED" }
    );
    await f.admin.query(
      "UPDATE gaia_business.campaign_plans SET version=version+1 WHERE id=$1",
      [a.planId]
    );
    const o = await approve(f, r);
    assert.deepEqual(
      o.items.map(i => i.state),
      ["blocked", "queued"]
    );
    assert.equal(o.items[0].code, "CONFLICT");
    await f.run(t => f.product.operations.cancel(t, o.id, randomUUID()));
    r = await f.run(t =>
      f.product.operations.review(t, { action: "pause", items: [b] })
    );
    await f.admin.query(
      "UPDATE gaia_business.ad_operation_reviews SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",
      [r.approvalId]
    );
    await assert.rejects(approve(f, r), { code: "APPROVAL_EXPIRED" });
    r = await f.run(t =>
      f.product.operations.review(t, { action: "pause", items: [b] })
    );
    await f.admin.query(
      "UPDATE gaia_business.integrations SET version=version+1 WHERE id=$1",
      [f.connection.id]
    );
    assert.equal((await approve(f, r)).items[0].code, "CONFLICT");
    await f.admin.query(
      "UPDATE gaia_business.integrations SET version=version-1 WHERE id=$1",
      [f.connection.id]
    );
    const c = await f.plan("Resume one", "paused"),
      d = await f.plan("Resume two", "paused");
    // Existing 14k active plus two independent 7k reviews fit, combined 28k does not.
    const policy = await f.run(t => f.product.policies.get(t));
    const { canManageGlobal, globalKillSwitch, ...body } = policy;
    void canManageGlobal;
    void globalKillSwitch;
    await f.run(t =>
      f.product.policies.update(
        t,
        {
          ...body,
          workspaceDailyCapMinor: "25000",
          campaignDailyCapMinor: "25000",
        },
        randomUUID()
      )
    );
    r = await f.run(t =>
      f.product.operations.review(t, { action: "resume", items: [c, d] })
    );
    assert.deepEqual(
      r.items.map(i => i.status),
      ["ready", "ready"]
    );
    const limited = await approve(f, r);
    assert.deepEqual(
      limited.items.map(i => i.state),
      ["queued", "blocked"]
    );
    assert.equal(limited.items[1].code, "POLICY_BLOCKED");
    assert.equal(f.calls(), 0);
  } finally {
    await f.close();
  }
});

test("parent scope rejects foreign IDs and repeated plans; cancellation preserves started and uncertain jobs", async () => {
  const f = await operationFixture();
  try {
    const a = await f.plan("Started"),
      b = await f.plan("Uncertain"),
      c = await f.plan("Still queued");
    await assert.rejects(
      f.run(t =>
        f.product.operations.review(t, { action: "pause", items: [a, a] })
      ),
      { code: "INVALID_INPUT" }
    );
    await assert.rejects(
      f.run(t =>
        f.product.operations.review(t, {
          action: "pause",
          items: [a, { ...b, planId: randomUUID() }],
        })
      ),
      { code: "NOT_FOUND" }
    );
    assert.equal(
      (
        await f.admin.query(
          "SELECT count(*)::int n FROM gaia_business.approvals"
        )
      ).rows[0].n,
      0
    );
    const r = await f.run(t =>
        f.product.operations.review(t, { action: "pause", items: [a, b, c] })
      ),
      o = await approve(f, r);
    await f.admin.query(
      "UPDATE gaia_business.marketing_jobs SET state='running',attempts=1 WHERE id=$1",
      [o.items[0].jobId]
    );
    await f.admin.query(
      "UPDATE gaia_business.marketing_jobs SET state='uncertain',attempts=1 WHERE id=$1",
      [o.items[1].jobId]
    );
    let result = await f.run(t =>
      f.product.operations.cancel(t, o.id, randomUUID())
    );
    assert.deepEqual(
      result.items.map(i => i.state),
      ["running", "uncertain", "cancelled"]
    );
    assert.equal(result.state, "attention");
    assert.deepEqual(
      result.items.map(i => i.cancelCode),
      ["JOB_ALREADY_STARTED", "JOB_ALREADY_STARTED", null]
    );
    await f.admin.query(
      "UPDATE gaia_business.marketing_jobs SET state='complete' WHERE id=$1",
      [o.items[0].jobId]
    );
    result = await f.run(t => f.product.operations.get(t, o.id));
    assert.equal(result.state, "attention");
    const foreign = await f.product.workspaces.create(
      f.actor,
      "Other workspace",
      randomUUID()
    );
    await assert.rejects(
      f.product.store.run(f.actor, foreign.id, "owner", t =>
        f.product.operations.get(t, o.id)
      ),
      { code: "NOT_FOUND" }
    );
    for (const table of [
      "ad_operations",
      "ad_operation_children",
      "ad_operation_reviews",
    ]) {
      const hidden = await f.product.store.run(f.actor, foreign.id, "read", t =>
        t.client.query("SELECT * FROM gaia_business." + table)
      );
      assert.equal(hidden.rowCount, 0);
    }
    const coOwner = randomUUID();
    await f.admin.query(
      "INSERT INTO gaia_identity.users(id,email,name,password_hash) SELECT $1,'operation-coowner@example.invalid','Co-owner',password_hash FROM gaia_identity.users WHERE id=$2",
      [coOwner, f.actor.userId]
    );
    await f.admin.query(
      "INSERT INTO gaia_business.memberships(workspace_id,user_id,role) VALUES($1,$2,'owner')",
      [f.workspace, coOwner]
    );
    await f.admin.query(
      "UPDATE gaia_business.memberships SET role='analyst' WHERE workspace_id=$1 AND user_id=$2",
      [f.workspace, f.actor.userId]
    );
    await assert.rejects(
      f.product.store.run(f.actor, f.workspace, "editor", t =>
        f.product.operations.cancel(t, o.id, randomUUID())
      ),
      { code: "PERMISSION_MISSING" }
    );
    const rows = await f.product.store.run(f.actor, f.workspace, "read", t =>
      t.client.query(
        "UPDATE gaia_business.ad_operation_children SET code=code WHERE operation_id=$1 RETURNING *",
        [o.id]
      )
    );
    assert.equal(rows.rowCount, 0);
    assert.equal(f.calls(), 0);
  } finally {
    await f.close();
  }
});

test(
  "parent operations survive current restore; exact schema13 upgrades empty and preserves original",
  { timeout: 120000 },
  async () => {
    const f = await operationFixture();
    try {
      const a = await f.plan("Restore queue"),
        b = await f.plan("Restore running");
      const r = await f.run(t =>
          f.product.operations.review(t, { action: "pause", items: [a, b] })
        ),
        o = await approve(f, r);
      await f.admin.query(
        "UPDATE gaia_business.marketing_jobs SET state='running',attempts=1 WHERE id=$1",
        [o.items[1].jobId]
      );
      const pending = await f.run(t =>
        f.product.operations.review(t, { action: "pause", items: [a] })
      );
      const pass = "A-parent-operation-backup-password-2026!",
        recovery = root =>
          portableRecovery({
            connectionString: f.native.adminUrl,
            root,
            profileRoot: f.native.dataRoot,
            security: f.security,
            secretStore: f.native.secretStore,
            appPassword: f.native.credentials.app,
          });
      const bytes = await recovery(f.native.dataRoot).export(pass),
        content = await decryptPortable(bytes, pass);
      const inspect = async (payload, label, expected) => {
        const root = join(f.native.root, label);
        await recovery(root).restore(payload, pass);
        const name = JSON.parse(
            await readFile(join(root, "active-profile.json"), "utf8")
          ).database,
          url = new URL(f.native.adminUrl);
        url.pathname = "/" + name;
        const db = new pg.Pool({ connectionString: url.href });
        try {
          assert.equal(
            (
              await db.query(
                "SELECT count(*)::int n FROM gaia_business.ad_operations"
              )
            ).rows[0].n,
            expected
          );
          if (expected) {
            const children = await db.query(
              "SELECT j.state FROM gaia_business.ad_operation_children c JOIN gaia_business.marketing_jobs j ON j.id=c.job_id WHERE c.operation_id=$1 ORDER BY c.position",
              [o.id]
            );
            assert.deepEqual(
              children.rows.map(i => i.state),
              ["cancelled", "uncertain"]
            );
            assert(
              (
                await db.query(
                  "SELECT consumed_at FROM gaia_business.ad_operation_reviews WHERE id=$1",
                  [pending.approvalId]
                )
              ).rows[0].consumed_at
            );
          }
        } finally {
          await db.end();
        }
      };
      await inspect(bytes, "parent-current-restore", 1);
      const old = globalThis.structuredClone(content);
      old.ledger = old.ledger.slice(0, 13);
      stripOperations(old.data);
      await inspect(
        await encryptPortable(old, pass),
        "parent-prefix13-restore",
        0
      );
      assert.equal(
        (await f.run(t => f.product.operations.get(t, o.id))).items[0].state,
        "queued"
      );
      // Upgrade the disposable original after exact-prefix downgrade; never reset user data.
      await f.admin.query(
        dropOperationsSql +
          "DELETE FROM gaia_m0.schema_migrations WHERE version IN ('0014','0015','0016','0017')"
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
            "SELECT count(*)::int n FROM gaia_business.ad_operations"
          )
        ).rows[0].n,
        0
      );
    } finally {
      await f.close();
    }
  }
);
