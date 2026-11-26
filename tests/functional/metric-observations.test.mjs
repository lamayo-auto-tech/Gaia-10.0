import { dropInventorySql, stripInventory } from "./inventory-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { commercialFixture } from "./commercial-fixture.mjs";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";
import { MetricObservations } from "../../server/dist/modules/marketing/metric-observations.js";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import {
  portableRecovery,
  decryptPortable,
  encryptPortable,
} from "../../desktop/portable-backup.mjs";

test("metric observations preserve full provenance, logical collection order, zero/absence, workspace isolation and append-only facts", async () => {
  const f = await commercialFixture(() => {
    throw new Error("No external calls in journal tests");
  });
  const run = fn => f.product.store.run(f.actor, f.workspace, "editor", fn);
  const observations = new MetricObservations();
  try {
    const plan = await run(t =>
      f.product.plans.create(t, reconstructionBlueprint(), randomUUID())
    );
    const integration = await run(t =>
      f.product.connections.save(
        t,
        {
          provider: "google_ads",
          label: "Journal test",
          clientId: "fixture",
          clientSecret: "fixture",
          refreshToken: "fixture",
          developerToken: "fixture-dev",
        },
        randomUUID()
      )
    );
    const day = plan.blueprint.startsOn;
    const input = {
      planId: plan.id,
      provider: "google_ads",
      accountId: "123",
      externalCampaignId: "customers/123/campaigns/999",
      integrationId: integration.id,
      credentialVersion: 1,
      currency: "BRL",
      timeZone: "America/Sao_Paulo",
      from: day,
      to: day,
    };
    const earlier = await run(t => observations.begin(t));
    const later = await run(t => observations.begin(t));
    const fresh = await run(t =>
      observations.record(t, { ...input, start: later, rows: [] })
    );
    assert.equal(fresh.latest, true);
    const previous = await run(t =>
      observations.record(t, {
        ...input,
        start: earlier,
        rows: [
          {
            date: day,
            impressions: "2",
            clicks: "1",
            costMicros: "9007199254740993000",
            conversions: null,
            revenueMicros: null,
            reach: null,
            frequency: null,
          },
        ],
      })
    );
    assert.equal(previous.latest, false);
    const data = await run(t =>
      t.client.query(
        "SELECT * FROM gaia_business.metric_observations ORDER BY collection_started_at DESC,collection_sequence DESC"
      )
    );
    assert.equal(data.rows[0].id, fresh.id);
    assert.deepEqual(data.rows[0].rows, []);
    assert.equal(data.rows[0].complete, true);
    assert.equal(data.rows[0].source_data_as_of, null);
    assert.equal(data.rows[0].currency, "BRL");
    assert.equal(data.rows[0].time_zone, "America/Sao_Paulo");
    assert.equal(data.rows[1].rows[0].costMicros, "9007199254740993000");
    assert(data.rows[0].collected_at >= data.rows[0].collection_started_at);
    await assert.rejects(
      run(t =>
        observations.record(t, {
          ...input,
          start: later,
          rows: [
            {
              date: day,
              impressions: "missing",
              clicks: "1",
              costMicros: "1",
              conversions: null,
              revenueMicros: null,
              reach: null,
              frequency: null,
            },
          ],
        })
      ),
      { code: "PROVIDER_UNAVAILABLE" }
    );
    assert.equal(
      (
        await run(t =>
          t.client.query(
            "SELECT count(*)::int AS n FROM gaia_business.metric_observations"
          )
        )
      ).rows[0].n,
      2
    );
    // Real concurrent transactions: an older collection waits behind a newer commit.
    const txNew = await f.app.connect(),
      txOld = await f.app.connect();
    try {
      for (const client of [txNew, txOld]) {
        await client.query("BEGIN");
        await client.query(
          "SELECT set_config('gaia.user_id',$1,true),set_config('gaia.workspace_id',$2,true)",
          [f.actor.userId, f.workspace]
        );
      }
      const tenant = client => ({
        actor: f.actor,
        workspaceId: f.workspace,
        role: "owner",
        client,
      });
      const newestStart = await observations.begin(tenant(txNew));
      const newest = await observations.record(tenant(txNew), {
        ...input,
        start: newestStart,
        rows: [],
      });
      const delayed = observations.record(tenant(txOld), {
        ...input,
        start: earlier,
        rows: [],
      });
      await txNew.query("COMMIT");
      assert.equal((await delayed).latest, false);
      await txOld.query("COMMIT");
      assert.equal(
        (
          await run(t =>
            t.client.query(
              "SELECT id FROM gaia_business.metric_observations ORDER BY collection_started_at DESC,collection_sequence DESC LIMIT 1"
            )
          )
        ).rows[0].id,
        newest.id
      );
    } finally {
      await txNew.query("ROLLBACK");
      await txOld.query("ROLLBACK");
      txNew.release();
      txOld.release();
    }
    await assert.rejects(
      run(t =>
        t.client.query(
          "UPDATE gaia_business.metric_observations SET currency='USD'"
        )
      ),
      { code: "PERMISSION_MISSING" }
    );
    await assert.rejects(
      run(t => t.client.query("DELETE FROM gaia_business.metric_observations")),
      { code: "PERMISSION_MISSING" }
    );
    const other = await f.product.workspaces.create(
      f.actor,
      "Separate metrics workspace",
      randomUUID()
    );
    const hidden = await f.product.store.run(f.actor, other.id, "read", t =>
      t.client.query("SELECT * FROM gaia_business.metric_observations")
    );
    assert.equal(hidden.rowCount, 0);
    await assert.rejects(
      f.product.store.run(f.actor, other.id, "editor", t =>
        observations.record(t, { ...input, start: later, rows: [] })
      ),
      { code: "DEPENDENCY_UNAVAILABLE" }
    );
  } finally {
    await f.close();
  }
});

test(
  "schema 0011 upgrade leaves legacy facts unassigned and portable 0012 preserves journal/context, while exact 0011 prefix restores empty",
  { timeout: 120000 },
  async () => {
    const f = await commercialFixture();
    const run = fn => f.product.store.run(f.actor, f.workspace, "editor", fn);
    const observations = new MetricObservations();
    try {
      const plan = await run(t =>
        f.product.plans.create(t, reconstructionBlueprint(), randomUUID())
      );
      const integration = await run(t =>
        f.product.connections.save(
          t,
          {
            provider: "google_ads",
            label: "Upgrade journal",
            clientId: "fixture",
            clientSecret: "fixture",
            refreshToken: "fixture",
            developerToken: "fixture-dev",
          },
          randomUUID()
        )
      );
      await f.admin.query(
        dropInventorySql +
          "DROP TABLE gaia_business.metric_observations; DROP SEQUENCE gaia_business.metric_collection_sequence; DELETE FROM gaia_m0.schema_migrations WHERE version IN ('0012','0013','0014','0015','0016','0017','0018')"
      );
      let backupRequired = false;
      const upgraded = await migrateAll(
        f.native.adminUrl,
        f.native.credentials.app,
        f.security.authPassword,
        async ({ from, to }) => {
          assert.equal(from, "0011");
          assert.equal(to, "0018");
          backupRequired = true;
        }
      );
      assert.equal(backupRequired, true);
      assert.equal(upgraded.version, "0018");
      assert.equal(
        (
          await run(t =>
            t.client.query(
              "SELECT count(*)::int AS n FROM gaia_business.metric_observations"
            )
          )
        ).rows[0].n,
        0
      );
      assert.equal(
        (await run(t => f.product.plans.row(t, plan.id))).version,
        plan.version
      );
      const start = await run(t => observations.begin(t));
      const saved = await run(t =>
        observations.record(t, {
          planId: plan.id,
          provider: "google_ads",
          accountId: "123",
          externalCampaignId: "customers/123/campaigns/9",
          integrationId: integration.id,
          credentialVersion: 1,
          currency: "USD",
          timeZone: "America/New_York",
          from: plan.blueprint.startsOn,
          to: plan.blueprint.endsOn,
          start,
          rows: [],
        })
      );
      const pass = "Journal isolated portable password 2026!";
      const recover = root =>
        portableRecovery({
          connectionString: f.native.adminUrl,
          root,
          profileRoot: f.native.dataRoot,
          security: f.security,
          secretStore: f.native.secretStore,
          appPassword: f.native.credentials.app,
        });
      const bytes = await recover(f.native.dataRoot).export(pass);
      const packageData = await decryptPortable(bytes, pass);
      assert.equal(packageData.ledger.at(-1).version, "0018");
      assert.equal(
        packageData.data["gaia_business.metric_observations"][0].id,
        saved.id
      );
      const inspect = async (bytes, label, expectedRows) => {
        const root = join(f.native.root, label);
        assert.equal(
          (await recover(root).restore(bytes, pass)).restartRequired,
          true
        );
        const name = JSON.parse(
          await readFile(join(root, "active-profile.json"), "utf8")
        ).database;
        const url = new URL(f.native.adminUrl);
        url.pathname = "/" + name;
        const db = new pg.Pool({ connectionString: url.href });
        try {
          const restored = await db.query(
            "SELECT * FROM gaia_business.metric_observations"
          );
          assert.equal(restored.rowCount, expectedRows);
          if (expectedRows) {
            assert.equal(restored.rows[0].currency, "USD");
            assert.equal(restored.rows[0].time_zone, "America/New_York");
            assert.equal(restored.rows[0].id, saved.id);
          }
          const sequence = (
            await db.query(
              "SELECT nextval('gaia_business.metric_collection_sequence')::text AS n"
            )
          ).rows[0].n;
          assert(BigInt(sequence) > BigInt(expectedRows ? start.sequence : 0));
        } finally {
          await db.end();
        }
      };
      await inspect(bytes, "journal-current", 1);
      const legacy = globalThis.structuredClone(packageData);
      legacy.ledger = legacy.ledger.slice(0, 11);
      stripInventory(legacy.data);
      delete legacy.data["gaia_business.metric_observations"];
      await inspect(await encryptPortable(legacy, pass), "journal-legacy11", 0);
      legacy.ledger[10].checksum = "0".repeat(64);
      await assert.rejects(
        recover(join(f.native.root, "journal-drift")).restore(
          await encryptPortable(legacy, pass),
          pass
        ),
        { message: "DESKTOP_PORTABLE_BACKUP_INVALID" }
      );
    } finally {
      await f.close();
    }
  }
);

test("execution sync checks fresh account context, preserves legacy currency, rejects mismatched identity and never commits partial/failed data", async () => {
  let mode = "success",
    accountReads = 0,
    insightReads = 0,
    currentCurrency = "USD",
    day;
  const f = await commercialFixture(async url => {
    const endpoint = new URL(url);
    if (endpoint.pathname.endsWith("/act_123")) {
      accountReads++;
      return Response.json({
        id: mode === "mismatch" ? "act_999" : "act_123",
        name: "Current account",
        currency: currentCurrency,
        timezone_name: "America/New_York",
        account_status: 1,
      });
    }
    if (endpoint.pathname.endsWith("/999/insights")) {
      insightReads++;
      if (mode === "failure") throw new Error("Fixture network interruption");
      if (mode === "partial" && endpoint.searchParams.has("after"))
        return Response.json(
          { error: { message: "Fixture unavailable" } },
          { status: 503 }
        );
      return Response.json({
        data: [
          { date_start: day, impressions: "25", clicks: "2", spend: "1.25" },
        ],
        ...(mode === "partial"
          ? {
              paging: {
                next: "https://graph.facebook.com/next",
                cursors: { after: "fixture-next" },
              },
            }
          : {}),
      });
    }
    throw new Error("Unexpected fixture destination");
  });
  const run = fn => f.product.store.run(f.actor, f.workspace, "editor", fn);
  try {
    const blueprint = reconstructionBlueprint();
    blueprint.platforms[0].provider = "meta";
    blueprint.platforms[0].groups[0].keywords = [];
    const plan = await run(t =>
      f.product.plans.create(t, blueprint, randomUUID())
    );
    day = blueprint.startsOn;
    const connection = await run(t =>
      f.product.connections.save(
        t,
        {
          provider: "meta",
          label: "Current account fixture",
          accessToken: "fixture-token",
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
          {
            id: "act_123",
            name: "Old account metadata",
            currency: "BRL",
            timeZone: "UTC",
          },
        ]),
      ]
    );
    const target = {
      provider: "meta",
      integrationId: connection.id,
      accountId: "act_123",
      pageId: null,
      pixelId: null,
      groups: [],
      credentialVersion: connection.credentialVersion,
      integrationVersion: connection.version,
      account: { id: "act_123", currency: "BRL", timeZone: "UTC" },
      locations: {},
    };
    await f.admin.query(
      "UPDATE gaia_business.campaign_plans SET state='paused' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, plan.id]
    );
    await f.admin.query(
      "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,'meta',$3,'act_123','999','paused',7000,'BRL',$4,$5)",
      [
        f.workspace,
        plan.id,
        connection.id,
        target,
        connection.credentialVersion,
      ]
    );
    await f.admin.query(
      "INSERT INTO gaia_business.metrics_daily(workspace_id,plan_id,provider,day,impressions,clicks,cost_micros,source_hash) VALUES($1,$2,'meta',$3,100,1,123,$4)",
      [f.workspace, plan.id, day, "a".repeat(64)]
    );
    const payload = await run(t =>
      f.product.execution.actionPayload(t, plan.id, {
        version: plan.version,
        action: "sync_metrics",
        dailyBudgetMinor: null,
        from: day,
        to: day,
      })
    );
    const context = await f.product.execution.context(
      f.actor,
      f.workspace,
      plan.id,
      payload,
      payload.targets[0]
    );
    const remote = (
      await run(t => f.product.execution.remoteRows(t, plan.id))
    )[0];
    const job = {
      workspace_id: f.workspace,
      id: randomUUID(),
      plan_id: plan.id,
      actor_id: f.actor.userId,
      session_id: f.actor.sessionId,
      operation: "sync_metrics",
      payload,
    };
    await f.product.execution.sync(job, context, remote);
    assert.equal(accountReads, 1);
    assert.equal(insightReads, 1);
    const snapshot = (
      await run(t =>
        t.client.query("SELECT * FROM gaia_business.metric_observations")
      )
    ).rows[0];
    assert.equal(snapshot.currency, "USD");
    assert.equal(snapshot.time_zone, "America/New_York");
    assert.equal(snapshot.rows[0].costMicros, "1250000");
    assert.equal(snapshot.source_data_as_of, null);
    assert.equal(snapshot.credential_version, connection.credentialVersion);
    assert.equal(
      (
        await run(t =>
          t.client.query("SELECT cost_micros FROM gaia_business.metrics_daily")
        )
      ).rows[0].cost_micros,
      "123"
    );
    // A timezone-only change must also avoid relabeling/replacing legacy rows.
    currentCurrency = "BRL";
    await f.product.execution.sync(job, context, remote);
    assert.equal(
      (
        await run(t =>
          t.client.query(
            "SELECT currency,time_zone FROM gaia_business.metric_observations ORDER BY collection_started_at DESC,collection_sequence DESC LIMIT 1"
          )
        )
      ).rows[0].currency,
      "BRL"
    );
    assert.equal(
      (
        await run(t =>
          t.client.query("SELECT cost_micros FROM gaia_business.metrics_daily")
        )
      ).rows[0].cost_micros,
      "123"
    );
    mode = "mismatch";
    await assert.rejects(f.product.execution.sync(job, context, remote), {
      code: "RESOURCE_NOT_VERIFIED",
    });
    assert.equal(insightReads, 2);
    for (const outcome of ["partial", "failure"]) {
      mode = outcome;
      await assert.rejects(f.product.execution.sync(job, context, remote));
    }
    assert.equal(
      (
        await run(t =>
          t.client.query(
            "SELECT count(*)::int AS n FROM gaia_business.metric_observations"
          )
        )
      ).rows[0].n,
      2
    );
    assert.equal(
      (
        await run(t =>
          t.client.query(
            "SELECT count(*)::int AS n FROM gaia_business.metric_sync_runs"
          )
        )
      ).rows[0].n,
      0
    );
    assert.equal(
      (
        await run(t =>
          t.client.query("SELECT cost_micros FROM gaia_business.metrics_daily")
        )
      ).rows[0].cost_micros,
      "123"
    );
  } finally {
    await f.close();
  }
});
