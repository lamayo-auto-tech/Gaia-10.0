import { test } from "node:test";
import assert from "node:assert/strict";
import { _electron as electron, expect } from "@playwright/test";
import { mkdir, readFile, access } from "node:fs/promises";
import { join, resolve } from "node:path";

if (
  process.platform !== "win32" ||
  !process.env.GAIA_WINDOWS_INSTALL_DIR ||
  !process.env.GAIA_WINDOWS_PROFILE
) {
  throw new Error("RUN_ON_WINDOWS_WITH_INSTALLED_DESKTOP_PACKAGE");
}
const install = resolve(process.env.GAIA_WINDOWS_INSTALL_DIR);
const profile = resolve(process.env.GAIA_WINDOWS_PROFILE);

test(
  "installed Windows app starts without Node or Docker in PATH and preserves DPAPI-protected data",
  { timeout: 120000 },
  async () => {
    await access(join(install, "GAIA.exe"));
    // Fail the native smoke test on an incomplete installed Electron package.
    for (const relative of [
      "icudtl.dat",
      "resources.pak",
      "v8_context_snapshot.bin",
      "resources/component-versions.json",
      "resources/app/desktop/main.mjs",
      "resources/app/desktop/preload.cjs",
      "resources/app/desktop/guest-wallet-session.mjs",
      "resources/app/desktop/checkout-url.mjs",
      "resources/postgres/bin/initdb.exe",
      "resources/postgres/bin/pg_ctl.exe",
      "resources/postgres/bin/postgres.exe",
      "resources/postgres-tools/bin/pg_dump.exe",
    ]) await access(join(install, relative));
    await mkdir(profile, { recursive: true });
    const env = {
      ...process.env,
      PATH: `${process.env.SystemRoot};${process.env.SystemRoot}\\System32`,
    };
    const launch = () =>
      electron.launch({
        executablePath: join(install, "GAIA.exe"),
        args: [`--user-data-dir=${profile}`],
        env,
        timeout: 60000,
      });
    let application;
    let original;
    let recoveryCode = "";
    try {
      application = await launch();
      let page = await application.firstWindow();
      await expect(
        page.getByRole("heading", { name: "Criar minha conta", exact: true })
      ).toBeVisible({ timeout: 60000 });
      await page.getByLabel("Seu nome", { exact: true }).fill("Teste Windows");
      await page
        .getByLabel("E-mail", { exact: true })
        .fill("windows@example.invalid");
      await page
        .getByLabel("Senha", { exact: true })
        .fill("A-Windows-test-password-2026!");
      await page
        .getByLabel("Repita a senha", { exact: true })
        .fill("A-Windows-test-password-2026!");
      await page
        .getByLabel("Nome do seu espaço de trabalho", { exact: true })
        .fill("Espaço Windows");
      await page
        .getByRole("button", { name: "Criar conta e começar", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Visão geral",
          exact: true,
        })
      ).toBeVisible();
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Campanhas", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Criar campanha", exact: true })
        .click();
      await page
        .getByLabel("Nome da campanha", { exact: true })
        .fill("Persistência Windows");
      await page
        .getByLabel("Página de destino", { exact: true })
        .fill("https://www.amazon.com.br/ofertas");
      await page
        .getByLabel("Resumo do plano", { exact: true })
        .fill("Validação de persistência no pacote instalado.");
      await page
        .getByLabel("Descrição do público", { exact: true })
        .fill("Pessoas adultas interessadas nos produtos.");
      await page
        .getByLabel("Palavras-chave (uma por linha)", { exact: true })
        .fill("produtos selecionados");
      await page
        .getByLabel("Títulos (um por linha)", { exact: true })
        .fill("Conheça a loja\nVeja os produtos\nEscolha sua oferta");
      await page
        .getByLabel("Descrições (uma por linha)", { exact: true })
        .fill(
          "Conheça os produtos disponíveis.\nVisite o site e veja os detalhes."
        );
      await page
        .getByRole("button", { name: "Salvar plano", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Persistência Windows", exact: true })
      ).toBeVisible();
      assert(new URL(page.url()).hostname === "127.0.0.1");
      assert.equal(
        await page.evaluate(() => typeof globalThis.require),
        "undefined"
      );
      await mkdir("artifacts/windows-smoke", { recursive: true });
      await page.screenshot({ path: "artifacts/windows-smoke/main.png" });
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Configurações", exact: true })
        .click();
      await page.getByLabel("Tema", { exact: true }).selectOption("light");
      await expect(
        page.getByText("Preferências salvas neste computador.", { exact: true })
      ).toBeVisible();
      await page
        .getByLabel("Cor de destaque", { exact: true })
        .selectOption("violet");
      await expect(
        page.getByText("Preferências salvas neste computador.", { exact: true })
      ).toBeVisible();
      assert.deepEqual(
        await page.evaluate(() =>
          Object.keys(globalThis.gaiaAppearance).sort()
        ),
        ["read", "write"]
      );
      // Native recovery key provisioning must be possible without cloud mail.
      await expect(page.getByRole("button", { name: "Verificar atualizações" }))
        .toBeVisible();
      assert.deepEqual(
        await page.evaluate(() => Object.keys(globalThis.gaiaUpdates).sort()),
        ["check","onAvailable"]
      );
      await page.getByLabel("Confirme sua senha atual", { exact: true })
        .fill("A-Windows-test-password-2026!");
      await page.getByRole("button", {
        name: "Gerar ou substituir chave de recuperação", exact: true
      }).click();
      const keyField = page.getByLabel(
        "Chave de recuperação: copie e guarde em local seguro", { exact: true }
      );
      await expect(keyField).toBeVisible();
      recoveryCode = await keyField.inputValue();
      assert.match(recoveryCode, /^[A-Za-z0-9_-]{43}$/);
      await page.getByRole("button", {
        name: "Já guardei minha chave. Ocultar.", exact: true
      }).click();
      await expect(keyField).toHaveCount(0);
      original = await readFile(join(profile, "credentials.dpapi"));
      const encrypted = await application.evaluate(({ safeStorage }) =>
        safeStorage.isEncryptionAvailable()
      );
      assert(encrypted);
      await application.close();
      application = undefined;
      application = await launch();
      page = await application.firstWindow();
      await expect(
        page.getByRole("heading", {
          name: "Visão geral",
          exact: true,
        })
      ).toBeVisible({ timeout: 60000 });
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Campanhas", exact: true })
        .click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await expect(page.locator("html")).toHaveAttribute(
        "data-accent",
        "violet"
      );
      await page.getByRole("button", { name: /Persistência Windows/ }).click();
      await expect(
        page.getByRole("heading", { name: "Persistência Windows", exact: true })
      ).toBeVisible();
      assert(
        original.equals(await readFile(join(profile, "credentials.dpapi")))
      );
      const blocked = await page.request.get(
        `${new URL(page.url()).origin}/api/v1/health/ready`,
        { headers: { Origin: "https://foreign.invalid" } }
      );
      assert.equal(blocked.status(), 404);
      // Genuine forgot-password flow on the installed app with an existing
      // user and preserved campaign/database, not a synthetic front-end mock.
      await page.getByRole("button", { name: "Sair", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Entrar no GAIA", exact: true }))
        .toBeVisible();
      await page.getByRole("button", { name: "Esqueci minha senha" }).click();
      await page.getByLabel("E-mail da sua conta", { exact: true })
        .fill("windows@example.invalid");
      await page.getByLabel(
        "Chave de recuperação guardada anteriormente", { exact: true }
      ).fill(recoveryCode);
      await page.getByLabel("Nova senha", { exact: true })
        .fill("Recovered-Windows-password-2026!");
      await page.getByLabel("Repita a nova senha", { exact: true })
        .fill("Recovered-Windows-password-2026!");
      await page.getByRole("button", { name: "Redefinir minha senha", exact: true })
        .click();
      await expect(page.getByText(/Senha redefinida/)).toBeVisible();
      await page.getByLabel("E-mail", { exact: true })
        .fill("windows@example.invalid");
      await page.getByLabel("Senha", { exact: true })
        .fill("Recovered-Windows-password-2026!");
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Visão geral", exact: true }))
        .toBeVisible();
      await page.getByRole("navigation")
        .getByRole("button", { name: "Campanhas", exact: true }).click();
      await page.getByRole("button", { name: /Persistência Windows/ }).click();
      await expect(page.getByRole("heading", {
        name: "Persistência Windows", exact: true
      })).toBeVisible();

    } finally {
      if (application) await application.close();
    }
  }
);
