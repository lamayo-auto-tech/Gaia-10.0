import { existsSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import pg from "pg";
import { chromium, expect } from "@playwright/test";
import { commercialFixture } from "./commercial-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { conforms } from "../../server/dist/http/contracts.js";
import { InventoryAdapter } from "../../server/dist/adapters/providers/inventory.js";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import {
  portableRecovery,
  decryptPortable,
  encryptPortable,
} from "../../desktop/portable-backup.mjs";
import { stripInventory, dropInventorySql } from "./inventory-fixture.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
let f,
  calls = 0,
  mode = "pages",
  seen = [];
const run = fn => f.product.store.run(f.actor, f.workspace, "editor", fn);
const providerAccount = "act_123";
const item = (id, name = "Campanha externa " + id) => ({
  id,
  account_id: "123",
  name,
  status: "PAUSED",
});
const transport = async (url, init) => {
  calls++;
  const u = new URL(url);
  seen.push(u.pathname + u.search);
  assert(!u.search.includes("access_token"));
  assert.equal(init.method ?? "GET", "GET");
  if (u.pathname.endsWith("/me/adaccounts"))
    return Response.json({
      data: [
        {
          id: providerAccount,
          name: "Conta autorizada",
          currency: "BRL",
          timezone_name: "America/Sao_Paulo",
        },
      ],
    });
  if (u.pathname.endsWith("/act_123"))
    return Response.json({
      id: mode === "wrong_account" ? "act_999" : providerAccount,
      name: "Conta autorizada",
      currency: "BRL",
      timezone_name: "America/Sao_Paulo",
      account_status: 1,
    });
  if (u.pathname.endsWith("/act_123/campaigns")) {
    if (mode === "fail")
      return Response.json(
        { error: { message: "private-native-error" } },
        { status: 503 }
      );
    if (mode === "foreign")
      return Response.json({ data: [{ ...item("9"), account_id: "999" }] });
    if (mode === "empty") return Response.json({ data: [] });
    const after = u.searchParams.get("after");
    if (mode === "loop")
      return Response.json({
        data: [item("9")],
        paging: {
          next: "https://untrusted.invalid/?access_token=private",
          cursors: { after: after ?? "same" },
        },
      });
    if (after === "second")
      return Response.json({ data: [item("2"), item("3")] });
    return Response.json({
      data: [item("1"), item("2")],
      paging: {
        next: "https://untrusted.invalid/?access_token=private",
        cursors: { after: "second" },
      },
    });
  }
  throw new Error("Unexpected inventory request " + u.pathname);
};
async function integration(label = "Grant") {
  const i = await run(t =>
    f.product.connections.save(
      t,
      { provider: "meta", label, accessToken: "inventory-fixture-token-only" },
      randomUUID()
    )
  );
  return f.product.connections.verify(f.actor, f.workspace, i.id, i.version);
}
async function queue(i, key = randomUUID()) {
  return run(t =>
    f.product.inventory.enqueue(
      t,
      { integrationId: i.id, accountId: providerAccount },
      key
    )
  );
}
const snapshot = () => run(t => f.product.inventory.list(t));
test.before(async () => {
  f = await commercialFixture(transport);
});
test.after(async () => {
  await f?.close();
});
test("external inventory is durable, paginated, account-canonical across grants, bounded and read-only", async () => {
  const first = await integration("Primeiro grant"),
    second = await integration("Segundo grant"),
    key = randomUUID();
  const job = await queue(first, key);
  assert.equal(job.state, "queued");
  assert.equal((await queue(first, key)).id, job.id);
  assert.equal((await queue(second)).id, job.id);
  const before = calls;
  let data = await snapshot();
  assert(conforms("InventorySnapshot", data));
  assert.equal(calls, before);
  assert.equal(data.accounts.length, 1);
  assert.equal(data.campaigns.length, 0);
  await f.product.inventory.tick();
  data = await snapshot();
  assert.equal(data.jobs[0].state, "queued");
  assert.equal(data.jobs[0].pages, 1);
  assert.equal(data.campaigns.length, 2);
  assert(
    data.campaigns.every(c => !c.sourceComplete && c.control === "read_only")
  );
  const persisted = await run(t =>
    t.client.query(
      "SELECT cursor,lease_token FROM gaia_business.ad_inventory_jobs WHERE id=$1",
      [job.id]
    )
  );
  assert.equal(persisted.rows[0].cursor, "second");
  assert.equal(persisted.rows[0].lease_token, null);
  await f.product.inventory.tick();
  data = await snapshot();
  assert.equal(data.jobs[0].state, "complete");
  assert.equal(data.jobs[0].observedCount, 3);
  assert.equal(data.campaigns.length, 3);
  assert(data.campaigns.every(c => c.sourceComplete));
  assert.equal(data.accounts[0].currency, "BRL");
  const ids = data.campaigns.map(c => c.id).sort();
  await queue(second);
  await f.product.inventory.tick();
  await f.product.inventory.tick();
  data = await snapshot();
  assert.deepEqual(data.campaigns.map(c => c.id).sort(), ids);
  assert.equal(data.accounts.length, 1);
  assert.equal(data.accounts[0].availableGrants, 2);
  assert(seen.some(p => p.includes("after=second")));
  assert(seen.every(p => !p.includes("untrusted.invalid")));
  const counts = await f.admin.query(
    "SELECT (SELECT count(*) FROM gaia_business.campaign_plans)::int AS plans,(SELECT count(*) FROM gaia_business.marketing_jobs)::int AS jobs"
  );
  assert.deepEqual(counts.rows[0], { plans: 0, jobs: 0 });
});
test("failed, foreign and looping pages never erase observations or claim complete coverage", async () => {
  const i = await integration("Failure grant");
  const original = (await snapshot()).campaigns.length;
  for (const failure of ["fail", "foreign", "wrong_account", "loop"]) {
    mode = failure;
    const job = await queue(i);
    await f.product.inventory.tick();
    if (failure === "loop") await f.product.inventory.tick();
    const row = await run(t => f.product.inventory.job(t, job.id));
    assert.equal(row.state, "failed");
    assert.equal(row.complete, false);
    assert(!JSON.stringify(row).includes("private"));
    assert((await snapshot()).campaigns.length >= original);
  }
  mode = "empty";
  const job = await queue(i);
  await f.product.inventory.tick();
  const row = await run(t => f.product.inventory.job(t, job.id));
  assert.equal(row.complete, true);
  assert.equal(row.observedCount, 0);
  assert((await snapshot()).campaigns.length >= original);
  mode = "pages";
});
test("leases fence old workers, persist cursor on resume and reject rotated or revoked authority before network", async () => {
  const i = await integration("Fencing grant"),
    job = await queue(i);
  const old = (
    await f.product.inventory.authPool.query(
      "SELECT * FROM gaia_business.claim_inventory_job()"
    )
  ).rows[0];
  assert.equal(old.id, job.id);
  await f.admin.query(
    "UPDATE gaia_business.ad_inventory_jobs SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
    [job.id]
  );
  const next = (
    await f.product.inventory.authPool.query(
      "SELECT * FROM gaia_business.claim_inventory_job()"
    )
  ).rows[0];
  assert.notEqual(next.lease_token, old.lease_token);
  const count = calls;
  await assert.rejects(f.product.inventory.process(old), { code: "CONFLICT" });
  assert.equal(calls, count);
  await f.product.inventory.process(next);
  await f.product.inventory.tick();
  assert.equal(
    (await run(t => f.product.inventory.job(t, job.id))).complete,
    true
  );
  const queued = await queue(i);
  await run(t =>
    f.product.connections.save(
      t,
      {
        provider: "meta",
        label: "Rotated",
        accessToken: "new-fixture-token",
        version: i.version,
      },
      randomUUID(),
      i.id
    )
  );
  const before = calls;
  await f.product.inventory.tick();
  assert.equal(
    (await run(t => f.product.inventory.job(t, queued.id))).state,
    "failed"
  );
  assert.equal(calls, before);
  const other = await f.product.workspaces.create(
    f.actor,
    "Isolated inventory workspace",
    randomUUID()
  );
  const hidden = await f.product.store.run(f.actor, other.id, "read", t =>
    f.product.inventory.list(t)
  );
  assert.equal(hidden.accounts.length, 0);
  assert.equal(hidden.campaigns.length, 0);
  await assert.rejects(
    f.product.store.run(f.actor, other.id, "read", t =>
      f.product.inventory.job(t, job.id)
    ),
    { code: "NOT_FOUND" }
  );
});
test("native Google/Pinterest inventory queries validate exact ownership and pagination without provider writes", async () => {
  let googleCalls = 0;
  const adapter = new InventoryAdapter(
    new ProviderGateway(async (url, init) => {
      const u = new URL(url);
      if (u.hostname === "oauth2.googleapis.com")
        return Response.json({
          access_token: "fixture-access",
          expires_in: 3600,
        });
      if (u.hostname === "googleads.googleapis.com") {
        googleCalls++;
        assert.equal(init.method, "POST");
        const query = JSON.parse(init.body).query;
        if (query.includes("FROM customer"))
          return Response.json({
            results: [
              {
                customer: {
                  id: "123",
                  descriptiveName: "Google",
                  currencyCode: "BRL",
                  timeZone: "America/Sao_Paulo",
                  manager: false,
                  status: "ENABLED",
                },
              },
            ],
          });
        assert(query.includes("campaign.id > 100"));
        return Response.json({
          results: [
            {
              campaign: {
                id: "101",
                resourceName: "customers/123/campaigns/101",
                name: "Native Google",
                status: "PAUSED",
              },
            },
          ],
        });
      }
      assert.equal(init.method ?? "GET", "GET");
      assert.equal(u.hostname, "api.pinterest.com");
      if (u.pathname.endsWith("/ad_accounts/123"))
        return Response.json({
          id: "123",
          name: "Pinterest",
          currency: "BRL",
          time_zone: "AMERICA_SAO_PAULO",
        });
      assert.equal(u.searchParams.get("bookmark"), "native-next");
      return Response.json({
        items: [
          {
            id: "9223372036854775807",
            ad_account_id: "123",
            name: "Native Pinterest",
            status: "PAUSED",
          },
        ],
        bookmark: null,
      });
    })
  );
  const google = {
    provider: "google_ads",
    clientId: "fixture",
    clientSecret: "fixture",
    refreshToken: "fixture",
    developerToken: "fixture",
  };
  assert.equal((await adapter.account(google, "123")).currency, "BRL");
  assert.equal(
    (await adapter.page(google, "123", "100")).items[0].externalId,
    "customers/123/campaigns/101"
  );
  assert.equal(googleCalls, 2);
  const pinterest = { provider: "pinterest_ads", accessToken: "fixture" };
  assert.equal(
    (await adapter.account(pinterest, "123")).timeZone,
    "AMERICA_SAO_PAULO"
  );
  assert.equal(
    (await adapter.page(pinterest, "123", "native-next")).items[0].externalId,
    "9223372036854775807"
  );
  await assert.rejects(adapter.page(google, "123", "1 OR 1=1"), {
    code: "INVALID_INPUT",
  });
  await assert.rejects(
    adapter.page(
      { provider: "spotify_ads", accessToken: "fixture" },
      "123",
      null
    ),
    { code: "CAPABILITY_NOT_SUPPORTED" }
  );
});
test(
  "inventory HTTP and compiled UI separate analyst reads from explicit synchronization and expose no credentials",
  { timeout: 120000 },
  async () => {
    const db = createDatabase(
        { databaseUrl: f.native.appUrl, poolMax: 2, dbTimeoutMs: 1000 },
        true
      ),
      server = createApp(
        db,
        { staticDirectory: resolve("dist/public") },
        f.product
      ).listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    let browser;
    const get = async (auth = true) => {
      const r = await fetch(
        origin + "/api/v1/workspaces/" + f.workspace + "/ad-inventory",
        {
          headers: auth
            ? { Authorization: "Bearer " + f.login.body.accessToken }
            : {},
        }
      );
      return { status: r.status, body: await r.json() };
    };
    try {
      assert.equal((await get(false)).status, 401);
      let r = await get();
      assert.equal(r.status, 200);
      assert(conforms("InventorySnapshot", r.body));
      assert(!JSON.stringify(r.body).includes("fixture-token"));
      browser = await chromium.launch({
        executablePath:
          process.env.CHROMIUM_EXECUTABLE_PATH ||
          (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        args: process.platform === "linux" ? ["--no-sandbox"] : [],
      });
      const page = await browser.newPage();
      await page.goto(origin);
      await page
        .getByLabel("E-mail", { exact: true })
        .fill("fixture@example.invalid");
      await page.getByLabel("Senha", { exact: true }).fill(f.password);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Inventário externo", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Inventário de campanhas",
          exact: true,
        })
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Campanha externa 1", exact: true })
      ).toBeVisible();
      const coOwner = randomUUID();
      await f.admin.query(
        "INSERT INTO gaia_identity.users(id,email,name,password_hash) SELECT $1,'inventory-coowner@example.invalid','Co-owner',password_hash FROM gaia_identity.users WHERE id=$2",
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
      r = await get();
      assert.equal(r.status, 200);
      await assert.rejects(
        run(t =>
          f.product.inventory.enqueue(
            t,
            { integrationId: randomUUID(), accountId: providerAccount },
            randomUUID()
          )
        ),
        { code: "PERMISSION_MISSING" }
      );
      await f.admin.query(
        "UPDATE gaia_business.memberships SET role='owner' WHERE workspace_id=$1 AND user_id=$2",
        [f.workspace, f.actor.userId]
      );
    } finally {
      await browser?.close();
      await new Promise(resolve => server.close(resolve));
      await db.close();
    }
  }
);
test(
  "inventory schema upgrades exact0012 without backfill and portable restore preserves identities while fencing restored reads",
  { timeout: 120000 },
  async () => {
    const isolated = await commercialFixture(transport);
    try {
      await isolated.admin.query(
        dropInventorySql +
          "DELETE FROM gaia_m0.schema_migrations WHERE version IN ('0013','0014','0015','0016','0017','0018')"
      );
      const upgraded = await migrateAll(
        isolated.native.adminUrl,
        isolated.native.credentials.app,
        isolated.security.authPassword,
        async ({ from, to }) => {
          assert.equal(from, "0012");
          assert.equal(to, "0018");
        }
      );
      assert.equal(upgraded.version, "0018");
      assert.equal(
        (
          await isolated.admin.query(
            "SELECT count(*)::int AS n FROM gaia_business.ad_accounts"
          )
        ).rows[0].n,
        0
      );
    } finally {
      await isolated.close();
    }
    const i = await integration("Portable grant"),
      pending = await queue(i),
      before = (await snapshot()).campaigns.map(c => c.id).sort(),
      pass = "Inventory-portable-isolated-password-2026!";
    const recovery = root =>
      portableRecovery({
        connectionString: f.native.adminUrl,
        root,
        profileRoot: f.native.dataRoot,
        security: f.security,
        secretStore: f.native.secretStore,
        appPassword: f.native.credentials.app,
      });
    const bytes = await recovery(f.native.dataRoot).export(pass);
    const content = await decryptPortable(bytes, pass);
    assert.equal(content.ledger.at(-1).version, "0018");
    const inspect = async (payload, label, expected) => {
      const root = join(f.native.root, label);
      await recovery(root).restore(payload, pass);
      const name = JSON.parse(
        await readFile(join(root, "active-profile.json"), "utf8")
      ).database;
      const url = new URL(f.native.adminUrl);
      url.pathname = "/" + name;
      const db = new pg.Pool({ connectionString: url.href });
      try {
        const rows = await db.query(
          "SELECT id FROM gaia_business.ad_campaign_inventory ORDER BY id"
        );
        assert.equal(rows.rowCount, expected);
        if (expected) {
          assert.deepEqual(rows.rows.map(c => c.id).sort(), before);
          const job = (
            await db.query(
              "SELECT state,code,lease_token FROM gaia_business.ad_inventory_jobs WHERE id=$1",
              [pending.id]
            )
          ).rows[0];
          assert.deepEqual(job, {
            state: "failed",
            code: "SESSION_EXPIRED",
            lease_token: null,
          });
        }
      } finally {
        await db.end();
      }
    };
    await inspect(bytes, "inventory-current-restore", before.length);
    const legacy = globalThis.structuredClone(content);
    legacy.ledger = legacy.ledger.slice(0, 12);
    stripInventory(legacy.data);
    await inspect(
      await encryptPortable(legacy, pass),
      "inventory-legacy12-restore",
      0
    );
    assert.equal(
      (await run(t => f.product.inventory.job(t, pending.id))).state,
      "queued"
    );
  }
);
test("inventory bounded pages, local cursor validation and revoked sessions remain conservative", async () => {
  mode = "pages";
  await f.product.inventory.tick();
  await f.product.inventory.tick();
  const i = await integration("Limited scope");
  const job = await queue(i);
  await f.admin.query(
    "UPDATE gaia_business.ad_inventory_jobs SET pages=49 WHERE id=$1",
    [job.id]
  );
  await f.product.inventory.tick();
  const limited = await run(t => f.product.inventory.job(t, job.id));
  assert.equal(limited.state, "limited");
  assert.equal(limited.pages, 50);
  assert.equal(limited.complete, false);
  await assert.rejects(
    run(t => f.product.inventory.list(t, "")),
    { code: "INVALID_INPUT" }
  );
  await assert.rejects(
    run(t => f.product.inventory.list(t, undefined, "not-an-id")),
    { code: "INVALID_INPUT" }
  );
  const next = await queue(i),
    before = calls;
  await f.admin.query(
    "UPDATE gaia_identity.sessions SET revoked_at=clock_timestamp() WHERE id=$1",
    [f.actor.sessionId]
  );
  try {
    await f.product.inventory.tick();
    const row = (
      await f.admin.query(
        "SELECT state,code FROM gaia_business.ad_inventory_jobs WHERE id=$1",
        [next.id]
      )
    ).rows[0];
    assert.deepEqual(row, { state: "failed", code: "SESSION_EXPIRED" });
    assert.equal(calls, before);
  } finally {
    await f.admin.query(
      "UPDATE gaia_identity.sessions SET revoked_at=NULL WHERE id=$1",
      [f.actor.sessionId]
    );
  }
});
