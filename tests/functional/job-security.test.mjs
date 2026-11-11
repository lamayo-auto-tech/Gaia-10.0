import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
let f, plan, integration;
let writes = 0,
  hold,
  acknowledge;
const remote = new Map();
const day = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
}).format(new Date());
const blueprint = {
  name: "Job security plan",
  goal: "traffic",
  currency: "BRL",
  startsOn: day,
  endsOn: day,
  landingUrl: "https://www.amazon.com.br/",
  summary: "Security fixture",
  specialCategory: "NONE",
  platforms: [
    {
      provider: "google_ads",
      dailyBudgetMinor: "7000",
      groups: [
        {
          name: "Search group",
          audience: "Adult customers",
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
              name: "Advertisement",
              headlines: [
                "Conheça os produtos",
                "Veja a nossa oferta",
                "Visite a loja",
              ],
              descriptions: [
                "Conheça os produtos no site.",
                "Veja os detalhes disponíveis.",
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
const target = () => ({
  provider: "google_ads",
  integrationId: integration.id,
  accountId: "123",
  pageId: null,
  pixelId: null,
  groups: [
    {
      groupIndex: 0,
      locationIds: ["geoTargetConstants/2076"],
      customAudienceIds: [],
    },
  ],
});
async function transport(url, init) {
  if (url.includes("oauth2")) return Response.json({ access_token: "fixture" });
  if (url.includes("listAccessibleCustomers"))
    return Response.json({ resourceNames: ["customers/123"] });
  const body = JSON.parse(init.body);
  if (url.includes(":mutate")) {
    if (body.validateOnly) return Response.json({});
    writes++;
    if (hold) {
      acknowledge();
      await hold;
    }
    const result = body.mutateOperations.map((op, i) => {
      const key = Object.keys(op)[0],
        kind = {
          campaignBudgetOperation: "campaignBudgets",
          campaignOperation: "campaigns",
          adGroupOperation: "adGroups",
          adGroupAdOperation: "adGroupAds",
          adGroupCriterionOperation: "adGroupCriteria",
          campaignCriterionOperation: "campaignCriteria",
        }[key],
        id = "customers/123/" + kind + "/" + (100 + i);
      remote.set(id, { status: "PAUSED", amountMicros: "70000000" });
      return { [key.replace("Operation", "Result")]: { resourceName: id } };
    });
    return Response.json({ mutateOperationResponses: result });
  }
  if ((body.query ?? "").includes("FROM customer "))
    return Response.json({
      results: [
        {
          customer: {
            id: "123",
            descriptiveName: "Fixture account",
            currencyCode: "BRL",
            timeZone: "America/Sao_Paulo",
            manager: false,
            status: "ENABLED",
          },
        },
      ],
    });
  if ((body.query ?? "").includes("FROM campaign "))
    return Response.json({
      results: [
        {
          campaign: {
            resourceName: "customers/123/campaigns/101",
            status: "PAUSED",
          },
          campaignBudget: { amountMicros: "70000000" },
        },
      ],
    });
  if (url.includes("geoTargetConstants:suggest"))
    return Response.json({
      geoTargetConstantSuggestions: [
        {
          geoTargetConstant: {
            resourceName: "geoTargetConstants/2076",
            canonicalName: "Brazil",
            countryCode: "BR",
            targetType: "Country",
            status: "ENABLED",
          },
        },
      ],
    });
  throw new Error("Unexpected fixture URL");
}
const run = (access, op) =>
  f.product.store.run(f.actor, f.workspace, access, op);
async function newPlan() {
  return run("editor", t =>
    f.product.plans.create(
      t,
      globalThis.structuredClone(blueprint),
      randomUUID()
    )
  );
}
async function review(p) {
  return f.product.execution.review(f.actor, f.workspace, p.id, {
    version: p.version,
    targets: [target()],
  });
}
async function enqueue(p, r) {
  return run("editor", t =>
    f.product.execution.enqueue(
      t,
      p.id,
      {
        approvalId: r.approvalId,
        confirmation: r.confirmation,
        version: p.version,
      },
      randomUUID(),
      "publish"
    )
  );
}
test.before(async () => {
  f = await commercialFixture(transport);
  const invite = await run("owner", t =>
    f.product.workspaces.invite(
      t,
      "coowner@example.invalid",
      "owner",
      randomUUID()
    )
  );
  await f.product.auth.register(
    {
      name: "Second Owner",
      email: "coowner@example.invalid",
      password: f.password,
      invitationCode: invite.inviteCode,
    },
    randomUUID(),
    undefined,
    "local"
  );
  integration = await run("editor", t =>
    f.product.connections.save(
      t,
      {
        provider: "google_ads",
        label: "Google fixture",
        clientId: "client",
        clientSecret: "secret",
        refreshToken: "refresh",
        developerToken: "developer",
      },
      randomUUID()
    )
  );
  integration = await f.product.connections.verify(
    f.actor,
    f.workspace,
    integration.id,
    integration.version
  );
  for (const kind of ["account", "location"])
    await f.product.resources.query(f.actor, f.workspace, integration.id, {
      accountId: "123",
      kind,
      query: kind === "location" ? "Brasil" : "",
      countryCode: "BR",
    });
  let p = await run("read", t => f.product.policies.get(t));
  const { canManageGlobal, globalKillSwitch, ...update } = p;
  void canManageGlobal;
  void globalKillSwitch;
  await run("owner", t =>
    f.product.policies.update(
      t,
      {
        ...update,
        killSwitch: false,
        workspaceDailyCapMinor: "100000",
        accountDailyCaps: [
          {
            provider: "google_ads",
            accountId: "123",
            currency: update.currency,
            dailyCapMinor: "100000",
          },
        ],
      },
      randomUUID()
    )
  );
  await run("owner", t =>
    f.product.policies.globalSwitch(t, false, randomUUID())
  );
  plan = await newPlan();
});
test.after(async () => {
  if (f) await f.close();
});
test("revocation during an in-flight publication preserves remote IDs but prevents further steps and local success", async () => {
  const r = await review(plan);
  assert(r.ready, JSON.stringify(r));
  const queued = await enqueue(plan, r);
  const job = (
    await f.product.execution.authPool.query(
      "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
    )
  ).rows[0];
  assert.equal(job.id, queued.id);
  let release;
  hold = new Promise(r => (release = r));
  const started = new Promise(r => (acknowledge = r));
  const processing = f.product.execution.process(job).catch(e => e);
  await started;
  await f.admin.query(
    "UPDATE gaia_business.memberships SET role='analyst' WHERE workspace_id=$1 AND user_id=$2",
    [f.workspace, f.actor.userId]
  );
  release();
  const error = await processing;
  assert.equal(error.code, "PERMISSION_MISSING");
  await f.product.execution.finish(job, error);
  hold = undefined;
  const observed = (
    await f.admin.query(
      "SELECT * FROM gaia_business.remote_entities WHERE workspace_id=$1 AND plan_id=$2",
      [f.workspace, plan.id]
    )
  ).rows;
  assert.equal(observed.length, 6);
  assert(
    observed.some(
      v =>
        v.entity_key === "campaign" &&
        v.external_id === "customers/123/campaigns/101"
    )
  );
  assert.equal(writes, 1);
  const state = (
    await f.admin.query(
      "SELECT state FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND id=$2",
      [f.workspace, job.id]
    )
  ).rows[0].state;
  assert.equal(state, "uncertain");
  await f.admin.query(
    "UPDATE gaia_business.memberships SET role='owner' WHERE workspace_id=$1 AND user_id=$2",
    [f.workspace, f.actor.userId]
  );
});
test("credential rotation and forged/expired confirmation block publication without external writes", async () => {
  const p = await newPlan(),
    r = await review(p);
  assert(r.ready);
  await assert.rejects(enqueue(p, { ...r, confirmation: "forged" }), {
    code: "APPROVAL_EXPIRED",
  });
  await f.admin.query(
    "UPDATE gaia_business.approvals SET expires_at=now()-interval '1 minute',payload=jsonb_set(payload,'{expiresAt}',to_jsonb((now()-interval '1 minute')::text)) WHERE workspace_id=$1 AND id=$2",
    [f.workspace, r.approvalId]
  );
  await assert.rejects(enqueue(p, r), { code: "APPROVAL_EXPIRED" });
  const current = await review(p);
  assert(current.ready);
  const queued = await enqueue(p, current);
  integration = await run("editor", t =>
    f.product.connections.save(
      t,
      {
        provider: "google_ads",
        label: "Rotated",
        clientId: "client",
        clientSecret: "new-secret",
        refreshToken: "new-refresh",
        developerToken: "developer",
        version: integration.version,
      },
      randomUUID(),
      integration.id
    )
  );
  const job = (
    await f.product.execution.authPool.query(
      "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
    )
  ).rows[0];
  assert.equal(job.id, queued.id);
  const before = writes;
  const error = await f.product.execution.process(job).catch(e => e);
  assert.equal(error.code, "CONFLICT");
  await f.product.execution.finish(job, error);
  assert.equal(writes, before);
  assert.equal(
    (await run("read", t => f.product.execution.job(t, job.id))).state,
    "failed"
  );
});
test("expired write leases become uncertain; SKIP LOCKED claims are exclusive and do not replay writes", async () => {
  const p = await newPlan();
  const ids = [randomUUID(), randomUUID()];
  for (const id of ids)
    await run("editor", t =>
      t.client.query(
        "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,session_id,operation,payload) VALUES($1,$2,$3,$4,$5,'pause',$6)",
        [
          f.workspace,
          id,
          p.id,
          f.actor.userId,
          f.actor.sessionId,
          { targets: [], action: "pause" },
        ]
      )
    );
  const [a, b] = await Promise.all([
    f.product.execution.authPool.query(
      "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
    ),
    f.product.execution.authPool.query(
      "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
    ),
  ]);
  assert.equal(a.rows.length, 1);
  assert.equal(b.rows.length, 1);
  assert.notEqual(a.rows[0].id, b.rows[0].id);
  await f.admin.query(
    "UPDATE gaia_business.marketing_jobs SET lease_until=now()-interval '1 minute' WHERE workspace_id=$1 AND id=ANY($2::uuid[])",
    [f.workspace, ids]
  );
  const next = await f.product.execution.authPool.query(
    "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
  );
  assert.equal(next.rows.length, 0);
  const states = (
    await f.admin.query(
      "SELECT state FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND id=ANY($2::uuid[])",
      [f.workspace, ids]
    )
  ).rows;
  assert(states.every(r => r.state === "uncertain"));
  await assert.rejects(
    f.app.query("SELECT gaia_business.claim_marketing_jobs(1)"),
    { code: "42501" }
  );
  await assert.rejects(
    f.product.execution.authPool.query(
      "SELECT * FROM gaia_business.remote_entities"
    ),
    { code: "42501" }
  );
});
