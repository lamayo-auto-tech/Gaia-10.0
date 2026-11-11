import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";

test("control scope resolves stable tenant destinations and changing Google preserves Meta budgets", async () => {
  const f = await commercialFixture(() => {
    throw new Error("No external calls allowed during review");
  });
  const run = operation =>
    f.product.store.run(f.actor, f.workspace, "owner", operation);
  try {
    const blueprint = reconstructionBlueprint(),
      meta = globalThis.structuredClone(blueprint.platforms[0]);
    meta.provider = "meta";
    meta.groups[0].keywords = [];
    blueprint.platforms.push(meta);
    const plan = await run(t =>
      f.product.plans.create(t, blueprint, randomUUID())
    );
    const connections = [];
    for (const provider of ["google_ads", "meta"]) {
      const connection = await run(t =>
        f.product.connections.save(
          t,
          provider === "meta"
            ? { provider, label: "Meta fixture", accessToken: "fixture" }
            : {
                provider,
                label: "Google fixture",
                clientId: "fixture",
                clientSecret: "fixture",
                refreshToken: "fixture",
                developerToken: "fixture",
              },
          randomUUID()
        )
      );
      const accountId = provider === "meta" ? "act_123" : "123";
      await f.admin.query(
        "UPDATE gaia_business.integrations SET status='connected',accounts=$3 WHERE workspace_id=$1 AND id=$2",
        [
          f.workspace,
          connection.id,
          JSON.stringify([
            {
              id: accountId,
              name: "Fixture",
              currency: "BRL",
              timeZone: "UTC",
            },
          ]),
        ]
      );
      connections.push({ provider, accountId, connection });
    }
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
          workspaceDailyCapMinor: "100000",
          campaignDailyCapMinor: "50000",
          accountDailyCaps: connections.map(c => ({
            provider: c.provider,
            accountId: c.accountId,
            currency: "BRL",
            dailyCapMinor: "10000",
          })),
        },
        randomUUID()
      )
    );
    await run(t => f.product.policies.globalSwitch(t, false, randomUUID()));
    for (const { provider, accountId, connection } of connections) {
      const target = {
        provider,
        accountId,
        integrationId: connection.id,
        pageId: null,
        pixelId: null,
        groups: [],
        credentialVersion: connection.credentialVersion,
        integrationVersion: connection.version,
        account: { id: accountId, currency: "BRL", timeZone: "UTC" },
        locations: {},
      };
      await f.admin.query(
        "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,$3,$4,$5,'fixture','active',7000,'BRL',$6,$7)",
        [
          f.workspace,
          plan.id,
          provider,
          connection.id,
          accountId,
          target,
          connection.credentialVersion,
        ]
      );
    }
    await f.admin.query(
      "UPDATE gaia_business.campaign_plans SET state='active' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, plan.id]
    );
    const destinations = await run(
      async t =>
        (
          await t.client.query(
            "SELECT id,provider FROM gaia_business.campaign_destinations WHERE workspace_id=$1 AND plan_id=$2",
            [f.workspace, plan.id]
          )
        ).rows
    );
    const google = destinations.find(d => d.provider === "google_ads");
    const body = {
      version: plan.version,
      action: "pause",
      dailyBudgetMinor: null,
      from: null,
      to: null,
    };
    await assert.rejects(
      run(t => f.product.execution.actionPayload(t, plan.id, body)),
      { code: "DESTINATION_SELECTION_REQUIRED" }
    );
    await assert.rejects(
      run(t =>
        f.product.execution.actionPayload(t, plan.id, {
          ...body,
          destinationIds: [randomUUID()],
        })
      ),
      { code: "INVALID_INPUT" }
    );
    const payload = await run(t =>
      f.product.execution.actionPayload(t, plan.id, {
        ...body,
        destinationIds: [google.id],
        action: "change_budget",
        dailyBudgetMinor: "8000",
      })
    );
    assert.equal(payload.targets.length, 1);
    assert.equal(payload.targets[0].provider, "google_ads");
    assert.equal(
      payload.blueprint.platforms.find(p => p.provider === "meta")
        .dailyBudgetMinor,
      "7000"
    );
    assert.equal(
      payload.blueprint.platforms.find(p => p.provider === "google_ads")
        .dailyBudgetMinor,
      "8000"
    );
    await assert.rejects(
      run(t =>
        f.product.execution.actionPayload(t, plan.id, {
          ...body,
          destinationIds: [google.id],
          action: "change_budget",
          dailyBudgetMinor: "10000",
        })
      ),
      { code: "POLICY_BLOCKED" }
    );
    const review = await run(t =>
      f.product.execution.actionReview(t, plan.id, {
        ...body,
        destinationIds: [google.id],
      })
    );
    assert(review.summary.includes("google_ads / conta 123"));
    assert(!review.summary.includes("meta /"));
    await f.admin.query(
      "UPDATE gaia_business.remote_campaigns SET state='paused' WHERE workspace_id=$1 AND plan_id=$2 AND provider='google_ads'",
      [f.workspace, plan.id]
    );
    await f.admin.query(
      "UPDATE gaia_business.campaign_plans SET state='attention' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, plan.id]
    );
    const resume = await run(t =>
      f.product.execution.actionPayload(t, plan.id, {
        ...body,
        action: "resume",
        destinationIds: [google.id],
      })
    );
    assert.equal(resume.targets.length, 1);
    assert.equal(resume.targets[0].provider, "google_ads");
    await f.admin.query(
      "UPDATE gaia_business.campaign_plans SET state='archived' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, plan.id]
    );
    await assert.rejects(
      run(t =>
        f.product.execution.actionPayload(t, plan.id, {
          ...body,
          destinationIds: [google.id],
        })
      ),
      { code: "ACTION_NOT_ALLOWED" }
    );
  } finally {
    await f.close();
  }
});
