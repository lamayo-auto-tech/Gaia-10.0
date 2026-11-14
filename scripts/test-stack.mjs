import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { parse } from "dotenv";
import { trustLocalCertificate } from "./trust-local.mjs";
import { buildCAFile } from "./build-ca.mjs";

await mkdir(".local", { recursive: true, mode: 0o700 });
const envFile = resolve(".local/test.env");
try {
  await access(envFile);
} catch {
  await writeFile(
    envFile,
    `COMPOSE_PROJECT_NAME=gaia-m0-test\nGAIA_HTTPS_PORT=8444\nGAIA_MIGRATOR_PASSWORD=${randomBytes(32).toString("hex")}\nGAIA_APP_PASSWORD=${randomBytes(32).toString("hex")}\nGAIA_BUILD_CA_FILE=${await buildCAFile()}\n`,
    { flag: "wx", mode: 0o600 }
  );
}
const config = parse(await readFile(envFile));
const compose = [
  "compose",
  "--project-name",
  "gaia-m0-test",
  "--env-file",
  envFile,
  "-f",
  "compose.yaml",
  "-f",
  "tests/compose.override.yaml",
];
execFileSync(
  "docker",
  [...compose, "up", "-d", "--no-build", "--wait", "--wait-timeout", "120"],
  { stdio: "inherit" }
);
const caFile = resolve(".local/test-ca.crt");
execFileSync(
  "docker",
  [
    ...compose,
    "cp",
    "frontend:/data/caddy/pki/authorities/local/root.crt",
    caFile,
  ],
  { stdio: "pipe" }
);
await trustLocalCertificate(caFile, "GAIA M0 test");
let browser;
if (process.env.PLAYWRIGHT_USE_BUNDLED_BROWSER !== "1") {
  for (const candidate of [
    process.env.CHROMIUM_EXECUTABLE_PATH,
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
  ].filter(Boolean)) {
    try {
      await access(candidate);
      browser = candidate;
      break;
    } catch {
      /* Try another installed browser. */
    }
  }
}
const env = {
  ...process.env,
  GAIA_TEST_STACK: "gaia-m0-test",
  GAIA_TEST_ENV_FILE: envFile,
  NODE_EXTRA_CA_CERTS: caFile,
  GAIA_TEST_URL: "https://localhost:8444",
  TEST_DATABASE_URL: `postgresql://gaia_app:${config.GAIA_APP_PASSWORD}@127.0.0.1:55432/gaia_m0`,
  TEST_MIGRATION_DATABASE_URL: `postgresql://gaia_migrator:${config.GAIA_MIGRATOR_PASSWORD}@127.0.0.1:55432/gaia_m0`,
  TEST_APP_PASSWORD: config.GAIA_APP_PASSWORD,
};
if (browser) env.CHROMIUM_EXECUTABLE_PATH = browser;
for (const script of ["test:integration", "test:e2e"]) {
  const result = spawnSync("npm", ["run", script], { env, stdio: "inherit" });
  if (result.status !== 0) {
    process.exitCode = result.status || 1;
    break;
  }
}
console.log(
  "The isolated test stack and volumes are retained; no previous database was reset."
);
