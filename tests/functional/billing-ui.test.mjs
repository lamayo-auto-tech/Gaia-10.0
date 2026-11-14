import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { request as httpRequest } from "node:http";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { commercialFixture } from "./commercial-fixture.mjs";
import { billingConfig, stripeFixture } from "./billing-fixture.mjs";
import { createApp } from "../../server/dist/http/app.js";
import { createDatabase } from "../../server/dist/adapters/postgres/database.js";
import { conforms } from "../../server/dist/http/contracts.js";

test(
  "compiled web billing enforces owner/tenant/origin boundaries and displays hosted monthly checkout and invoices on desktop/mobile",
  { timeout: 120000 },
  async () => {
    const stripe = stripeFixture(),
      f = await commercialFixture(undefined, {
        config: billingConfig,
        required: true,
        fetcher: stripe.fetcher,
      }),
      publicOrigin = billingConfig.publicOrigin,
      originToken = randomBytes(32).toString("base64url"),
      db = createDatabase(
        { databaseUrl: f.native.appUrl, poolMax: 2, dbTimeoutMs: 1000 },
        true
      ),
      server = createApp(
        db,
        {
          staticDirectory: resolve("dist/public"),
          web: { publicOrigin, originToken },
        },
        f.product
      ).listen(0, "127.0.0.1");
    await once(server, "listening");
    const local = "http://127.0.0.1:" + server.address().port;
    const edge = (path, options = {}) =>
      new Promise((done, reject) => {
        const headers = new Headers(options.headers);
        headers.set("Host", new URL(publicOrigin).host);
        headers.set("X-Gaia-Origin", originToken);
        const request = httpRequest(
          local + path,
          {
            method: options.method ?? "GET",
            headers: Object.fromEntries(headers),
          },
          response => {
            const chunks = [];
            response.on("data", c => chunks.push(c));
            response.on("end", () => {
              const h = new Headers();
              for (let i = 0; i < response.rawHeaders.length; i += 2)
                h.append(response.rawHeaders[i], response.rawHeaders[i + 1]);
              done(
                new Response(Buffer.concat(chunks), {
                  status: response.statusCode,
                  headers: h,
                })
              );
            });
          }
        );
        request.on("error", reject);
        request.end(options.body);
      });
    const base = "/api/v1/workspaces/" + f.workspace + "/billing",
      headers = {
        Authorization: "Bearer " + f.login.body.accessToken,
        "Content-Type": "application/json",
        Origin: publicOrigin,
        "Idempotency-Key": randomUUID(),
      };
    let browser;
    try {
      assert.equal((await edge(base)).status, 401);
      const noOrigin = { ...headers };
      delete noOrigin.Origin;
      assert.equal(
        (
          await edge(base + "/checkout", {
            method: "POST",
            headers: noOrigin,
            body: "{}",
          })
        ).status,
        403
      );
      assert.equal(
        (
          await edge(base + "/checkout", {
            method: "POST",
            headers,
            body: JSON.stringify({ priceId: "price_browser_untrusted" }),
          })
        ).status,
        422
      );
      assert.equal(
        (
          await edge("/api/v1/workspaces/" + randomUUID() + "/billing", {
            headers,
          })
        ).status,
        404
      );
      assert.equal(
        (
          await edge("/api/v1/webhooks/stripe", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Stripe-Signature": "invalid",
            },
            body: "{}",
          })
        ).status,
        400
      );
      const read = await edge(base, { headers });
      assert(conforms("BillingSnapshot", await read.json()));
      const invite = await f.product.store.run(
        f.actor,
        f.workspace,
        "owner",
        t =>
          f.product.workspaces.invite(
            t,
            "billing-analyst@example.invalid",
            "analyst",
            randomUUID()
          )
      );
      await f.product.auth.register(
        {
          name: "Billing Analyst",
          email: "billing-analyst@example.invalid",
          password: f.password,
          invitationCode: invite.inviteCode,
        },
        randomUUID(),
        undefined,
        "local"
      );
      const analyst = await f.product.auth.login(
          "billing-analyst@example.invalid",
          f.password,
          "local"
        ),
        analystHeaders = {
          ...headers,
          Authorization: "Bearer " + analyst.body.accessToken,
        };
      const analystSnapshot = await edge(base, { headers: analystHeaders });
      assert.equal(analystSnapshot.status, 200);
      assert.equal((await analystSnapshot.json()).canManage, false);
      const calls = stripe.calls.length;
      for (const [suffix, method, body] of [
        ["/checkout", "POST", "{}"],
        ["/portal", "POST", "{}"],
        ["/invoices", "GET", undefined],
        ["/profile", "PUT", '{"personType":"company"}'],
      ])
        assert.equal(
          (await edge(base + suffix, { method, headers: analystHeaders, body }))
            .status,
          403
        );
      assert.equal(stripe.calls.length, calls);
      browser = await chromium.launch({
        executablePath:
          process.env.CHROMIUM_EXECUTABLE_PATH ||
          (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
      });
      const context = await browser.newContext({
        timezoneId: "America/Sao_Paulo",
      });
      await context.route(publicOrigin + "/**", async route => {
        const req = route.request(),
          u = new URL(req.url()),
          r = await edge(u.pathname + u.search, {
            method: req.method(),
            headers: req.headers(),
            body: req.postData() ?? undefined,
          }),
          h = Object.fromEntries(r.headers.entries()),
          cookies = r.headers.getSetCookie();
        if (cookies.length) h["set-cookie"] = cookies.join("\n");
        await route.fulfill({
          status: r.status,
          headers: h,
          body: Buffer.from(await r.arrayBuffer()),
        });
      });
      const page = await context.newPage(),
        errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(publicOrigin + "/?billing=success");
      await page
        .getByLabel("E-mail", { exact: true })
        .fill("fixture@example.invalid");
      await page.getByLabel("Senha", { exact: true }).fill(f.password);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await expect(
        page.getByRole("heading", {
          name: "Assinatura e cobrança",
          exact: true,
        })
      ).toBeVisible();
      await expect(
        page.getByText(
          "Ambiente de teste Stripe. Estes pagamentos não são cobranças reais.",
          { exact: true }
        )
      ).toBeVisible();
      await expect(page.getByText("Ainda não", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: "Assinar por R$ 79,90/mês",
          exact: true,
        })
      ).toBeEnabled();
      await page
        .getByRole("button", { name: "Assinar por R$ 79,90/mês", exact: true })
        .click();
      await expect(
        page.getByRole("link", {
          name: "Continuar no Checkout seguro do Stripe",
        })
      ).toHaveAttribute("href", /^https:\/\/checkout\.stripe\.com\//);
      assert(!(await f.product.billing.snapshot(f.actor, f.workspace)).paid);
      const c = [...stripe.customers.keys()][0];
      stripe.active(c);
      const e = stripe.signed("invoice.paid", {
        id: "in_fixture",
        customer: c,
      });
      const receipt = await edge("/api/v1/webhooks/stripe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Stripe-Signature": e.signature,
        },
        body: e.raw,
      });
      assert.equal(receipt.status, 200);
      assert(conforms("BillingWebhookReceipt", await receipt.json()));
      await f.product.billing.processEvent();
      await f.product.billing.reconcileNext();
      await page.reload();
      await expect(page.getByText("Sim", { exact: true })).toBeVisible();
      await page
        .getByRole("button", { name: "Consultar faturas", exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "Ver fatura no Stripe" })
      ).toHaveAttribute("href", /^https:\/\/invoice\.stripe\.com\//);
      await expect(
        page.getByText("79,90 BRL · Paga", { exact: true })
      ).toBeVisible();
      await page
        .getByLabel("Tipo de pessoa", { exact: true })
        .selectOption("company");
      await page
        .getByRole("button", { name: "Salvar perfil", exact: true })
        .click();
      await expect(
        page.getByText("Perfil de cobrança salvo.", { exact: true })
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Gerenciar assinatura", exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "Abrir Gerenciar assinatura no Stripe" })
      ).toHaveAttribute("href", /^https:\/\/billing\.stripe\.com\//);
      assert.equal(await page.locator("input").count(), 0);
      assert.deepEqual(
        (await new AxeBuilder({ page }).analyze()).violations,
        []
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(
        page.getByRole("heading", {
          name: "Assinatura e cobrança",
          exact: true,
        })
      ).toBeVisible();
      assert(
        await page.evaluate(
          () =>
            globalThis.document.documentElement.scrollWidth <=
            globalThis.innerWidth
        )
      );
      assert.deepEqual(
        (await new AxeBuilder({ page }).analyze()).violations,
        []
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      await new Promise(done => server.close(done));
      await db.close();
      await f.close();
    }
  }
);
