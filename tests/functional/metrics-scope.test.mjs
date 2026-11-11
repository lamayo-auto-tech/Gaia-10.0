import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";

test("cross-platform conversions are not consolidated and filtered CSV preserves scope and unknown provenance", async () => {
  const f = await commercialFixture(() => {
    throw new Error("No external requests allowed");
  });
  const run = operation =>
    f.product.store.run(f.actor, f.workspace, "editor", operation);
  try {
    const blueprint = reconstructionBlueprint();
    const meta = globalThis.structuredClone(blueprint.platforms[0]);
    meta.provider = "meta";
    meta.groups[0].keywords = [];
    blueprint.platforms.push(meta);
    const plan = await run(t =>
      f.product.plans.create(t, blueprint, randomUUID())
    );
    const connection = await run(t =>
      f.product.connections.save(
        t,
        {
          provider: "google_ads",
          label: "Fixture only",
          clientId: "fixture",
          clientSecret: "fixture",
          refreshToken: "fixture",
          developerToken: "fixture",
        },
        randomUUID()
      )
    );
    for (const provider of ["meta", "google_ads"]) {
      await f.admin.query(
        "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,$3,$4,'fixture','fixture','paused',7000,'BRL','{}',1)",
        [f.workspace, plan.id, provider, connection.id]
      );
      await f.admin.query(
        "INSERT INTO gaia_business.metrics_daily(workspace_id,plan_id,provider,day,impressions,clicks,cost_micros,conversions,revenue_micros,source_hash) VALUES($1,$2,$3,$4,100,5,1000000,2,4000000,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')",
        [f.workspace, plan.id, provider, blueprint.startsOn]
      );
    }
    const report = await run(t =>
      f.product.metrics.report(t, plan.id, blueprint.startsOn, blueprint.endsOn)
    );
    assert.equal(report.totalImpressions, "200");
    assert.equal(report.conversionComparability, "not_comparable");
    for (const key of [
      "totalConversions",
      "totalRevenueMicros",
      "cpaMicros",
      "roas",
    ])
      assert.equal(report[key], null);
    const filtered = await run(t =>
      f.product.metrics.report(
        t,
        plan.id,
        blueprint.startsOn,
        blueprint.endsOn,
        "meta"
      )
    );
    assert.equal(filtered.days.length, 1);
    assert.equal(filtered.totalConversions, "2.000000");
    assert.equal(filtered.providerFilter, "meta");
    assert.equal(filtered.conversionComparability, "unknown");
    const csv = f.product.metrics.csv(filtered);
    assert(csv.includes('"BRL"'));
    assert(csv.includes('"meta"'));
    assert(csv.includes('"unknown"'));
    assert(csv.includes(blueprint.startsOn));
    assert(csv.includes("Origem histórica"));
    // Spreadsheet formula payload, including leading whitespace, stays inert.
    const malicious = globalThis.structuredClone(filtered);
    malicious.days[0].date = "  =1+1";
    assert(f.product.metrics.csv(malicious).includes('"\'  =1+1"'));
    await assert.rejects(
      run(t =>
        f.product.metrics.report(
          t,
          plan.id,
          blueprint.startsOn,
          blueprint.endsOn,
          "spotify"
        )
      ),
      { code: "INVALID_INPUT" }
    );
  } finally {
    await f.close();
  }
});
