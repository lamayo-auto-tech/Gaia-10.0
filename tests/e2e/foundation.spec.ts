import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
if (
  process.env.GAIA_TEST_STACK !== "gaia-m0-test" ||
  !process.env.GAIA_TEST_ENV_FILE
)
  throw new Error("RUN_VIA_NPM_TEST_STACK_ONLY");
const compose = [
  "compose",
  "--project-name",
  "gaia-m0-test",
  "--env-file",
  process.env.GAIA_TEST_ENV_FILE,
  "-f",
  "compose.yaml",
  "-f",
  "tests/compose.override.yaml",
];
test("frontend displays only live operational state", async ({ page }) => {
  await page.goto("/?view=diagnostics");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Estado do aplicativo"
  );
  await expect(
    page.getByText("Aplicativo em execução", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Seus dados estão disponíveis", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Verificar novamente" })
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: /visitante|disparar|login/i })
  ).toHaveCount(0);
});
test("database interruption shows explicit error and recovery preserves schema", async ({
  page,
  request,
}) => {
  await page.goto("/?view=diagnostics");
  await expect(
    page.getByText("Seus dados estão disponíveis", { exact: true })
  ).toBeVisible();
  try {
    execFileSync("docker", [...compose, "stop", "postgres"], { stdio: "pipe" });
    await page.getByRole("button", { name: "Verificar novamente" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Não foi possível acessar seus dados locais. Tente novamente."
    );
    const r = await request.get("/api/v1/health/ready");
    expect(r.status()).toBe(503);
    expect((await r.json()).code).toBe("DEPENDENCY_UNAVAILABLE");
    await expect(
      page.getByText("Aplicativo em execução", { exact: true })
    ).toBeVisible();
  } finally {
    execFileSync("docker", [...compose, "start", "postgres"], {
      stdio: "pipe",
    });
  }
  await expect
    .poll(async () => (await request.get("/api/v1/health/ready")).status(), {
      timeout: 30000,
    })
    .toBe(200);
  await page.getByRole("button", { name: "Verificar novamente" }).click();
  await expect(
    page.getByText("Seus dados estão disponíveis", { exact: true })
  ).toBeVisible();
});
test("versioned absent business endpoints and malformed JSON expose typed errors", async ({
  request,
}) => {
  const missing = await request.post("/api/v1/auth/guest");
  expect(missing.status()).toBe(404);
  expect(missing.headers()["content-type"]).toContain(
    "application/problem+json"
  );
  const bad = await request.post("/api/v1/health/live", {
    headers: { "Content-Type": "application/json" },
    data: "{",
  });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).code).toBe("INVALID_JSON");
});
