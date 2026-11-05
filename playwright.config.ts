import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  retries: 0,
  timeout: 45000,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.GAIA_TEST_URL,
    trace: "retain-on-failure",
    browserName: "chromium",
    launchOptions: { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH },
  },
});
