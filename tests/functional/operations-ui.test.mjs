import { existsSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { operationFixture } from "./operations-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { conforms } from "../../server/dist/http/contracts.js";

test(
  "compiled unified operations UI keeps approval key after lost response, exposes child results and restricts analysts",
  { timeout: 120000 },
  async () => {
    const f = await operationFixture();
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
    const origin = "http://127.0.0.1:" + server.address().port,
      base =
        origin + "/api/v1/workspaces/" + f.workspace + "/campaign-operations";
    let browser;
    try {
      await f.plan("Operação verificada");
      const get = await fetch(base + "/plans", {
        headers: { Authorization: "Bearer " + f.login.body.accessToken },
      });
      assert.equal(get.status, 200);
      assert(conforms("OperationPlanList", await get.json()));
      browser = await chromium.launch({
        executablePath:
          process.env.CHROMIUM_EXECUTABLE_PATH ||
          (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        args: process.platform === "linux" ? ["--no-sandbox"] : [],
      });
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(origin);
      await page
        .getByLabel("E-mail", { exact: true })
        .fill("fixture@example.invalid");
      await page.getByLabel("Senha", { exact: true }).fill(f.password);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Operações unificadas", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Operações unificadas", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Revisar lote", exact: true })
      ).toBeDisabled();
      await page.getByRole("checkbox", { name: /Google Ads/ }).check();
      await page
        .getByRole("button", { name: "Revisar lote", exact: true })
        .click();
      const review = page.getByRole("article", { name: "Revisão do lote" });
      await expect(
        review.getByRole("heading", { name: "Revisão: Pausar", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: "Aprovar itens elegíveis",
          exact: true,
        })
      ).toBeDisabled();
      const confirmation = await page
        .getByLabel("Confirmação exigida", { exact: true })
        .inputValue();
      await page
        .getByLabel("Confirmação do lote", { exact: true })
        .fill(confirmation);
      let lost = true;
      const keys = [];
      await page.route("**/campaign-operations", async route => {
        if (route.request().method() !== "POST") return route.continue();
        keys.push(route.request().headers()["idempotency-key"]);
        if (lost) {
          lost = false;
          const r = await route.fetch();
          assert.equal(r.status(), 202);
          return route.abort("failed");
        }
        return route.continue();
      });
      await page
        .getByRole("button", { name: "Aprovar itens elegíveis", exact: true })
        .click();
      await expect(page.getByRole("alert")).toContainText("conexão");
      await page
        .getByRole("button", { name: "Aprovar itens elegíveis", exact: true })
        .click();
      await expect(review).toHaveCount(0);
      await expect(
        page.getByRole("heading", {
          name: "Operação verificada · Na fila",
          exact: true,
        })
      ).toBeVisible();
      assert.equal(keys.length, 2);
      assert.equal(keys[0], keys[1]);
      assert.equal(
        (
          await f.admin.query(
            "SELECT count(*)::int n FROM gaia_business.marketing_jobs"
          )
        ).rows[0].n,
        1
      );
      await page
        .getByRole("button", {
          name: "Cancelar itens ainda não enviados",
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Operação verificada · Cancelada antes do envio",
          exact: true,
        })
      ).toBeVisible();
      assert.equal(
        (await f.admin.query("SELECT state FROM gaia_business.marketing_jobs"))
          .rows[0].state,
        "cancelled"
      );
      assert.equal(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa"])
            .analyze()
        ).violations.length,
        0
      );
      await page.setViewportSize({ width: 390, height: 844 });
      assert(
        await page.evaluate(
          () =>
            globalThis.document.documentElement.scrollWidth <=
            globalThis.innerWidth
        )
      );
      await page.screenshot({
        path: "/tmp/gaia-parent-operations-mobile.png",
        fullPage: true,
      });
      const coOwner = randomUUID();
      await f.admin.query(
        "INSERT INTO gaia_identity.users(id,email,name,password_hash) SELECT $1,'parent-ui-owner@example.invalid','Co-owner',password_hash FROM gaia_identity.users WHERE id=$2",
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
      const blocked = await fetch(base + "/review", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + f.login.body.accessToken,
          Origin: origin,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "pause", items: [] }),
      });
      assert.equal(blocked.status, 403);
      await page.reload();
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Operações unificadas", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Revisar lote", exact: true })
      ).toBeDisabled();
      await expect(
        page.getByText(
          "Você pode acompanhar as operações. Criar e cancelar exige permissão de edição.",
          { exact: true }
        )
      ).toBeVisible();
      assert.equal(f.calls(), 0);
    } finally {
      await browser?.close();
      await new Promise(done => server.close(done));
      await db.close();
      await f.close();
    }
  }
);
