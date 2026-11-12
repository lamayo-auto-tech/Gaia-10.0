import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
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
    const read = async (workspace, token = f.login.body.accessToken) => {
      const response = await fetch(
        origin + "/api/v1/workspaces/" + workspace + "/dashboard",
        { headers: token ? { Authorization: "Bearer " + token } : {} }
      );
      return { status: response.status, body: await response.json() };
    };
    try {
      assert.equal((await read(f.workspace, "")).status, 401);
      assert.equal((await read(randomUUID())).status, 404);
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
