import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { startDesktop } from "../../desktop/service.mjs";
import { testSecretStore } from "./native-fixture.mjs";

test(
  "compiled UI supports registration, campaign persistence, provider forms, keyboard dialogs and WCAG checks",
  { timeout: 120000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "gaia-ui-"));
    let service, browser;
    try {
      service = await startDesktop({
        dataRoot: root,
        postgresRoot: resolve(
          ".local/desktop-downloads/postgres-" +
            (process.platform === "win32" ? "windows" : "linux")
        ),
        postgresToolsRoot: resolve(
          ".local/desktop-downloads/postgres-tools-" +
            (process.platform === "win32" ? "windows" : "linux")
        ),
        staticRoot: resolve("dist/public"),
        secretStore: testSecretStore(),
      });
      browser = await chromium.launch({
        ...(process.env.CHROMIUM_EXECUTABLE_PATH
          ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
          : existsSync("/usr/bin/chromium")
            ? { executablePath: "/usr/bin/chromium" }
            : {}),
        args: process.platform === "linux" ? ["--no-sandbox"] : [],
      });
      const context = await browser.newContext({
        viewport: { width: 1366, height: 960 },
      });
      const page = await context.newPage();
      await page.route("**/api/v1/auth/register", route =>
        route.continue({
          headers: {
            ...route.request().headers(),
            "X-Gaia-Bootstrap-Token": service.bootstrapToken,
          },
        })
      );
      let firstLogin = true;
      await page.route("**/api/v1/auth/login", route => {
        if (firstLogin) {
          firstLogin = false;
          return route.fulfill({
            status: 503,
            contentType: "application/problem+json",
            body: JSON.stringify({
              title: "Falha temporária de teste",
              code: "DEPENDENCY_UNAVAILABLE",
            }),
          });
        }
        return route.continue();
      });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(service.origin);
      await expect(
        page.getByRole("heading", { name: "Criar minha conta" })
      ).toBeVisible();
      async function accessible() {
        const result = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        assert.deepEqual(
          result.violations.map(v => ({
            id: v.id,
            impact: v.impact,
            nodes: v.nodes.map(n => ({
              target: n.target,
              reason: n.failureSummary,
            })),
          })),
          []
        );
      }
      await accessible();
      await page
        .getByLabel("Seu nome", { exact: true })
        .fill("Pessoa do teste");
      await page
        .getByLabel("E-mail", { exact: true })
        .fill("ui@example.invalid");
      await page
        .getByLabel("Senha", { exact: true })
        .fill("A-local-ui-test-password-2026!");
      await page
        .getByLabel("Repita a senha", { exact: true })
        .fill("A-local-ui-test-password-2026!");
      await page
        .getByLabel("Nome do seu espaço de trabalho", { exact: true })
        .fill("Empresa de teste");
      await page
        .getByRole("button", { name: "Criar conta e começar", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Entrar no GAIA", exact: true })
      ).toBeVisible();
      await expect(page.getByRole("alert")).toContainText(
        "Falha temporária de teste"
      );
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Da ideia à campanha." })
      ).toBeVisible();
      await accessible();
      const nav = name =>
        page.getByRole("navigation").getByRole("button", { name, exact: true });
      await nav("Rascunhos anteriores").click();
      await expect(
        page.getByText("Sua primeira campanha começa aqui")
      ).toBeVisible();
      await accessible();
      await page
        .getByRole("button", { name: "Criar campanha", exact: true })
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await accessible();
      await page
        .getByLabel("Nome da campanha", { exact: true })
        .fill("Campanha da loja");
      await page
        .getByLabel("Orçamento total planejado", { exact: true })
        .fill("250,99");
      await page
        .getByLabel("Público", { exact: true })
        .fill("Público da região");
      await page
        .getByRole("button", { name: "Salvar campanha", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Campanha da loja" })
      ).toBeVisible();
      await expect(page.getByText("R$ 250,99", { exact: true })).toBeVisible();
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Da ideia à campanha." })
      ).toBeVisible();
      await nav("Rascunhos anteriores").click();
      await expect(
        page.getByRole("heading", { name: "Campanha da loja" })
      ).toBeVisible();
      await page.getByRole("button", { name: "Editar", exact: true }).click();
      await page
        .getByLabel("Nome da campanha", { exact: true })
        .fill("Campanha revisada");
      await page
        .getByRole("button", { name: "Salvar campanha", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Campanha revisada" })
      ).toBeVisible();
      await page.getByRole("button", { name: "Arquivar", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Confirmar", exact: true })
        .click();
      await expect(page.getByText("Arquivada", { exact: true })).toBeVisible();
      await nav("Campanhas").click();
      await page
        .getByRole("button", { name: "Criar campanha", exact: true })
        .click();
      await page
        .getByLabel("Nome da campanha", { exact: true })
        .fill("Campanha completa do estúdio");
      await page
        .getByLabel("Página de destino", { exact: true })
        .fill("https://www.amazon.com.br/ofertas");
      await page
        .getByLabel("Resumo do plano", { exact: true })
        .fill("Campanha de pesquisa preparada para revisão humana.");
      await page
        .getByLabel("Descrição do público", { exact: true })
        .fill("Pessoas interessadas em produtos disponíveis no site.");
      await page
        .getByLabel("Palavras-chave (uma por linha)", { exact: true })
        .fill("produtos selecionados\nofertas da loja");
      await page
        .getByLabel("Títulos (um por linha)", { exact: true })
        .fill("Conheça a loja\nVeja os produtos\nEscolha sua oferta");
      await page
        .getByLabel("Descrições (uma por linha)", { exact: true })
        .fill(
          "Visite o site para conhecer os produtos.\nCompare as opções e veja os detalhes."
        );
      await accessible();
      await page
        .getByRole("button", { name: "Salvar plano", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Campanha completa do estúdio",
          exact: true,
        })
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Prepare a publicação", exact: true })
      ).toBeVisible();
      await accessible();
      await mkdir("artifacts/functional", { recursive: true });
      await page.screenshot({
        path: "artifacts/functional/studio.png",
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await accessible();
      assert(
        await page.evaluate(
          () =>
            globalThis.document.documentElement.scrollWidth <=
            globalThis.innerWidth
        )
      );
      await page.setViewportSize({ width: 1366, height: 960 });
      await nav("Conexões").click();
      await page
        .getByRole("button", { name: "Adicionar conexão", exact: true })
        .click();
      await accessible();
      await page
        .getByLabel("Serviço", { exact: true })
        .selectOption("google_ads");
      await expect(
        page.getByLabel("Token de desenvolvedor Google Ads", { exact: true })
      ).toBeVisible();
      await accessible();
      await page.getByLabel("Serviço", { exact: true }).selectOption("gemini");
      await page
        .getByLabel("Nome para identificar a conexão", { exact: true })
        .fill("IA da loja");
      await page
        .getByLabel("Chave de API do Gemini", { exact: true })
        .fill("fixture-only-no-network");
      await page
        .getByRole("button", { name: "Salvar credenciais", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "IA da loja" })
      ).toBeVisible();
      assert(
        !(await page.locator("body").innerText()).includes(
          "fixture-only-no-network"
        )
      );
      assert.equal(
        await page.evaluate(
          () =>
            globalThis.localStorage.length + globalThis.sessionStorage.length
        ),
        0
      );
      await nav("Assistente de IA").click();
      await expect(
        page.getByText("Configure uma IA para começar")
      ).toBeVisible();
      await accessible();
      await nav("Mensagens").click();
      await expect(
        page.getByRole("heading", { name: "Mensagens", exact: true })
      ).toBeVisible();
      await accessible();
      await page
        .getByRole("button", { name: "Adicionar contato", exact: true })
        .click();
      await accessible();
      await page.keyboard.press("Escape");
      await nav("Configurações").click();
      await expect(
        page.getByRole("heading", { name: "Equipe", exact: true })
      ).toBeVisible();
      await accessible();
      await page.getByLabel("Tema", { exact: true }).selectOption("light");
      await accessible();
      await page
        .getByLabel("Cor de destaque", { exact: true })
        .selectOption("violet");
      await page
        .getByLabel("Tamanho do texto", { exact: true })
        .selectOption("large");
      await accessible();
      await nav("Campanhas").click();
      await page
        .getByRole("button")
        .filter({ hasText: "Campanha completa do estúdio" })
        .click();
      await accessible();
      await page
        .getByRole("button", { name: "Editar plano", exact: true })
        .click();
      await accessible();
      await page.keyboard.press("Escape");
      await page.locator(".campaign-detail details summary").first().click();
      await accessible();
      await page
        .getByRole("link", { name: "Pular para o conteúdo", exact: true })
        .focus();
      await accessible();
      await page
        .getByRole("link", { name: "Pular para o conteúdo", exact: true })
        .evaluate(el => el.blur());
      await page.screenshot({
        path: "artifacts/functional/studio-light.png",
        fullPage: true,
      });
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await expect(page.locator("html")).toHaveAttribute(
        "data-accent",
        "violet"
      );
      await nav("Configurações").click();
      await page
        .getByRole("button", {
          name: "Restaurar aparência padrão",
          exact: true,
        })
        .click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await nav("Ajuda").click();
      await accessible();
      await page.setViewportSize({ width: 390, height: 844 });
      await nav("Rascunhos anteriores").click();
      await accessible();
      assert(
        await page.evaluate(
          () =>
            globalThis.document.documentElement.scrollWidth <=
            globalThis.innerWidth
        )
      );
      await page.setViewportSize({ width: 1366, height: 960 });
      await page
        .getByRole("button", { name: "Criar campanha", exact: true })
        .click();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await mkdir("artifacts/functional", { recursive: true });
      await page.screenshot({
        path: "artifacts/functional/campaigns.png",
        fullPage: true,
      });
      assert.deepEqual(errors, []);
    } finally {
      if (browser) await browser.close();
      if (service) await service.stop();
      await rm(root, { recursive: true, force: true });
    }
  }
);
