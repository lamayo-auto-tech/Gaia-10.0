import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";
import {
  enforceAccountLimits,
  accountExposure,
} from "../../server/dist/modules/marketing/account-limits.js";

test("explicit account caps serialize concurrent reservations, preserve uncertainty and reject removal below exposure", async () => {
  const f = await commercialFixture(() => {
    throw new Error("No real provider calls allowed");
  });
  const run = operation =>
    f.product.store.run(f.actor, f.workspace, "owner", operation);
  try {
    const blueprint = reconstructionBlueprint(),
      targets = [{ provider: "google_ads", accountId: "123" }];
    const plans = await Promise.all(
      [1, 2].map(n =>
        run(t =>
          f.product.plans.create(
            t,
            { ...blueprint, name: "Concurrent " + n },
            randomUUID()
          )
        )
      )
    );
    const policy = await run(t => f.product.policies.get(t));
    assert.deepEqual(policy.accountDailyCaps, []);
    await assert.rejects(
      run(t => enforceAccountLimits(t, plans[0].id, blueprint, targets, [])),
      { code: "ACCOUNT_LIMIT_REQUIRED" }
    );
    const caps = [
      {
        provider: "google_ads",
        accountId: "123",
        currency: "BRL",
        dailyCapMinor: "10000",
      },
    ];
    async function reserve(plan) {
      return run(async t => {
        await enforceAccountLimits(t, plan.id, blueprint, targets, caps);
        await t.client.query(
          "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,operation,state,payload) VALUES($1,$2,$3,$4,'publish','uncertain',$5)",
          [
            f.workspace,
            randomUUID(),
            plan.id,
            f.actor.userId,
            { blueprint, targets },
          ]
        );
        return plan.id;
      });
    }
    const results = await Promise.allSettled(plans.map(reserve));
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(
      results.find(r => r.status === "rejected").reason.code,
      "POLICY_BLOCKED"
    );
    assert.equal((await run(accountExposure))[0].amount, "7000");
    const { canManageGlobal, globalKillSwitch, ...update } = await run(t =>
      f.product.policies.get(t)
    );
    void canManageGlobal;
    void globalKillSwitch;
    const stopped = await run(t =>
      f.product.policies.update(
        t,
        { ...update, killSwitch: true },
        randomUUID()
      )
    );
    assert.equal(stopped.killSwitch, true);
    await run(t =>
      f.product.policies.update(
        t,
        { ...update, version: stopped.version, accountDailyCaps: caps },
        randomUUID()
      )
    );
    const {
      canManageGlobal: a,
      globalKillSwitch: b,
      ...current
    } = await run(t => f.product.policies.get(t));
    void a;
    void b;
    assert.deepEqual(current.accountDailyCaps, caps);
    for (const accountDailyCaps of [
      [],
      [{ ...caps[0], dailyCapMinor: "6000" }],
      [{ ...caps[0], currency: "USD" }],
    ])
      await assert.rejects(
        run(t =>
          f.product.policies.update(
            t,
            { ...current, accountDailyCaps },
            randomUUID()
          )
        ),
        { code: "POLICY_BLOCKED" }
      );
    await assert.rejects(
      run(t =>
        f.product.policies.update(
          t,
          { ...current, accountDailyCaps: [caps[0], caps[0]] },
          randomUUID()
        )
      ),
      { code: "INVALID_INPUT" }
    );
    await assert.rejects(
      run(t =>
        enforceAccountLimits(
          t,
          plans[0].id,
          blueprint,
          [{ provider: "google_ads", accountId: "456" }],
          caps
        )
      ),
      { code: "ACCOUNT_LIMIT_REQUIRED" }
    );
  } finally {
    await f.close();
  }
});
