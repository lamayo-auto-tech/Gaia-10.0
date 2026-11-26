import { dropInventorySql, stripInventory } from "./inventory-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import pg from "pg";
import { commercialFixture } from "./commercial-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { conforms } from "../../server/dist/http/contracts.js";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import { backupBeforeUpgrade } from "../../desktop/backup.mjs";
import {
  portableRecovery,
  encryptPortable,
  decryptPortable,
} from "../../desktop/portable-backup.mjs";
const day = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
}).format(new Date());
const blueprint = {
  name: "Campanha real de teste isolado",
  goal: "traffic",
  currency: "BRL",
  startsOn: day,
  endsOn: day,
  landingUrl: "https://www.amazon.com.br/oferta",
  summary: "Contrato de campanha complexa, sem chamadas externas.",
  specialCategory: "NONE",
  platforms: [
    {
      provider: "meta",
      dailyBudgetMinor: "3000",
      groups: [
        {
          name: "Grupo Brasil",
          audience: "Pessoas adultas no Brasil",
          audienceMode: "broad",
          ageMin: 18,
          ageMax: 65,
          countryCodes: ["BR"],
          locationQueries: [],
          maxCpcMinor: "100",
          keywords: [],
          negativeKeywords: [],
          ads: [
            {
              name: "Variação A",
              headlines: [
                "Conheça a oferta",
                "Veja os detalhes",
                "Escolha seu produto",
              ],
              descriptions: [
                "Acesse o site e conheça os detalhes.",
                "Compare as opções e saiba mais.",
              ],
              primaryText: "Conheça as opções disponíveis no site.",
              callToAction: "LEARN_MORE",
              imageAssetId: null,
            },
          ],
        },
      ],
    },
  ],
};

let f,
  calls = 0;
const tenant = fn => f.product.store.run(f.actor, f.workspace, "editor", fn);
const makePlan = () =>
  tenant(t =>
    f.product.plans.create(
      t,
      globalThis.structuredClone(blueprint),
      randomUUID()
    )
  );
const destinations = id => tenant(t => f.product.destinations.list(t, id));
test.before(async () => {
  f = await commercialFixture(async () => {
    calls++;
    throw new Error("Unexpected external request");
  });
});
test.after(async () => {
  await f?.close();
});
test("M0: catalog uses cached connection facts, preserves provider restrictions and exposes no credentials", async () => {
  const before = calls;
  let c = await tenant(t =>
    f.product.connections.save(
      t,
      {
        provider: "meta",
        label: "M0 fixture",
        accessToken: "m0-secret-fixture-only",
      },
      randomUUID()
    )
  );
  let registry = await tenant(t => f.product.registry.list(t));
  assert(conforms("AdPlatformList", registry));
  assert.equal(
    registry.items.find(x => x.id === "meta").access,
    "needs_verification"
  );
  await f.admin.query(
    "UPDATE gaia_business.integrations SET status='connected',checked_at=now(),accounts=$1 WHERE workspace_id=$2 AND id=$3",
    [
      JSON.stringify([{ id: "act_123", name: "Fixture account" }]),
      f.workspace,
      c.id,
    ]
  );
  registry = await tenant(t => f.product.registry.list(t));
  const meta = registry.items.find(x => x.id === "meta");
  assert.equal(meta.verifiedConnections, 1);
  assert.equal(meta.discoveredAccounts, 1);
  assert.equal(meta.access, "verification_snapshot");
  for (const id of ["tiktok_ads", "spotify_ads"]) {
    const item = registry.items.find(x => x.id === id);
    assert.equal(item.access, "not_configured");
    assert(
      item.capabilities.some(
        c =>
          c.operation === "account_discovery" &&
          c.implementation === "implemented"
      )
    );
    assert(
      !conforms("ConnectionCreate", {
        provider: id,
        label: "Forbidden",
        apiKey: "fixture",
      })
    );
  }
  assert(!JSON.stringify(registry).includes("m0-secret"));
  c = await tenant(t => f.product.connections.row(t, c.id));
  await tenant(t =>
    f.product.connections.disconnect(t, c.id, c.version, randomUUID())
  );
  registry = await tenant(t => f.product.registry.list(t));
  assert.equal(
    registry.items.find(x => x.id === "meta").verifiedConnections,
    0
  );
  assert.equal(calls, before);
});
test("M0: destination identity survives edits, removal and re-addition; RLS prevents foreign reads and direct writes", async () => {
  let plan = await makePlan();
  const first = (await destinations(plan.id)).items[0];
  assert.equal(first.publication, "not_confirmed");
  assert.equal(first.access, "not_bound");
  assert(conforms("CampaignDestinationList", await destinations(plan.id)));
  const changed = globalThis.structuredClone(blueprint);
  changed.platforms[0].provider = "google_ads";
  changed.platforms[0].groups[0].keywords = [
    { text: "produto", match: "PHRASE" },
  ];
  plan = await tenant(t =>
    f.product.plans.save(t, plan.id, changed, plan.version, randomUUID())
  );
  assert.equal((await destinations(plan.id)).items[0].provider, "google_ads");
  plan = await tenant(t =>
    f.product.plans.save(t, plan.id, blueprint, plan.version, randomUUID())
  );
  assert.equal((await destinations(plan.id)).items[0].id, first.id);
  await assert.rejects(
    tenant(t =>
      t.client.query(
        "UPDATE gaia_business.campaign_destinations SET selected=false"
      )
    ),
    { code: "PERMISSION_MISSING" }
  );
  await assert.rejects(
    tenant(t =>
      t.client.query(
        "INSERT INTO gaia_business.campaign_destinations(workspace_id,plan_id,provider) VALUES($1,$2,'meta')",
        [f.workspace, plan.id]
      )
    ),
    { code: "PERMISSION_MISSING" }
  );
  await assert.rejects(
    tenant(t =>
      t.client.query("SELECT gaia_business.sync_campaign_destinations()")
    ),
    { code: "PERMISSION_MISSING" }
  );
  const other = await f.product.workspaces.create(
    f.actor,
    "Another workspace",
    randomUUID()
  );
  const unseen = await f.product.store.run(f.actor, other.id, "read", t =>
    t.client.query(
      "SELECT * FROM gaia_business.campaign_destinations WHERE workspace_id=$1",
      [f.workspace]
    )
  );
  assert.equal(unseen.rowCount, 0);
  await assert.rejects(
    f.product.store.run(f.actor, other.id, "read", t =>
      f.product.destinations.list(t, plan.id)
    ),
    { code: "NOT_FOUND" }
  );
});
test("M0: partial resources and ambiguous writes remain distinct from confirmed configuration, moderation and delivery", async () => {
  const plan = await makePlan(),
    integration = await tenant(t =>
      f.product.connections.save(
        t,
        {
          provider: "meta",
          label: "Projection fixture",
          accessToken: "fixture-projection-secret",
        },
        randomUUID()
      )
    ),
    job = randomUUID();
  await f.admin.query(
    "INSERT INTO gaia_business.remote_entities(workspace_id,plan_id,provider,entity_key,external_id,integration_id,account_id,credential_version) VALUES($1,$2,'meta','campaign','remote-321',$3,'act_123',1)",
    [f.workspace, plan.id, integration.id]
  );
  let d = (await destinations(plan.id)).items[0];
  assert.equal(d.publication, "partial_resources");
  assert.equal(d.confirmedResourceCount, 1);
  assert.equal(d.externalCampaignId, null);
  await f.admin.query(
    "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,operation,state,payload) VALUES($1,$2,$3,$4,'publish','uncertain',$5)",
    [
      f.workspace,
      job,
      plan.id,
      f.actor.userId,
      { targets: [{ provider: "meta" }, { provider: "google_ads" }] },
    ]
  );
  await f.admin.query(
    "INSERT INTO gaia_business.marketing_steps(workspace_id,job_id,key,label,state,request_hash) VALUES($1,$2,'meta:adset','Fixture','uncertain',$3)",
    [f.workspace, job, "a".repeat(64)]
  );
  d = (await destinations(plan.id)).items[0];
  assert.equal(d.publication, "unconfirmed");
  assert.equal(d.latestOperation.scope, "legacy_shared");
  assert.equal(d.latestOperation.state, "uncertain");
  await f.admin.query(
    "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version,last_checked_at) VALUES($1,$2,'meta',$3,'act_123','remote-321','active',3000,'BRL','{}',1,now())",
    [f.workspace, plan.id, integration.id]
  );
  d = (await destinations(plan.id)).items[0];
  assert.equal(d.publication, "confirmed");
  assert.equal(d.configuration, "active");
  assert.equal(d.moderation, "not_reported");
  assert.equal(d.delivery, "not_reported");
  assert(conforms("CampaignDestinationList", await destinations(plan.id)));
  assert.equal(calls, 0);
});
test(
  "M0: upgrade from schema 0008 verifies encrypted backup, preserves old rows and jobs, then backfills destinations",
  { timeout: 120000 },
  async () => {
    // Only this disposable test database is reduced to the exact previous schema.
    const plan = await makePlan();
    await f.admin.query(
      dropInventorySql +
        "DROP TABLE gaia_business.metric_observations; DROP SEQUENCE gaia_business.metric_collection_sequence; DROP TRIGGER sync_campaign_destinations ON gaia_business.campaign_plans; DROP FUNCTION gaia_business.sync_campaign_destinations(); DROP TABLE gaia_business.campaign_destinations; ALTER TABLE gaia_business.policies DROP COLUMN account_daily_caps; DELETE FROM gaia_m0.schema_migrations WHERE version IN ('0009','0010','0011','0012','0013','0014','0015','0016','0017','0018')"
    );
    const oldTables = (
      await f.admin.query(
        "SELECT schemaname||'.'||tablename AS name FROM pg_tables WHERE schemaname IN ('gaia_business','gaia_identity') ORDER BY 1"
      )
    ).rows.map(x => x.name);
    const snapshot = async () =>
      Promise.all(
        oldTables.map(
          async name =>
            (
              await f.admin.query(
                "SELECT to_jsonb(t) AS row FROM " +
                  name +
                  " t ORDER BY to_jsonb(t)::text"
              )
            ).rows
        )
      );
    for (const state of ["queued", "running"]) {
      const id = randomUUID();
      await f.admin.query(
        "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,operation,state,payload,lease_token,lease_until) VALUES($1,$2,$3,$4,'publish',$5,$6,$7,now()+interval '1 hour')",
        [
          f.workspace,
          id,
          plan.id,
          f.actor.userId,
          state,
          { targets: [{ provider: "meta" }] },
          state === "running" ? randomUUID() : null,
        ]
      );
      await f.admin.query(
        "INSERT INTO gaia_business.marketing_steps(workspace_id,job_id,key,label,state,request_hash) VALUES($1,$2,'meta:campaign','Migration fixture',$3,$4)",
        [
          f.workspace,
          id,
          state === "running" ? "sending" : "pending",
          "b".repeat(64),
        ]
      );
    }
    const old = await snapshot();
    let backup;
    const result = await migrateAll(
      f.native.adminUrl,
      f.native.credentials.app,
      f.security.authPassword,
      async ({ from, to }) => {
        assert.equal(from, "0008");
        assert.equal(to, "0018");
        backup = await backupBeforeUpgrade({
          connectionString: f.native.adminUrl,
          binaryRoot: resolve(
            ".local/desktop-downloads/postgres-tools-" +
              (process.platform === "win32" ? "windows" : "linux"),
            "bin"
          ),
          backupRoot: join(f.native.root, "m0-backups"),
          security: f.security,
          from,
          to,
        });
      }
    );
    assert.equal(result.version, "0018");
    assert.equal(backup.restoreVerified, true);
    const manifest = JSON.parse(
      await readFile(backup.file + ".manifest.json", "utf8")
    );
    assert.equal(manifest.originalDatabaseModified, false);
    assert.deepEqual(await snapshot(), old);
    const d = (await destinations(plan.id)).items[0];
    assert.equal(d.publication, "unconfirmed");
    assert.equal(d.externalCampaignId, null);
    const oldPlan = (
      await f.admin.query(
        "SELECT id,version,blueprint FROM gaia_business.campaign_plans WHERE id=$1",
        [plan.id]
      )
    ).rows[0];
    assert.equal(oldPlan.id, plan.id);
    assert.equal(oldPlan.version, plan.version);
    assert.deepEqual(oldPlan.blueprint, plan.blueprint);
    assert.equal(calls, 0);
  }
);
test(
  "portable 0011 and legacy 0010/0009 preserve destination IDs; 0008 derives mappings; drift is rejected",
  { timeout: 120000 },
  async () => {
    const recovery = portableRecovery({
        connectionString: f.native.adminUrl,
        root: f.native.dataRoot,
        profileRoot: f.native.dataRoot,
        security: f.security,
        secretStore: f.native.secretStore,
        appPassword: f.native.credentials.app,
      }),
      pass = "M0-isolated-recovery-password-2026!";
    const bytes = await recovery.export(pass),
      current = await decryptPortable(bytes, pass);
    assert.equal(current.ledger.at(-1).version, "0018");
    const original = current.data["gaia_business.campaign_destinations"];
    assert(original.length > 0);
    const restoreInto = async (content, label) => {
      const root = join(f.native.root, label);
      const target = portableRecovery({
        connectionString: f.native.adminUrl,
        root,
        profileRoot: f.native.dataRoot,
        security: f.security,
        secretStore: f.native.secretStore,
        appPassword: f.native.credentials.app,
      });
      assert.equal((await target.restore(content, pass)).restartRequired, true);
      return JSON.parse(
        await readFile(join(root, "active-profile.json"), "utf8")
      ).database;
    };
    const legacy10 = globalThis.structuredClone(current);
    legacy10.ledger = legacy10.ledger.slice(0, 10);
    stripInventory(legacy10.data);
    delete legacy10.data["gaia_business.metric_observations"];
    const restored10 = await restoreInto(
      await encryptPortable(legacy10, pass),
      "version10-restored"
    );
    const version10Url = new URL(f.native.adminUrl);
    version10Url.pathname = "/" + restored10;
    const version10Pool = new pg.Pool({ connectionString: version10Url.href });
    try {
      assert.equal(
        (
          await version10Pool.query(
            "SELECT max(version) AS version FROM gaia_m0.schema_migrations"
          )
        ).rows[0].version,
        "0018"
      );
      assert.deepEqual(
        (
          await version10Pool.query(
            "SELECT id FROM gaia_business.campaign_destinations ORDER BY id"
          )
        ).rows.map(row => row.id),
        original.map(row => row.id).sort()
      );
    } finally {
      await version10Pool.end();
    }
    const legacy9 = globalThis.structuredClone(current);
    legacy9.ledger = legacy9.ledger.slice(0, 9);
    stripInventory(legacy9.data);
    delete legacy9.data["gaia_business.metric_observations"];
    for (const policy of legacy9.data["gaia_business.policies"])
      delete policy.account_daily_caps;
    const restored9 = await restoreInto(
      await encryptPortable(legacy9, pass),
      "version9-restored"
    );
    const version9Url = new URL(f.native.adminUrl);
    version9Url.pathname = "/" + restored9;
    const version9Pool = new pg.Pool({ connectionString: version9Url.href });
    try {
      const ids = (
        await version9Pool.query(
          "SELECT id FROM gaia_business.campaign_destinations ORDER BY id"
        )
      ).rows.map(r => r.id);
      assert.deepEqual(ids, original.map(r => r.id).sort());
      assert(
        (
          await version9Pool.query(
            "SELECT account_daily_caps FROM gaia_business.policies"
          )
        ).rows.every(
          r =>
            Array.isArray(r.account_daily_caps) &&
            r.account_daily_caps.length === 0
        )
      );
    } finally {
      await version9Pool.end();
    }
    const restored = await restoreInto(bytes, "current-restored");
    const db = new URL(f.native.adminUrl);
    db.pathname = "/" + restored;
    const pool = new pg.Pool({ connectionString: db.href });
    try {
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM gaia_business.marketing_jobs WHERE state IN ('queued','running')"
          )
        ).rows[0].n,
        0
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM gaia_business.marketing_steps WHERE state='sending'"
          )
        ).rows[0].n,
        0
      );

      assert.deepEqual(
        (
          await pool.query(
            "SELECT id FROM gaia_business.campaign_destinations ORDER BY id"
          )
        ).rows.map(x => x.id),
        original.map(x => x.id).sort()
      );
    } finally {
      await pool.end();
    }
    const old = globalThis.structuredClone(current);
    old.ledger = old.ledger.slice(0, 8);
    stripInventory(old.data);
    delete old.data["gaia_business.metric_observations"];
    delete old.data["gaia_business.campaign_destinations"];
    const restoredOld = await restoreInto(
      await encryptPortable(old, pass),
      "old-restored"
    );
    db.pathname = "/" + restoredOld;
    const oldPool = new pg.Pool({ connectionString: db.href });
    try {
      assert.equal(
        (
          await oldPool.query(
            "SELECT count(*)::int AS n FROM gaia_business.campaign_destinations WHERE selected"
          )
        ).rows[0].n,
        original.filter(x => x.selected).length
      );
    } finally {
      await oldPool.end();
    }
    for (const change of [
      p => {
        p.ledger[7].checksum = "bad";
      },
      p => {
        p.data["gaia_business.future_table"] = [];
      },
      p => {
        p.ledger.push({ version: "0010", checksum: "bad" });
      },
    ]) {
      const invalid = globalThis.structuredClone(current);
      change(invalid);
      await assert.rejects(
        recovery.restore(await encryptPortable(invalid, pass), pass, {
          activate: false,
        })
      );
    }
    const sourceAfter = await recovery
      .export(pass)
      .then(b => decryptPortable(b, pass));
    assert.deepEqual(
      sourceAfter.data["gaia_business.marketing_jobs"],
      current.data["gaia_business.marketing_jobs"]
    );
    assert.deepEqual(
      sourceAfter.data["gaia_business.marketing_steps"],
      current.data["gaia_business.marketing_steps"]
    );
    const oldWithNewTable = globalThis.structuredClone(old);
    oldWithNewTable.data["gaia_business.campaign_destinations"] = [];
    await assert.rejects(
      recovery.restore(await encryptPortable(oldWithNewTable, pass), pass, {
        activate: false,
      })
    );
    assert.deepEqual(
      (await recovery.export(pass).then(b => decryptPortable(b, pass))).data[
        "gaia_business.campaign_destinations"
      ],
      original
    );
  }
);
test("M0: HTTP endpoints require live membership, honor analyst reads, reject unsupported connections and sanitize database failures", async () => {
  const database = createDatabase(
      { databaseUrl: f.native.appUrl, poolMax: 2, dbTimeoutMs: 1000 },
      true
    ),
    server = createApp(database, undefined, f.product).listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const get = async (path, authorized = true) => {
    const r = await fetch(origin + "/api/v1" + path, {
      headers: authorized
        ? { Authorization: "Bearer " + f.login.body.accessToken }
        : {},
    });
    return { status: r.status, body: await r.json() };
  };
  try {
    const base = "/workspaces/" + f.workspace,
      plan = await makePlan();
    assert.equal((await get(base + "/ad-platforms", false)).status, 401);
    let r = await get(base + "/ad-platforms");
    assert.equal(r.status, 200);
    assert(conforms("AdPlatformList", r.body));
    r = await get(base + "/plans/" + plan.id + "/destinations");
    assert.equal(r.status, 200);
    assert(conforms("CampaignDestinationList", r.body));
    assert.equal(
      (await get("/workspaces/" + randomUUID() + "/ad-platforms")).status,
      404
    );
    assert.equal(
      (await get(base + "/plans/" + randomUUID() + "/destinations")).status,
      404
    );
    assert.equal((await get(base + "/plans/invalid/destinations")).status, 422);
    for (const provider of ["tiktok_ads", "spotify_ads"]) {
      const unsupported = await fetch(
        origin + "/api/v1" + base + "/integrations",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + f.login.body.accessToken,
            Origin: origin,
            "Content-Type": "application/json",
            "Idempotency-Key": randomUUID(),
          },
          body: JSON.stringify({
            provider,
            label: "Unsupported",
            accessToken: "fixture",
          }),
        }
      );
      assert.equal(unsupported.status, 422);
    }
    const coOwner = randomUUID();
    await f.admin.query(
      "INSERT INTO gaia_identity.users(id,email,name,password_hash) SELECT $1,'m0-coowner@example.invalid','Fixture co-owner',password_hash FROM gaia_identity.users WHERE id=$2",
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
    try {
      assert.equal((await get(base + "/ad-platforms")).status, 200);
      assert.equal(
        (await get(base + "/plans/" + plan.id + "/destinations")).status,
        200
      );
      await assert.rejects(
        tenant(t => f.product.plans.create(t, blueprint, randomUUID())),
        { code: "PERMISSION_MISSING" }
      );
    } finally {
      await f.admin.query(
        "UPDATE gaia_business.memberships SET role='owner' WHERE workspace_id=$1 AND user_id=$2",
        [f.workspace, f.actor.userId]
      );
    }
    await f.admin.query(
      "ALTER TABLE gaia_business.campaign_destinations RENAME TO destinations_unavailable"
    );
    try {
      r = await get(base + "/plans/" + plan.id + "/destinations");
      assert.equal(r.status, 503);
      assert.equal(r.body.code, "DEPENDENCY_UNAVAILABLE");
      assert(!JSON.stringify(r.body).includes("destinations_unavailable"));
    } finally {
      await f.admin.query(
        "ALTER TABLE gaia_business.destinations_unavailable RENAME TO campaign_destinations"
      );
    }
    assert.equal(calls, 0);
  } finally {
    await new Promise(r => server.close(r));
    await database.close();
  }
});
