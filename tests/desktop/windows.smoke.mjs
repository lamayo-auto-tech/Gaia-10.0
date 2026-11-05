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
    try {
      application = await launch();
      let page = await application.firstWindow();
      await expect(
        page.getByText("Dependências verificadas", { exact: true })
      ).toBeVisible({ timeout: 60000 });
      assert(new URL(page.url()).hostname === "127.0.0.1");
      assert.equal(
        await page.evaluate(() => typeof globalThis.require),
        "undefined"
      );
      await mkdir("artifacts/windows-smoke", { recursive: true });
      await page.screenshot({ path: "artifacts/windows-smoke/main.png" });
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
        page.getByText("Dependências verificadas", { exact: true })
      ).toBeVisible({ timeout: 60000 });
      assert(
        original.equals(await readFile(join(profile, "credentials.dpapi")))
      );
      const blocked = await page.request.get(
        `${new URL(page.url()).origin}/api/v1/health/ready`,
        { headers: { Origin: "https://foreign.invalid" } }
      );
      assert.equal(blocked.status(), 404);
    } finally {
      if (application) await application.close();
    }
  }
);
