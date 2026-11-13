import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { fixture as microsoftFixture } from "./native-reporting-fixture.mjs";
import { fixture as amazonFixture } from "./amazon-reporting-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";

async function open(f) {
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
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_EXECUTABLE_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    args: process.platform === "linux" ? ["--no-sandbox"] : [],
  });
  const context = await browser.newContext(),
    page = await context.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("fixture@example.invalid");
  await page.getByLabel("Senha", { exact: true }).fill(f.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Publicadores nativos", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Publicadores nativos", exact: true })
  ).toBeVisible();
  return {
    page,
    close: async () => {
      await browser.close();
      await new Promise(done => server.close(done));
      await db.close();
    },
  };
}
test(
  "compiled report UI exposes asynchronous progress, enables financial pause while waiting and cancels local collection",
  { timeout: 120000 },
  async () => {
    const f = await microsoftFixture();
    let view;
    try {
      view = await open(f);
      const { page } = view;
      await page
        .getByRole("button", { name: "Revisar: Coletar métricas", exact: true })
        .click();
      await page
        .getByLabel("Início da janela", { exact: true })
        .fill("2026-01-01");
      await page
        .getByLabel("Fim da janela", { exact: true })
        .fill("2026-01-02");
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
      await expect(review).toContainText("janela 2026-01-01 a 2026-01-02");
      await expect(review).toContainText("Fuso do relatório: UTC");
      await page
        .getByLabel("Digite a confirmação exibida", { exact: true })
        .fill(await review.locator("strong").innerText());
      await review
        .getByRole("button", {
          name: "Confirmar e criar execução",
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Coletar métricas · Na fila",
          exact: true,
        })
      ).toBeVisible();
      await f.product.nativeExecution.tick();
      await page
        .getByRole("button", {
          name: "Atualizar registros locais",
          exact: true,
        })
        .click();
      await expect(
        page
          .getByRole("status")
          .filter({ hasText: "A plataforma está preparando o relatório" })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Revisar: Pausar", exact: true })
      ).toBeEnabled();
      await expect(
        page.getByRole("button", {
          name: "Revisar: Coletar métricas",
          exact: true,
        })
      ).toBeDisabled();
      await page
        .getByRole("button", { name: "Cancelar coleta", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Coletar métricas · Coleta cancelada",
          exact: true,
        })
      ).toBeVisible();
      assert.deepEqual(f.counts(), { submits: 1, polls: 1, downloads: 0 });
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
    } finally {
      await view?.close();
      await f.close();
    }
  }
);
test(
  "compiled Amazon report UI labels unverified money and timezone as unavailable instead of zero or UTC",
  { timeout: 120000 },
  async () => {
    const f = await amazonFixture();
    let view;
    try {
      f.mode("complete");
      const report = await f.queue();
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(report.id)).state, "complete");
      view = await open(f);
      const { page } = view;
      await page.getByText(/^Métricas coletadas em/).click();
      await expect(
        page.getByText("O custo desta coleta está indisponível. Não é zero.", {
          exact: true,
        })
      ).toBeVisible();
      await expect(
        page.getByText(
          "O fuso dos períodos do relatório ainda não foi confirmado; esta coleta não pode ser agregada a outras janelas.",
          { exact: true }
        )
      ).toBeVisible();
      await expect(
        page.locator("pre").filter({ hasText: "9007199254740995" })
      ).toContainText('"costMicros": null');
      assert.deepEqual(f.counts(), { creates: 1, polls: 1, downloads: 1 });
    } finally {
      await view?.close();
      await f.close();
    }
  }
);
