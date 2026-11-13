import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";
import { financialExposure } from "../../server/dist/modules/marketing/exposure.js";

const accountId = "987654321012345678";
const campaignId = "887654321012345678";
const groupId = "787654321012345678";
const adId = "687654321012345678";
const pinId = "587654321012345678";
const draft = () => ({
  provider: "pinterest_ads",
  format: "CONSIDERATION",
  accountId,
  name: "Native execution fixture",
  currency: "BRL",
  configuration: {
    groupName: "Existing Pin group",
    adName: "Owned existing Pin",
    pinId,
    locationCodes: ["BR"],
    dailyBudgetMicros: "123450000",
    bidMicros: "250000",
    startTime: 1_800_000_000,
    endTime: 1_800_086_400,
  },
});
async function fixture(options = {}) {
  const calls = [];
  let writes = 0,
    pinOwner = true;
  const account = {
    id: accountId,
    name: "Pinterest fixture",
    currency: "BRL",
    time_zone: "America/Sao_Paulo",
  };
  const campaign = {
    id: campaignId,
    ad_account_id: accountId,
    objective_type: "CONSIDERATION",
    is_campaign_budget_optimization: false,
    status: "PAUSED",
  };
  const group = {
    id: groupId,
    ad_account_id: accountId,
    campaign_id: campaignId,
    budget_type: "DAILY",
    budget_in_micro_currency: 123450000,
    bid_in_micro_currency: 250000,
    billable_event: "CLICKTHROUGH",
    bid_strategy_type: "MAX_BID",
    status: "PAUSED",
  };
  const ad = {
    id: adId,
    ad_account_id: accountId,
    campaign_id: campaignId,
    ad_group_id: groupId,
    pin_id: pinId,
    creative_type: "REGULAR",
    status: "PAUSED",
  };
  const resources = { campaigns: campaign, ad_groups: group, ads: ad };
  const f = await commercialFixture(async (raw, init = {}) => {
    const url = new URL(raw),
      method = init.method ?? "GET";
    assert.equal(url.origin, "https://api.pinterest.com");
    calls.push({ path: url.pathname, method });
    if (method !== "GET") {
      writes += 1;
      const body = JSON.parse(init.body),
        kind = url.pathname.split("/").at(-1);
      assert.equal(body.length, 1);
      assert.ok(resources[kind]);
      if (method === "PATCH") {
        assert.equal(body[0].id, resources[kind].id);
        Object.assign(resources[kind], body[0]);
      }
      if (options.timeoutOnWrite === writes)
        throw new Error("controlled timeout after accepting write");
      return Response.json({
        items: [
          {
            data: resources[kind],
            ...(kind === "ads" ? {} : { exceptions: [] }),
          },
        ],
      });
    }
    if (url.pathname === "/v5/ad_accounts")
      return Response.json({ items: [account], bookmark: null });
    if (url.pathname === `/v5/ad_accounts/${accountId}`)
      return Response.json(account);
    if (url.pathname === `/v5/pins/${pinId}`)
      return Response.json({
        id: pinId,
        is_owner: pinOwner,
        is_standard: true,
        creative_type: "REGULAR",
      });
    if (url.pathname === "/v5/resources/targeting/LOCATION")
      return Response.json([{ BR: "Brazil" }]);
    if (url.pathname.endsWith("/campaigns/analytics"))
      return Response.json([
        {
          CAMPAIGN_ID: campaignId,
          TOTAL_IMPRESSION: "9007199254740993",
          TOTAL_CLICKTHROUGH: "23",
          SPEND_IN_MICRO_DOLLAR: "1000001",
        },
      ]);
    for (const [kind, resource] of Object.entries(resources)) {
      if (
        url.pathname === `/v5/ad_accounts/${accountId}/${kind}/${resource.id}`
      )
        return Response.json(resource);
    }
    assert.fail("Unexpected controlled Pinterest request: " + url.pathname);
  });
  await f.product.nativeWorker.stop();
  const run = operation =>
    f.product.store.run(f.actor, f.workspace, "owner", operation);
  const integration = await run(t =>
    f.product.connections.save(
      t,
      {
        provider: "pinterest_ads",
        label: "Native Pinterest fixture",
        accessToken: "native-test-vault-token",
        accountId,
      },
      randomUUID()
    )
  );
  await f.product.connections.verify(
    f.actor,
    f.workspace,
    integration.id,
    integration.version
  );
  const { canManageGlobal, globalKillSwitch, ...policy } = await run(t =>
    f.product.policies.get(t)
  );
  void canManageGlobal;
  void globalKillSwitch;
  await run(t =>
    f.product.policies.update(
      t,
      {
        ...policy,
        killSwitch: false,
        workspaceDailyCapMinor: "1000000",
        campaignDailyCapMinor: "100000",
        accountDailyCaps: [
          {
            provider: "pinterest_ads",
            accountId,
            currency: "BRL",
            dailyCapMinor: "1000000",
          },
        ],
      },
      randomUUID()
    )
  );
  await run(t => f.product.policies.globalSwitch(t, false, randomUUID()));
  const create = (key = randomUUID()) =>
    run(t =>
      f.product.nativeExecution.create(
        t,
        { integrationId: integration.id, draft: draft() },
        key
      )
    );
  const review = (destination, action = "publish", extra = {}) =>
    f.product.nativeExecution.review(f.actor, f.workspace, destination.id, {
      version: destination.version,
      action,
      budgetMinor: null,
      from: null,
      to: null,
      ...extra,
    });
  const approve = (destination, approval, key = randomUUID()) =>
    run(t =>
      f.product.nativeExecution.approve(
        t,
        destination.id,
        {
          approvalId: approval.approvalId,
          confirmation: approval.confirmation,
        },
        key
      )
    );
  const destination = async id =>
    (
      await f.admin.query(
        "SELECT * FROM gaia_business.native_destinations WHERE workspace_id=$1 AND id=$2",
        [f.workspace, id]
      )
    ).rows[0];
  const job = id => run(t => f.product.nativeExecution.job(t, id));
  return {
    ...f,
    run,
    integration,
    create,
    review,
    approve,
    destination,
    job,
    calls,
    writes: () => writes,
    pinOwnership: value => {
      pinOwner = value;
    },
  };
}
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
          { ...policy, workspaceDailyCapMinor: "13344" },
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
    await f.admin.query(
      "UPDATE gaia_business.integrations SET credential_version=credential_version+1 WHERE workspace_id=$1 AND id=$2",
      [f.workspace, f.integration.id]
    );
    await assert.rejects(f.approve(d, approval), error =>
      ["APPROVAL_EXPIRED", "CONFLICT", "RESOURCE_NOT_VERIFIED"].includes(
        error.code
      )
    );
    await f.admin.query(
      "UPDATE gaia_business.integrations SET credential_version=credential_version-1 WHERE workspace_id=$1 AND id=$2",
      [f.workspace, f.integration.id]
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
