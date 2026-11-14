import test from "node:test";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { join, resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { legacyInstallation } from "./native-fixture.mjs";
import { nativeSecurity } from "../../desktop/security.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import { migrationDatabase } from "../../scripts/migration-database.mjs";
import { createProduct } from "../../server/dist/bootstrap/product.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { createApp } from "../../server/dist/http/app.js";
const publicOrigin = "https://gaia-fixture.cloudfront.net";
test("remote migration boundary requires RDS, migrator identity and verified TLS", () => {
  const url =
    "postgresql://gaia_migrator:fixture@db.abcdefghijkl.us-east-1.rds.amazonaws.com/gaia";
  for (const cloud of [
    undefined,
    {},
    { ssl: false },
    { ssl: { ca: "-----BEGIN CERTIFICATE-----", rejectUnauthorized: false } },
    { ssl: { ca: "invalid", rejectUnauthorized: true } },
  ])
    assert.throws(() => migrationDatabase(url, cloud));
  const cloud = {
    ssl: { ca: "-----BEGIN CERTIFICATE-----", rejectUnauthorized: true },
  };
  assert.equal(migrationDatabase(url, cloud).ssl.rejectUnauthorized, true);
  for (const value of [
    url + "?sslmode=disable",
    url.replace("gaia_migrator", "gaia_app"),
    url.replace("rds.amazonaws.com", "evil.example"),
    url.replace("db.abcdefghijkl.us-east-1.rds.amazonaws.com", "localhost"),
  ])
    assert.throws(() => migrationDatabase(value, cloud));
  assert.deepEqual(
    migrationDatabase("postgresql://gaia_migrator:fixture@localhost/gaia"),
    { ssl: false }
  );
});
test(
  "web product authenticates edge, requires private first-owner code and serves honest web UI",
  { timeout: 120000 },
  async () => {
    const native = await legacyInstallation(),
      security = await nativeSecurity(
        native.dataRoot,
        native.secretStore,
        false
      );
    let db, product, server, browser;
    try {
      await migrateAll(
        native.adminUrl,
        native.credentials.app,
        security.authPassword,
        async () => {}
      );
      db = createDatabase(
        { databaseUrl: native.appUrl, poolMax: 2, dbTimeoutMs: 2000 },
        true
      );
      const authUrl = new URL(native.adminUrl);
      authUrl.username = "gaia_auth";
      authUrl.password = security.authPassword;
      product = await createProduct(
        db.pool,
        authUrl.href,
        security,
        async () => {
          assert.fail("No real provider call is authorized in this test");
        },
        join(native.dataRoot, "media")
      );
      const originToken = randomBytes(32).toString("base64url");
      server = createApp(
        db,
        {
          staticDirectory: resolve("dist/public"),
          web: { publicOrigin, originToken },
        },
        product
      ).listen(0, "127.0.0.1");
      await once(server, "listening");
      const local = "http://127.0.0.1:" + server.address().port;
      const edge = (path, options = {}) =>
        new Promise((done, reject) => {
          const headers = new Headers({
            Host: new URL(publicOrigin).host,
            "X-Gaia-Origin": originToken,
          });
          for (const [name, value] of new Headers(options.headers))
            headers.set(name, value);
          const request = httpRequest(
            local + path,
            {
              method: options.method ?? "GET",
              headers: Object.fromEntries(headers),
            },
            response => {
              const chunks = [];
              response.on("data", chunk => chunks.push(chunk));
              response.on("end", () => {
                const resultHeaders = new Headers();
                for (let i = 0; i < response.rawHeaders.length; i += 2)
                  resultHeaders.append(
                    response.rawHeaders[i],
                    response.rawHeaders[i + 1]
                  );
                done(
                  new Response(Buffer.concat(chunks), {
                    status: response.statusCode,
                    headers: resultHeaders,
                  })
                );
              });
            }
          );
          request.on("error", reject);
          request.end(options.body);
        });
      assert.equal((await fetch(local + "/api/v1/health/ready")).status, 200);
      assert.equal(
        (
          await fetch(local + "/api/v1/auth/bootstrap", {
            headers: {
              Host: new URL(publicOrigin).host,
              "X-Forwarded-Proto": "https",
            },
          })
        ).status,
        404
      );
      assert.equal(
        (await edge("/", { headers: { "X-Gaia-Origin": "wrong" } })).status,
        404
      );
      assert.equal(
        (await edge("/", { headers: { Host: "foreign.example" } })).status,
        404
      );
      assert.equal(
        (await edge("/", { headers: { Origin: "https://foreign.example" } }))
          .status,
        404
      );
      const boot = await edge("/api/v1/auth/bootstrap"),
        b = await boot.json(),
        cookie = boot.headers.getSetCookie()[0];
      assert.equal(b.deployment, "web");
      assert.equal(b.setupTokenRequired, true);
      assert.equal(b.registrationOpen, true);
      assert.ok(!JSON.stringify(b).includes(security.bootstrapToken));
      assert.match(cookie, /Secure/);
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /SameSite=Strict/);
      const body = {
        name: "Cloud Owner",
        email: "cloud@example.invalid",
        password: "A-fixture-cloud-password-2026!",
        workspaceName: "Cloud Workspace",
      };
      const headers = {
        Cookie: cookie.split(";")[0],
        "Content-Type": "application/json",
        "X-CSRF-Token": b.csrfToken,
        "Idempotency-Key": randomUUID(),
      };
      const noOrigin = await edge("/api/v1/auth/register", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      assert.equal((await noOrigin.json()).code, "CSRF_INVALID");
      const noCode = await edge("/api/v1/auth/register", {
        method: "POST",
        headers: { ...headers, Origin: publicOrigin },
        body: JSON.stringify(body),
      });
      assert.equal((await noCode.json()).code, "BOOTSTRAP_REQUIRED");
      browser = await chromium.launch({
        executablePath:
          process.env.CHROMIUM_EXECUTABLE_PATH ||
          (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
      });
      const context = await browser.newContext();
      await context.route(publicOrigin + "/**", async route => {
        const request = route.request(),
          response = await edge(
            new URL(request.url()).pathname + new URL(request.url()).search,
            {
              method: request.method(),
              headers: request.headers(),
              body: request.postData() ?? undefined,
            }
          );
        const responseHeaders = Object.fromEntries(response.headers.entries());
        const cookies = response.headers.getSetCookie();
        if (cookies.length) responseHeaders["set-cookie"] = cookies.join("\n");
        await route.fulfill({
          status: response.status,
          headers: responseHeaders,
          body: Buffer.from(await response.arrayBuffer()),
        });
      });
      const page = await context.newPage(),
        errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(publicOrigin);
      await page
        .getByLabel("Código de configuração da instalação", { exact: true })
        .fill(security.bootstrapToken);
      await page.getByLabel("Seu nome", { exact: true }).fill(body.name);
      await page.getByLabel("E-mail", { exact: true }).fill(body.email);
      await page.getByLabel("Senha", { exact: true }).fill(body.password);
      await page
        .getByLabel("Repita a senha", { exact: true })
        .fill(body.password);
      await page
        .getByLabel("Nome do seu espaço de trabalho", { exact: true })
        .fill(body.workspaceName);
      await page
        .getByRole("button", { name: "Criar conta e começar", exact: true })
        .click();
      await expect(page.getByRole("navigation")).toBeVisible();
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Configurações", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Cópias e recuperação na nuvem",
          exact: true,
        })
      ).toBeVisible();
      await expect(
        page.getByRole("heading", {
          name: "Cópias automáticas deste computador",
        })
      ).toHaveCount(0);
      assert.deepEqual(
        (await new AxeBuilder({ page }).analyze()).violations,
        []
      );
      assert.deepEqual(errors, []);
      assert.equal(
        (await (await edge("/api/v1/auth/bootstrap")).json()).registrationOpen,
        false
      );
      const login = await edge("/api/v1/auth/login", {
        method: "POST",
        headers: { ...headers, Origin: publicOrigin },
        body: JSON.stringify({ email: body.email, password: body.password }),
      });
      assert.equal(login.status, 200);
      assert.match(login.headers.getSetCookie()[0], /Secure/);
    } finally {
      await browser?.close();
      if (server) await new Promise(done => server.close(done));
      await product?.close();
      await db?.close();
      await native.cleanup();
    }
  }
);
