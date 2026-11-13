import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";
import { financialExposure } from "../../server/dist/modules/marketing/exposure.js";
import { fixture } from "./native-execution-fixture.mjs";
const campaignId = "887654321012345678";
const groupId = "787654321012345678";
const adId = "687654321012345678";
async function queued(f, destination, action = "publish", extra = {}) {
  const review = await f.review(destination, action, extra);
  assert.ok(review.approvalId);
  assert.ok(review.confirmation);
  return f.approve(destination, review);
}

test("native execution persists approvals, exact reservations, paused IDs and controls without legacy provider writes", async () => {
  const f = await fixture();
  try {
    const key = randomUUID(),
      d = await f.create(key);
    assert.equal((await f.create(key)).id, d.id);
    const approval = await f.review(d);
    await assert.rejects(
      f.approve(d, { ...approval, confirmation: "forged" }),
      { code: "APPROVAL_EXPIRED" }
    );
    assert.equal(f.writes(), 0);
    const approvalKey = randomUUID(),
      j = await f.approve(d, approval, approvalKey);
    assert.equal((await f.approve(d, approval, approvalKey)).id, j.id);
    assert.equal(
      (await f.run(financialExposure)).reduce(
        (sum, row) => sum + BigInt(row.amount),
        0n
      ),
      12345n
    );
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(j.id)).state, "complete");
    let current = await f.destination(d.id);
    assert.equal(current.configuration, "paused");
    assert.equal(current.nominal_minor, "12345");
    assert.equal(current.publication.campaignId, campaignId);
    assert.deepEqual(
      current.publication.resources.map(resource => resource.externalId),
      [campaignId, groupId, adId]
    );
    assert.equal(f.writes(), 3);
    const steps = (
      await f.admin.query(
        "SELECT state,intent,receipt FROM gaia_business.native_steps WHERE workspace_id=$1 AND job_id=$2",
        [f.workspace, j.id]
      )
    ).rows;
    assert.equal(steps.length, 3);
    assert.equal(
      steps.every(
        step => step.state === "confirmed" && step.receipt.externalId
      ),
      true
    );
    assert.equal(
      JSON.stringify(steps).includes("native-test-vault-token"),
      false
    );
    assert.equal((await f.run(financialExposure)).length, 0);
    const resume = await queued(
      f,
      { id: d.id, version: current.version },
      "resume"
    );
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(resume.id)).state, "complete");
    current = await f.destination(d.id);
    assert.equal(current.configuration, "active");
    assert.equal(
      (await f.run(financialExposure)).reduce(
        (sum, row) => sum + BigInt(row.amount),
        0n
      ),
      12345n
    );
    const budget = await queued(
      f,
      { id: d.id, version: current.version },
      "change_budget",
      { budgetMinor: "20000" }
    );
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(budget.id)).state, "complete");
    current = await f.destination(d.id);
    assert.equal(current.nominal_minor, "20000");
    f.pinOwnership(false);
    const pause = await queued(
      f,
      { id: d.id, version: current.version },
      "pause"
    );
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(pause.id)).state, "complete");
    assert.equal((await f.destination(d.id)).configuration, "paused");
    assert.equal((await f.run(financialExposure)).length, 0);
    f.pinOwnership(true);
    current = await f.destination(d.id);
    assert.equal(current.draft.dailyBudgetMinor, "20000");
    assert.equal(current.draft.configuration.dailyBudgetMicros, "200000000");
    const raisedResume = await queued(
      f,
      { id: d.id, version: current.version },
      "resume"
    );
    assert.equal(
      (await f.run(financialExposure)).reduce(
        (sum, row) => sum + BigInt(row.amount),
        0n
      ),
      20000n
    );
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(raisedResume.id)).state, "complete");
    assert.equal((await f.destination(d.id)).nominal_minor, "20000");
    assert.equal(
      (await f.run(financialExposure)).reduce(
        (sum, row) => sum + BigInt(row.amount),
        0n
      ),
      20000n
    );
    current = await f.destination(d.id);
    const metricsDate = new Date(Date.now() - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const metrics = await queued(
      f,
      { id: d.id, version: current.version },
      "sync_metrics",
      { from: metricsDate, to: metricsDate }
    );
    const writesBeforeMetrics = f.writes();
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(metrics.id)).state, "complete");
    assert.equal(f.writes(), writesBeforeMetrics);
    const snapshot = (
      await f.admin.query(
        "SELECT observation,context FROM gaia_business.native_observations WHERE workspace_id=$1 AND job_id=$2 AND kind='metrics'",
        [f.workspace, metrics.id]
      )
    ).rows[0];
    assert.equal(snapshot.observation.costMicros, "1000001");
    assert.equal(snapshot.observation.impressions, "9007199254740993");
    assert.equal(snapshot.observation.timeZone, "UTC");
    assert.equal(snapshot.observation.complete, false);
    assert.equal(snapshot.context.from, metricsDate);
  } finally {
    await f.close();
  }
});

test("native exposure shares the workspace limit with existing legacy campaign exposure", async () => {
  const f = await fixture();
  try {
    const blueprint = reconstructionBlueprint(),
      plan = await f.run(t =>
        f.product.plans.create(t, blueprint, randomUUID())
      );
    const google = await f.run(t =>
      f.product.connections.save(
        t,
        {
          provider: "google_ads",
          label: "Legacy exposure",
          clientId: "fixture",
          clientSecret: "fixture",
          refreshToken: "fixture",
          developerToken: "fixture",
        },
        randomUUID()
      )
    );
    await f.admin.query(
      "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,'google_ads',$3,'123','legacy-observed','active',1000,'BRL','{}',1)",
      [f.workspace, plan.id, google.id]
    );
    const d = await f.create();
    await queued(f, d);
    assert.equal(
      (await f.run(financialExposure)).reduce(
        (sum, row) => sum + BigInt(row.amount),
        0n
      ),
      13345n
    );
    const { canManageGlobal, globalKillSwitch, ...policy } = await f.run(t =>
      f.product.policies.get(t)
    );
    void canManageGlobal;
    void globalKillSwitch;
    await assert.rejects(
      f.run(t =>
        f.product.policies.update(
          t,
          {
            ...policy,
            workspaceDailyCapMinor: "13344",
            campaignDailyCapMinor: "13344",
          },
          randomUUID()
        )
      ),
      { code: "POLICY_BLOCKED" }
    );
    assert.equal(f.writes(), 0);
  } finally {
    await f.close();
  }
});

test("native execution retains timeout intents and reservation without duplicate publication", async () => {
  const f = await fixture({ timeoutOnWrite: 2 });
  try {
    const d = await f.create(),
      j = await queued(f, d);
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(j.id)).state, "uncertain");
    assert.equal(f.writes(), 2);
    const steps = (
      await f.admin.query(
        "SELECT state,receipt FROM gaia_business.native_steps WHERE workspace_id=$1 AND job_id=$2",
        [f.workspace, j.id]
      )
    ).rows;
    assert.equal(steps.length, 2);
    assert.equal(
      steps.find(step => step.state === "confirmed").receipt.externalId,
      campaignId
    );
    assert.equal(
      (await f.run(financialExposure)).reduce(
        (sum, row) => sum + BigInt(row.amount),
        0n
      ),
      12345n
    );
    await f.product.nativeExecution.tick();
    assert.equal(f.writes(), 2);
    await assert.rejects(
      f.run(t => f.product.nativeExecution.cancel(t, j.id, randomUUID())),
      { code: "JOB_ALREADY_STARTED" }
    );
  } finally {
    await f.close();
  }
});

test("native execution cancels before send and rejects stale versions or rotated credentials", async () => {
  const f = await fixture();
  try {
    const d = await f.create();
    await assert.rejects(f.review({ ...d, version: d.version + 1 }), {
      code: "CONFLICT",
    });
    const approval = await f.review(d);
    const connection = await f.run(t =>
      f.product.connections.row(t, f.integration.id)
    );
    const rotated = await f.run(t =>
      f.product.connections.save(
        t,
        {
          version: connection.version,
          provider: "pinterest_ads",
          label: "Rotated native fixture",
          accessToken: "rotated-test-token",
          accountId: "987654321012345678",
        },
        randomUUID(),
        f.integration.id
      )
    );
    await assert.rejects(f.approve(d, approval), error =>
      ["APPROVAL_EXPIRED", "CONFLICT", "RESOURCE_NOT_VERIFIED"].includes(
        error.code
      )
    );
    await f.product.connections.verify(
      f.actor,
      f.workspace,
      rotated.id,
      rotated.version
    );
    const j = await queued(f, d);
    await f.run(t => f.product.nativeExecution.cancel(t, j.id, randomUUID()));
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(j.id)).state, "cancelled");
    assert.equal(f.writes(), 0);
    assert.equal((await f.run(financialExposure)).length, 0);
  } finally {
    await f.close();
  }
});

test("native execution rechecks the session before a queued publication can write", async () => {
  const f = await fixture();
  try {
    const d = await f.create(),
      j = await queued(f, d);
    await f.admin.query(
      "UPDATE gaia_identity.sessions SET revoked_at=clock_timestamp() WHERE id=$1",
      [f.actor.sessionId]
    );
    await f.product.nativeExecution.tick();
    const stored = (
      await f.admin.query(
        "SELECT state,code FROM gaia_business.native_jobs WHERE workspace_id=$1 AND id=$2",
        [f.workspace, j.id]
      )
    ).rows[0];
    assert.equal(stored.state, "cancelled");
    assert.equal(stored.code, "SESSION_EXPIRED");
    assert.equal(f.writes(), 0);
  } finally {
    await f.close();
  }
});

test("native destinations, jobs and step journal remain isolated by workspace RLS", async () => {
  const f = await fixture();
  try {
    const d = await f.create(),
      j = await queued(f, d);
    await f.product.nativeExecution.tick();
    const other = await f.product.workspaces.create(
      f.actor,
      "Other native workspace",
      randomUUID()
    );
    const runOther = operation =>
      f.product.store.run(f.actor, other.id, "owner", operation);
    await assert.rejects(
      runOther(t => f.product.nativeExecution.job(t, j.id)),
      { code: "NOT_FOUND" }
    );
    for (const relation of [
      "native_destinations",
      "native_reviews",
      "native_jobs",
      "native_steps",
      "native_observations",
    ]) {
      const rows = await runOther(
        async t =>
          (
            await t.client.query(
              `SELECT * FROM gaia_business.${relation} WHERE workspace_id=$1`,
              [f.workspace]
            )
          ).rows
      );
      assert.equal(
        rows.length,
        0,
        relation + " cannot expose another workspace"
      );
    }
    assert.equal((await f.job(j.id)).state, "complete");
  } finally {
    await f.close();
  }
});

test("native worker retains an acknowledged ID when verification fails and never redispatches", async () => {
  const f = await fixture();
  try {
    const d = await f.create(),
      j = await queued(f, d);
    const publisher = f.product.nativeExecution.registry.get(
      "pinterest_ads",
      "CONSIDERATION"
    );
    let dispatched = 0;
    publisher.publish = async (_secret, _draft, send) => {
      await send(
        {
          key: "test:ack-before-read",
          request: { method: "POST", path: "/controlled-test" },
        },
        async acknowledge => {
          dispatched++;
          await acknowledge({
            externalId: campaignId,
            kind: "campaign",
            configuredState: "unknown",
          });
          throw new Error("controlled subsequent verification failure");
        }
      );
    };
    await f.product.nativeExecution.tick();
    const result = await f.job(j.id);
    assert.equal(result.state, "uncertain");
    assert.equal(result.steps[0].receipt.externalId, campaignId);
    assert.equal(result.steps[0].receipt.configuredState, "unknown");
    assert.equal((await f.destination(d.id)).publication, null);
    await f.product.nativeExecution.tick();
    assert.equal(dispatched, 1);
    await assert.rejects(f.review(d), { code: "ACTION_NOT_ALLOWED" });
  } finally {
    await f.close();
  }
});
