import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { commercialFixture } from "./commercial-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { conforms } from "../../server/dist/http/contracts.js";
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

test(
  "dashboard: real PostgreSQL/HTTP, unknown financial data, isolated workspace, no provider effects and campaign drill-down",
  { timeout: 120000 },
  async () => {
    let calls = 0;
    const f = await commercialFixture(async () => {
      calls++;
      throw new Error("Unexpected provider call");
    });
    const database = createDatabase(
      { databaseUrl: f.native.appUrl, poolMax: 2, dbTimeoutMs: 1000 },
      true
    );
    const server = createApp(
      database,
      { staticDirectory: resolve("dist/public") },
      f.product
    ).listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    let browser;
    const read = async (
      workspace,
      token = f.login.body.accessToken,
      query = ""
    ) => {
      const response = await fetch(
        origin + "/api/v1/workspaces/" + workspace + "/dashboard" + query,
        { headers: token ? { Authorization: "Bearer " + token } : {} }
      );
      return { status: response.status, body: await response.json() };
    };
    try {
      assert.equal((await read(f.workspace, "")).status, 401);
      assert.equal((await read(randomUUID())).status, 404);
      assert.equal(
        (await read(f.workspace, f.login.body.accessToken, "?to=invalid"))
          .status,
        422
      );
      assert.equal(
        (
          await read(
            f.workspace,
            f.login.body.accessToken,
            "?from=2026-01-01&to=2026-12-31"
          )
        ).status,
        422
      );
      let result = await read(f.workspace);
      assert.equal(result.status, 200);
      assert(conforms("DashboardSnapshot", result.body));
      assert.deepEqual(result.body.campaigns, []);
      const plan = await f.product.store.run(
        f.actor,
        f.workspace,
        "editor",
        t => f.product.plans.create(t, blueprint, randomUUID())
      );
      result = await read(f.workspace);
      assert(conforms("DashboardSnapshot", result.body));
      assert.equal(result.body.campaigns[0].planId, plan.id);
      assert.equal(
        result.body.campaigns[0].destinations[0].publication,
        "not_confirmed"
      );
      assert.equal(result.body.campaigns[0].metrics.costMicros, null);
      assert.equal(result.body.campaigns[0].metrics.currency, null);
      assert.equal(result.body.coverage.metricsComplete, false);
      assert.equal(result.body.platforms.items.length, 9);
      assert.equal(result.body.jobs.items.length, 0);
      const other = await f.product.workspaces.create(
        f.actor,
        "Other dashboard workspace",
        randomUUID()
      );
      assert.deepEqual((await read(other.id)).body.campaigns, []);
      assert.equal(calls, 0);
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
      await expect(
        page.getByRole("heading", { name: "Visão geral", exact: true })
      ).toBeVisible();
      await expect(
        page.getByText("Gasto total: indisponível.", { exact: false })
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Atualizar painel", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: blueprint.name, exact: true })
      ).toBeVisible();
      // Clearing a date must not show metrics for another period or issue
      // an invalid refresh. Restoring a valid period reloads the same plan.
      const periodFrom = page.getByLabel("De", { exact: true });
      const originalFrom = await periodFrom.inputValue();
      await periodFrom.fill("");
      await expect(page.getByText("Selecione um período válido de até 90 dias.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Atualizar painel", exact: true })).toBeDisabled();
      await expect(page.getByRole("heading", { name: blueprint.name, exact: true })).toHaveCount(0);
      await periodFrom.fill(originalFrom);
      await expect(page.getByRole("button", { name: "Atualizar painel", exact: true })).toBeEnabled();
      await expect(page.getByRole("heading", { name: blueprint.name, exact: true })).toBeVisible();
      await mkdir("artifacts/functional", { recursive: true });
      await page.screenshot({
        path: "artifacts/functional/dashboard-1.2.0.png",
        fullPage: true,
      });
      await page
        .getByRole("button", {
          name: "Abrir campanha e revisar ações",
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("heading", { name: "Visão geral", exact: true })
      ).toHaveCount(0);
      await expect(
        page.getByText("Destino: " + blueprint.landingUrl, { exact: true })
      ).toBeVisible();
      assert.equal(calls, 0);
      const coOwner = randomUUID();
      await f.admin.query(
        "INSERT INTO gaia_identity.users(id,email,name,password_hash) SELECT $1,'dashboard-coowner@example.invalid','Co-owner',password_hash FROM gaia_identity.users WHERE id=$2",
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
      assert.equal((await read(f.workspace)).status, 200);
      assert.equal((await read(f.workspace)).body.jobs.items.length, 0);
      await f.admin.query(
        "ALTER TABLE gaia_business.metric_observations RENAME TO observations_unavailable"
      );
      try {
        // No confirmed identities in this fixture means the table is not queried; break the plans read instead.
        await f.admin.query(
          "ALTER TABLE gaia_business.campaign_plans RENAME TO plans_unavailable"
        );
        try {
          const failure = await read(f.workspace);
          assert.equal(failure.status, 503);
          assert.equal(failure.body.code, "DEPENDENCY_UNAVAILABLE");
          assert(!JSON.stringify(failure.body).includes("plans_unavailable"));
        } finally {
          await f.admin.query(
            "ALTER TABLE gaia_business.plans_unavailable RENAME TO campaign_plans"
          );
        }
      } finally {
        await f.admin.query(
          "ALTER TABLE gaia_business.observations_unavailable RENAME TO metric_observations"
        );
      }
      await f.admin.query(
        "DELETE FROM gaia_business.memberships WHERE workspace_id=$1 AND user_id=$2",
        [f.workspace, f.actor.userId]
      );
      assert.equal((await read(f.workspace)).status, 404);
    } finally {
      await browser?.close();
      await new Promise(resolve => server.close(resolve));
      await database.close();
      await f.close();
    }
  }
);

test(
  "dashboard financial observations: latest logical collection, duplicate grants/plans, unknown legacy context, separate money/time zones and complete empty snapshots",
  { timeout: 120000 },
  async () => {
    const f = await commercialFixture(() => {
      throw new Error("Unexpected provider call");
    });
    const run = fn => f.product.store.run(f.actor, f.workspace, "editor", fn);
    try {
      const { MetricObservations } =
        await import("../../server/dist/modules/marketing/metric-observations.js");
      const observations = new MetricObservations();
      const create = name =>
        run(t =>
          f.product.plans.create(
            t,
            { ...globalThis.structuredClone(blueprint), name },
            randomUUID()
          )
        );
      const connection = label =>
        run(t =>
          f.product.connections.save(
            t,
            { provider: "meta", label, accessToken: "dashboard-fixture-only" },
            randomUUID()
          )
        );
      const a = await create("First local association"),
        b = await create("Duplicate local association");
      const ca = await connection("First grant"),
        cb = await connection("Second grant");
      const bind = async (
        plan,
        integration,
        account = "act_dashboard",
        external = "same-external-campaign"
      ) => {
        await f.admin.query(
          "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,'meta',$3,$4,$5,'paused',3000,'EUR','{}',1)",
          [f.workspace, plan.id, integration.id, account, external]
        );
      };
      await bind(a, ca);
      await bind(b, cb);
      const record = async (
        plan,
        integration,
        value,
        offset = 0,
        currency = "BRL",
        timeZone = "America/Sao_Paulo",
        accountId = "act_dashboard",
        externalCampaignId = "same-external-campaign"
      ) =>
        run(async t => {
          const start = await observations.begin(t);
          start.startedAt = new Date(Date.now() - 10000 + offset).toISOString();
          return observations.record(t, {
            planId: plan.id,
            provider: "meta",
            accountId,
            externalCampaignId,
            integrationId: integration.id,
            credentialVersion: 1,
            currency,
            timeZone,
            from: day,
            to: day,
            start,
            rows:
              value === null
                ? []
                : [
                    {
                      date: day,
                      impressions: "100",
                      clicks: "5",
                      costMicros: value,
                      conversions: null,
                      revenueMicros: null,
                      reach: null,
                      frequency: null,
                    },
                  ],
          });
        });
      await record(a, ca, "1000000", -5000);
      await record(b, cb, "2000000", -1000);
      // The older request finishes last, through another credential. It must not win.
      await record(a, ca, "999000000", -9000);
      let snapshot = await run(t => f.product.dashboard.snapshot(t, day, day));
      assert(conforms("DashboardSnapshot", snapshot));
      assert.equal(snapshot.coverage.expectedCampaigns, 1);
      assert.equal(snapshot.coverage.observedCampaigns, 1);
      assert.equal(snapshot.spendByCurrency[0].knownSubtotalMicros, "2000000");
      assert.equal(snapshot.spendByCurrency[0].totalMicros, "2000000");
      assert.equal(snapshot.spendByCurrency[0].currency, "BRL"); // not current plan BRL or remote EUR inferred
      assert(snapshot.campaigns.every(c => c.metrics.costMicros === "2000000"));
      assert.equal(snapshot.spendByCurrency[0].sourceDataAsOf, null);
      const usd = await create("Different currency and time zone");
      await bind(usd, ca, "usd-account", "usd-campaign");
      await record(
        usd,
        ca,
        "3000000",
        -500,
        "USD",
        "UTC",
        "usd-account",
        "usd-campaign"
      );
      snapshot = await run(t => f.product.dashboard.snapshot(t, day, day));
      assert.equal(snapshot.spendByCurrency.length, 2);
      assert.deepEqual(
        snapshot.spendByCurrency.map(g => [
          g.currency,
          g.timeZone,
          g.totalMicros,
        ]),
        [
          ["BRL", "America/Sao_Paulo", "2000000"],
          ["USD", "UTC", "3000000"],
        ]
      );
      await create("Unbound campaign with unknown spend");
      snapshot = await run(t => f.product.dashboard.snapshot(t, day, day));
      assert.equal(snapshot.coverage.metricsComplete, false);
      assert(
        snapshot.spendByCurrency.every(
          g => g.totalMicros === null && !g.complete
        )
      );
      assert(
        snapshot.spendByCurrency.every(g => g.knownSubtotalMicros !== null)
      );
      await record(b, cb, null, 0);
      snapshot = await run(t => f.product.dashboard.snapshot(t, day, day));
      const brl = snapshot.spendByCurrency.find(g => g.currency === "BRL");
      assert.equal(brl.knownSubtotalMicros, "0");
      assert.equal(brl.totalMicros, null);
      assert.equal(
        snapshot.campaigns.find(c => c.planId === a.id).metrics.costMicros,
        "0"
      );
      const previousDay = new Date(Date.parse(day) - 86400000)
        .toISOString()
        .slice(0, 10);
      snapshot = await run(t =>
        f.product.dashboard.snapshot(t, previousDay, previousDay)
      );
      assert.equal(snapshot.spendByCurrency.length, 0);
      assert(snapshot.campaigns.every(c => c.metrics.costMicros === null));
      await run(async t => {
        const start = await observations.begin(t);
        start.startedAt = new Date(Date.now() - 20000).toISOString();
        await observations.record(t, {
          planId: a.id,
          provider: "meta",
          accountId: "act_dashboard",
          externalCampaignId: "same-external-campaign",
          integrationId: ca.id,
          credentialVersion: 1,
          currency: "EUR",
          timeZone: "Europe/Paris",
          from: previousDay,
          to: day,
          start,
          rows: [
            {
              date: day,
              impressions: "500",
              clicks: "20",
              costMicros: "9000000",
              conversions: null,
              revenueMicros: null,
              reach: null,
              frequency: null,
            },
          ],
        });
      });
      // A newer empty single-day report invalidates the old superset, including its old currency/fuso.
      snapshot = await run(t =>
        f.product.dashboard.snapshot(t, previousDay, day)
      );
      assert.equal(snapshot.spendByCurrency.length, 0);
      assert.equal(snapshot.coverage.metricsComplete, false);
      assert(snapshot.campaigns.every(c => c.metrics.costMicros === null));
      await assert.rejects(
        run(t => f.product.dashboard.snapshot(t, "invalid", day)),
        { code: "INVALID_INPUT" }
      );
      await assert.rejects(
        run(t => f.product.dashboard.snapshot(t, undefined, "invalid")),
        { code: "INVALID_INPUT" }
      );
    } finally {
      await f.close();
    }
  }
);

test(
  "dashboard coverage remains incomplete when more than 100 plans exist",
  { timeout: 120000 },
  async () => {
    const f = await commercialFixture(() => {
      throw new Error("Unexpected provider call");
    });
    const run = fn => f.product.store.run(f.actor, f.workspace, "editor", fn);
    try {
      for (let i = 0; i < 101; i++) {
        const plan = await run(t =>
          f.product.plans.create(
            t,
            {
              ...globalThis.structuredClone(blueprint),
              name: "Archived dashboard fixture " + i,
            },
            randomUUID()
          )
        );
        await run(t =>
          f.product.plans.archive(t, plan.id, plan.version, randomUUID())
        );
      }
      const snapshot = await run(t =>
        f.product.dashboard.snapshot(t, day, day)
      );
      assert(conforms("DashboardSnapshot", snapshot));
      assert.equal(snapshot.campaigns.length, 100);
      assert.equal(snapshot.coverage.truncated, true);
      assert.equal(snapshot.coverage.metricsComplete, false);
      assert(snapshot.warnings.some(w => w.includes("100 planos")));
    } finally {
      await f.close();
    }
  }
);
