import test from "node:test";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { additionalExecutionFixture } from "./additional-native-execution-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { conforms } from "../../server/dist/http/contracts.js";
for (const provider of [
  "spotify_ads",
  "linkedin_ads",
  "snapchat_ads",
  "tiktok_ads",
])
  test(
    provider +
      " compiled UI selects owned resources, creates reviewed native campaigns and preserves exact money",
    { timeout: 120000 },
    async () => {
      const f = await additionalExecutionFixture(provider),
        db = createDatabase(
          { databaseUrl: f.native.appUrl, poolMax: 2, dbTimeoutMs: 1000 },
          true
        ),
        server = createApp(
          db,
          { staticDirectory: resolve("dist/public") },
          f.product
        ).listen(0, "127.0.0.1");
      await once(server, "listening");
      let browser;
      const origin = "http://127.0.0.1:" + server.address().port;
      try {
        browser = await chromium.launch({
          executablePath:
            process.env.CHROMIUM_EXECUTABLE_PATH ||
            (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        });
        const context = await browser.newContext({ timezoneId: "UTC" });
        const page = await context.newPage(),
          errors = [];
        page.on("pageerror", e => errors.push(e.message));
        await page.goto(origin);
        await page
          .getByLabel("E-mail", { exact: true })
          .fill("fixture@example.invalid");
        await page.getByLabel("Senha", { exact: true }).fill(f.password);
        await page.getByRole("button", { name: "Entrar", exact: true }).click();
        await page
          .getByRole("navigation")
          .getByRole("button", { name: "Publicadores nativos", exact: true })
          .click();
        await page
          .getByLabel("Conexão verificada", { exact: true })
          .selectOption(f.integration.id);
        await page
          .getByLabel("Conta autorizada", { exact: true })
          .selectOption(f.protocol.input.accountId);
        await page
          .getByLabel("Formato nativo", { exact: true })
          .selectOption(f.protocol.input.format);
        const name = "Campanha guiada " + provider;
        await page.getByLabel("Nome da campanha", { exact: true }).fill(name);
        await page
          .getByText("Selecionar recursos da plataforma", { exact: true })
          .click();
        const kind =
          provider === "spotify_ads"
            ? "assets"
            : provider === "linkedin_ads"
              ? "posts"
              : provider === "snapchat_ads"
                ? "creatives"
                : "videos";
        await page
          .getByLabel("Tipo de recurso", { exact: true })
          .selectOption(kind);
        if (provider === "linkedin_ads")
          await page
            .getByLabel("Filtro da consulta", { exact: true })
            .fill(f.protocol.input.configuration.organizationUrn);
        const resourceResponse = page.waitForResponse(
          r =>
            r.url().endsWith("/native-campaigns/resources") &&
            r.request().method() === "POST"
        );
        await page
          .getByRole("button", { name: "Consultar recursos", exact: true })
          .click();
        const resourceHttp = await resourceResponse;
        assert.equal(resourceHttp.status(), 200);
        const resources = await resourceHttp.json();
        assert(conforms("NativeResourceList", resources));
        assert(resources.items.length > 0);
        assert(!JSON.stringify(resources).includes("signed="));
        if (provider === "spotify_ads") {
          await page
            .locator("li")
            .filter({ hasText: "Owned ready audio" })
            .getByRole("button", { name: "Usar este recurso", exact: true })
            .click();
          const image = page
            .locator("li")
            .filter({ hasText: "Owned ready image" });
          await image
            .getByRole("button", {
              name: "Usar como imagem complementar",
              exact: true,
            })
            .click();
          await image
            .getByRole("button", { name: "Usar como logo", exact: true })
            .click();
          for (const [label, value] of [
            ["Nome do conjunto", "Conjunto guiado"],
            ["Nome do anúncio", "Anúncio guiado"],
            ["Nome do anunciante", "Marca própria"],
            ["Mensagem complementar", "Áudio da nossa conta"],
            ["País de destino (código de duas letras)", "US"],
            ["Idade mínima", "18"],
            ["Idade máxima", "65"],
            ["Orçamento diário na moeda da conta", "25.01"],
            ["Lance por mil impressões na moeda da conta", "1.00"],
            ["Início (horário deste computador)", "2027-01-01T09:00"],
            ["Fim (horário deste computador)", "2027-01-10T09:00"],
            [
              "Página de destino (HTTPS)",
              "https://example.com/advertised-page",
            ],
          ])
            await page.getByLabel(label, { exact: true }).fill(value);
          await page
            .getByLabel("Idioma do anúncio", { exact: true })
            .selectOption("ENGLISH");
        } else {
          await page
            .getByText("Configuração avançada", { exact: true })
            .click();
          await page
            .getByLabel("Configuração nativa (JSON)", { exact: true })
            .fill(JSON.stringify(f.protocol.input.configuration));
          await expect(
            page.getByLabel("Orçamento diário na moeda da conta", {
              exact: true,
            })
          ).toHaveValue(
            provider === "tiktok_ads"
              ? "50.00"
              : provider === "linkedin_ads"
                ? "25.01"
                : "25.00"
          );
        }
        const createdResponse = page.waitForResponse(
          r =>
            r.url().endsWith("/native-campaigns") &&
            r.request().method() === "POST"
        );
        await page
          .getByRole("button", { name: "Salvar rascunho local", exact: true })
          .click();
        const createdHttp = await createdResponse;
        assert.equal(createdHttp.status(), 201);
        const created = await createdHttp.json();
        assert(conforms("NativeDestination", created));
        if (provider === "spotify_ads") {
          assert.equal(
            created.draft.configuration.dailyBudgetMicros,
            "25010000"
          );
          assert.equal(created.draft.dailyBudgetMinor, "2501");
        }
        const card = page
          .locator("article.card")
          .filter({ has: page.getByRole("heading", { name, exact: true }) });
        await expect(card).toBeVisible();
        await card
          .getByRole("button", {
            name: "Revisar: Publicar na plataforma",
            exact: true,
          })
          .click();
        await page
          .getByRole("button", {
            name: "Consultar conta e revisar ação",
            exact: true,
          })
          .click();
        const review = page.getByLabel("Revisão da campanha nativa", {
          exact: true,
        });
        await expect(review).toBeVisible();
        const token = await review.locator("strong").innerText();
        await page
          .getByLabel("Digite a confirmação exibida", { exact: true })
          .fill(token);
        await review
          .getByRole("button", {
            name: "Confirmar e criar execução",
            exact: true,
          })
          .click();
        await expect(review).toHaveCount(0);
        await f.product.nativeExecution.tick();
        const row = await f.run(t =>
          f.product.nativeExecution.row(t, created.id)
        );
        assert.equal(row.configuration, "paused");
        if (provider === "spotify_ads") {
          await page
            .getByRole("button", {
              name: "Atualizar registros locais",
              exact: true,
            })
            .click();
          await card
            .getByRole("button", {
              name: "Revisar: Alterar orçamento",
              exact: true,
            })
            .click();
          await page
            .getByLabel("Novo orçamento diário em USD", { exact: true })
            .fill("30,02");
          const requested = page.waitForRequest(
            r => r.url().endsWith("/review") && r.method() === "POST"
          );
          await page
            .getByRole("button", {
              name: "Consultar conta e revisar ação",
              exact: true,
            })
            .click();
          assert.equal((await requested).postDataJSON().budgetMinor, "3002");
          await expect(
            page.getByLabel("Revisão da campanha nativa", { exact: true })
          ).toBeVisible();
        }
        const violations = (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa"])
            .analyze()
        ).violations;
        assert.deepEqual(
          violations.map(v => ({ id: v.id, impact: v.impact })),
          []
        );
        await page.setViewportSize({ width: 390, height: 844 });
        assert(
          await page.evaluate(
            () =>
              globalThis.document.documentElement.scrollWidth <=
              globalThis.innerWidth
          )
        );
        assert.deepEqual(errors, []);
        if (provider === "snapchat_ads") {
          await f.admin.query(
            "INSERT INTO gaia_identity.users(id,email,name,password_hash) SELECT gen_random_uuid(),'resource-coowner@example.invalid','Co-owner',password_hash FROM gaia_identity.users WHERE id=$1",
            [f.actor.userId]
          );
          await f.admin.query(
            "INSERT INTO gaia_business.memberships(workspace_id,user_id,role) SELECT $1,id,'owner' FROM gaia_identity.users WHERE email='resource-coowner@example.invalid'",
            [f.workspace]
          );
          await f.admin.query(
            "UPDATE gaia_business.memberships SET role='analyst' WHERE workspace_id=$1 AND user_id=$2",
            [f.workspace, f.actor.userId]
          );
          const before = f.protocol.calls.length;
          const denied = await fetch(
            origin +
              "/api/v1/workspaces/" +
              f.workspace +
              "/native-campaigns/resources",
            {
              method: "POST",
              headers: {
                Authorization: "Bearer " + f.login.body.accessToken,
                Origin: origin,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                integrationId: f.integration.id,
                accountId: f.protocol.input.accountId,
                format: f.protocol.input.format,
                kind: "creatives",
                query: null,
              }),
            }
          );
          assert.equal(denied.status, 403);
          assert.equal(f.protocol.calls.length, before);
          assert(conforms("Problem", await denied.json()));
        }
      } finally {
        await browser?.close();
        await new Promise(done => server.close(done));
        await db.close();
        await f.close();
      }
    }
  );
