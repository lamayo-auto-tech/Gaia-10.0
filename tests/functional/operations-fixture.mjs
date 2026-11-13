import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";

export async function operationFixture() {
  let calls = 0;
  const f = await commercialFixture(() => {
    calls++;
    throw new Error("No provider effects allowed in local operation tests");
  });
  const run = fn => f.product.store.run(f.actor, f.workspace, "owner", fn);
  const connection = await run(t =>
    f.product.connections.save(
      t,
      {
        provider: "google_ads",
        label: "Operation fixture",
        clientId: "fixture",
        clientSecret: "fixture",
        refreshToken: "fixture",
        developerToken: "fixture",
      },
      randomUUID()
    )
  );
  await f.admin.query(
    "UPDATE gaia_business.integrations SET status='connected',accounts=$3 WHERE workspace_id=$1 AND id=$2",
    [
      f.workspace,
      connection.id,
      JSON.stringify([
        { id: "123", name: "Fixture", currency: "BRL", timeZone: "UTC" },
      ]),
    ]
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
        workspaceDailyCapMinor: "100000",
        campaignDailyCapMinor: "50000",
        accountDailyCaps: [
          {
            provider: "google_ads",
            accountId: "123",
            currency: "BRL",
            dailyCapMinor: "100000",
          },
        ],
      },
      randomUUID()
    )
  );
  await run(t => f.product.policies.globalSwitch(t, false, randomUUID()));
  async function plan(name, state = "active") {
    const blueprint = reconstructionBlueprint();
    blueprint.name = name;
    const p = await run(t =>
      f.product.plans.create(t, blueprint, randomUUID())
    );
    const target = {
      provider: "google_ads",
      accountId: "123",
      integrationId: connection.id,
      pageId: null,
      pixelId: null,
      groups: [],
      credentialVersion: connection.credentialVersion,
      integrationVersion: connection.version,
      account: { id: "123", currency: "BRL", timeZone: "UTC" },
      locations: {},
    };
    await f.admin.query(
      "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,'google_ads',$3,'123',$4,$5,7000,'BRL',$6,$7)",
      [
        f.workspace,
        p.id,
        connection.id,
        "customers/123/campaigns/" +
          (
            await f.admin.query(
              "SELECT count(*)+100 AS n FROM gaia_business.remote_campaigns"
            )
          ).rows[0].n,
        state === "archived" ? "active" : state,
        target,
        connection.credentialVersion,
      ]
    );
    await f.admin.query(
      "UPDATE gaia_business.campaign_plans SET state=$3 WHERE workspace_id=$1 AND id=$2",
      [f.workspace, p.id, state]
    );
    const destinations = await run(t => f.product.destinations.list(t, p.id));
    return {
      planId: p.id,
      version: p.version,
      destinationIds: destinations.items.map(d => d.id),
      dailyBudgetMinor: null,
      from: null,
      to: null,
    };
  }
  return { ...f, run, plan, connection, calls: () => calls };
}
