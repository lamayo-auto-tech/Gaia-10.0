import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { fixture, draft, accountId } from "./native-execution-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { conforms } from "../../server/dist/http/contracts.js";

test(
  "native compiled UI selects verified accounts, preserves idempotency on lost replies, cancels and restricts analysts",
  { timeout: 120000 },
  async () => {
    const f = await fixture();
    const db = createDatabase(
      { databaseUrl: f.native.appUrl, poolMax: 2, dbTimeoutMs: 1000 },
      true
    );
    const server = createApp(
      db,
      { staticDirectory: resolve("dist/public") },
      f.product
    ).listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    let browser;
    try {
      const base =
        origin + "/api/v1/workspaces/" + f.workspace + "/native-campaigns";
      const response = await fetch(base, {
        headers: { Authorization: "Bearer " + f.login.body.accessToken },
      });
      assert.equal(response.status, 200);
      assert.ok(conforms("NativeCampaignList", await response.json()));
      browser = await chromium.launch({
        executablePath:
          process.env.CHROMIUM_EXECUTABLE_PATH ||
          (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        args: process.platform === "linux" ? ["--no-sandbox"] : [],
      });
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(origin);
      await page
        .getByLabel("E-mail", { exact: true })
        .fill("fixture@example.invalid");
      await page.getByLabel("Senha", { exact: true }).fill(f.password);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      const open = async () =>
        page
          .getByRole("navigation")
          .getByRole("button", { name: "Publicadores nativos", exact: true })
          .click();
      await open();
      await expect(
        page.getByRole("heading", { name: "Publicadores nativos", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Salvar rascunho local", exact: true })
      ).toBeDisabled();
      await page
        .getByLabel("Conexão verificada", { exact: true })
        .selectOption(f.integration.id);
      await page
        .getByLabel("Conta autorizada", { exact: true })
        .selectOption(accountId);
      await expect(
        page.getByLabel("Moeda da conta", { exact: true })
      ).toHaveValue("BRL");
      await page
        .getByLabel("Formato nativo", { exact: true })
        .selectOption("CONSIDERATION");
      await page
        .getByLabel("Nome da campanha", { exact: true })
        .fill("Campanha nativa da interface");
      await page.getByText("Configuração avançada", { exact: true }).click();
      await page
        .getByLabel("Configuração nativa (JSON)", { exact: true })
        .fill(JSON.stringify(draft().configuration));
      let loseCreate = true;
      const createKeys = [];
      await page.route("**/native-campaigns", async route => {
        if (route.request().method() !== "POST") return route.continue();
        createKeys.push(route.request().headers()["idempotency-key"]);
        if (loseCreate) {
          loseCreate = false;
          const response = await route.fetch();
          assert.equal(response.status(), 201);
          return route.abort("failed");
        }
        return route.continue();
      });
      const save = page.getByRole("button", {
        name: "Salvar rascunho local",
        exact: true,
      });
      await save.click();
      await expect(page.getByRole("alert")).toContainText("conexão");
      await save.click();
      await expect(
        page.getByRole("heading", {
          name: "Campanha nativa da interface",
          exact: true,
        })
      ).toBeVisible();
      assert.equal(createKeys.length, 2);
      assert.equal(createKeys[0], createKeys[1]);
      const reviewButton = page.getByRole("button", {
        name: "Revisar: Publicar na plataforma",
        exact: true,
      });
      await reviewButton.click();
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
      const confirm = review.getByRole("button", {
        name: "Confirmar e criar execução",
        exact: true,
      });
      await expect(confirm).toBeDisabled();
      const token = await review.locator("strong").innerText();
      await page
        .getByLabel("Digite a confirmação exibida", { exact: true })
        .fill(token);
      let loseJob = true;
      const keys = [];
      await page.route("**/native-campaigns/*/jobs", async route => {
        keys.push(route.request().headers()["idempotency-key"]);
        if (loseJob) {
          loseJob = false;
          const response = await route.fetch();
          assert.equal(response.status(), 202);
          return route.abort("failed");
        }
        return route.continue();
      });
      await confirm.click();
      await expect(page.getByRole("alert")).toContainText("conexão");
      // Recovery uses the retained request, not a newly generated approval or key.
      const retry = page.getByRole("button", {
        name: "Consultar novamente a mesma solicitação",
        exact: true,
      });
      await expect(retry).toHaveCount(1);
      await retry.click();
      await expect(
        page.getByRole("heading", {
          name: "Publicar na plataforma · Na fila",
          exact: true,
        })
      ).toBeVisible();
      assert.equal(keys.length, 2);
      assert.equal(keys[0], keys[1]);
      assert.equal(
        (
          await f.admin.query(
            "SELECT count(*)::int n FROM gaia_business.native_jobs"
          )
        ).rows[0].n,
        1
      );
      await page
        .getByRole("button", { name: "Cancelar antes do envio", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Publicar na plataforma · Cancelada antes do envio",
          exact: true,
        })
      ).toBeVisible();
      assert.equal(f.writes(), 0);
      const axe = await new AxeBuilder({ page }).analyze();
      assert.deepEqual(axe.violations, []);
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await page.evaluate(
          () =>
            globalThis.document.documentElement.scrollWidth <=
            globalThis.innerWidth
        )
      );
      // Permission change keeps the last owner intact and verifies both HTTP and UI enforcement.
      await f.admin.query(
        "INSERT INTO gaia_identity.users(id,email,name,password_hash) SELECT gen_random_uuid(),'native-coowner@example.invalid','Co-owner',password_hash FROM gaia_identity.users WHERE id=$1",
        [f.actor.userId]
      );
      await f.admin.query(
        "INSERT INTO gaia_business.memberships(workspace_id,user_id,role) SELECT $1,id,'owner' FROM gaia_identity.users WHERE email='native-coowner@example.invalid'",
        [f.workspace]
      );
      await f.admin.query(
        "UPDATE gaia_business.memberships SET role='analyst' WHERE workspace_id=$1 AND user_id=$2",
        [f.workspace, f.actor.userId]
      );
      const denied = await fetch(base, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + f.login.body.accessToken,
          Origin: origin,
          "Content-Type": "application/json",
          "Idempotency-Key": randomUUID(),
        },
        body: JSON.stringify({
          integrationId: f.integration.id,
          draft: draft(),
        }),
      });
      assert.equal(denied.status, 403);
      await page.reload();
      await open();
      await expect(save).toBeDisabled();
      await expect(
        page.getByText(
          "Seu acesso permite consultar rascunhos e execuções. Criar, aprovar e cancelar exige permissão de edição.",
          { exact: true }
        )
      ).toBeVisible();
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      await new Promise(done => server.close(done));
      await db.close();
      await f.close();
    }
  }
);
