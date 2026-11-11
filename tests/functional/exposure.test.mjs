import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { financialExposure } from "../../server/dist/modules/marketing/exposure.js";

test("policy changes retain uncertain and queued exposure without counting observed resources twice", async () => {
  const f = await commercialFixture(() => {
    throw new Error("No provider calls allowed");
  });
  const run = operation =>
    f.product.store.run(f.actor, f.workspace, "owner", operation);
  try {
    const day = new Date().toISOString().slice(0, 10);
    const blueprint = {
      name: "Exposure fixture",
      goal: "traffic",
      currency: "BRL",
      startsOn: day,
      endsOn: day,
      landingUrl: "https://example.com/",
      summary: "Isolated fixture",
      specialCategory: "NONE",
      platforms: [
        {
          provider: "google_ads",
          dailyBudgetMinor: "7000",
          groups: [
            {
              name: "Search",
              audience: "Adults",
              audienceMode: "broad",
              ageMin: 18,
              ageMax: 65,
              countryCodes: ["BR"],
              locationQueries: [],
              maxCpcMinor: "100",
              keywords: [{ text: "produto", match: "EXACT" }],
              negativeKeywords: [],
              ads: [
                {
                  name: "Ad",
                  headlines: [
                    "Produtos disponíveis",
                    "Confira os detalhes",
                    "Visite nosso site",
                  ],
                  descriptions: [
                    "Confira detalhes no site.",
                    "Conheça as opções disponíveis.",
                  ],
                  primaryText: "",
                  callToAction: "LEARN_MORE",
                  imageAssetId: null,
                },
              ],
            },
          ],
        },
      ],
    };
    const plan = await run(t =>
      f.product.plans.create(t, blueprint, randomUUID())
    );
    const connection = await run(t =>
      f.product.connections.save(
        t,
        {
          provider: "google_ads",
          label: "Fixture",
          clientId: "fixture",
          clientSecret: "fixture",
          refreshToken: "fixture",
          developerToken: "fixture",
        },
        randomUUID()
      )
    );
    const job = randomUUID();
    await f.admin.query(
      "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,operation,state,payload) VALUES($1,$2,$3,$4,'resume','uncertain',$5)",
      [f.workspace, job, plan.id, f.actor.userId, { blueprint }]
    );
    await f.admin.query(
      "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,'google_ads',$3,'123','fixture','active',5000,'BRL','{}',1)",
      [f.workspace, plan.id, connection.id]
    );
    assert.equal((await run(financialExposure))[0].amount, "7000");
    const { canManageGlobal, globalKillSwitch, ...policy } = await run(t =>
      f.product.policies.get(t)
    );
    void canManageGlobal;
    void globalKillSwitch;
    await assert.rejects(
      run(t =>
        f.product.policies.update(
          t,
          {
            ...policy,
            workspaceDailyCapMinor: "6000",
            campaignDailyCapMinor: "6000",
          },
          randomUUID()
        )
      ),
      { code: "POLICY_BLOCKED" }
    );
    await assert.rejects(
      run(t =>
        f.product.policies.update(
          t,
          { ...policy, currency: "USD" },
          randomUUID()
        )
      ),
      { code: "POLICY_BLOCKED" }
    );
    assert.equal(
      await run(t => f.product.execution.reserved(t, plan.id, 0n, false)),
      7000n
    );
    await f.admin.query(
      "UPDATE gaia_business.remote_campaigns SET state='paused' WHERE workspace_id=$1",
      [f.workspace]
    );
    assert.equal((await run(financialExposure))[0].amount, "7000");
    await f.admin.query(
      "UPDATE gaia_business.marketing_jobs SET state='queued' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, job]
    );
    assert.equal((await run(financialExposure))[0].amount, "7000");
    await f.admin.query(
      "UPDATE gaia_business.marketing_jobs SET state='complete' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, job]
    );
    assert.equal((await run(financialExposure)).length, 0);
  } finally {
    await f.close();
  }
});
