import { chromium, expect } from "@playwright/test";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { startDesktop } from "../../desktop/service.mjs";
import { testSecretStore } from "./native-fixture.mjs";

const token = "ad-connection-fixture-secret-only";
const uuid = "11111111-1111-4111-8111-111111111111";
const cases = [
  {
    provider: "tiktok_ads",
    extra: { accountId: "123" },
    host: "business-api.tiktok.com",
    path: "/open_api/v1.3/advertiser/info/",
    response: {
      code: 0,
      data: {
        list: [
          { advertiser_id: "123", name: "TikTok account", currency: "BRL" },
        ],
      },
    },
    id: "123",
  },
  {
    provider: "spotify_ads",
    extra: { accountId: uuid },
    host: "api-partner.spotify.com",
    path: "/ads/v3/ad_accounts/" + uuid,
    response: { id: uuid, name: "Spotify account", currency_code: "BRL" },
    id: uuid,
  },
  {
    provider: "pinterest_ads",
    extra: {},
    host: "api.pinterest.com",
    path: "/v5/ad_accounts",
    response: {
      items: [
        {
          id: "234",
          name: "Pinterest account",
          currency: "BRL",
          time_zone: "AMERICA_SAO_PAULO",
        },
      ],
      bookmark: "opaque-next-page",
    },
    id: "234",
  },
  {
    provider: "linkedin_ads",
    extra: {},
    host: "api.linkedin.com",
    path: "/rest/adAccounts",
    response: {
      elements: [{ id: 345, name: "LinkedIn account", currency: "BRL" }],
    },
    id: "345",
  },
  {
    provider: "snapchat_ads",
    extra: { accountId: uuid },
    host: "adsapi.snapchat.com",
    path: "/v1/adaccounts/" + uuid,
    response: {
      request_status: "SUCCESS",
      adaccounts: [
        {
          sub_request_status: "SUCCESS",
          adaccount: { id: uuid, name: "Snap account", currency: "BRL" },
        },
      ],
    },
    id: uuid,
  },
  {
    provider: "amazon_ads",
    extra: { clientId: "fixture-app", region: "na" },
    host: "advertising-api.amazon.com",
    path: "/v2/profiles",
    response: [
      {
        profileId: 456,
        accountInfo: { name: "Amazon account" },
        currencyCode: "BRL",
      },
    ],
    id: "456",
  },
  {
    provider: "microsoft_ads",
    extra: { developerToken: "fixture-developer-secret" },
    host: "clientcenter.api.bingads.microsoft.com",
    path: "/CustomerManagement/v13/Accounts/Search",
    response: {
      Accounts: [{ Id: "567", Name: "Microsoft account", CurrencyCode: "BRL" }],
    },
    id: "567",
  },
];
function transportFor(c, seen = []) {
  return async (url, init) => {
    const parsed = new URL(url),
      headers = new Headers(init.headers);
    assert.equal(parsed.hostname, c.host);
    assert(!url.includes(token));
    assert(!url.includes("fixture-developer-secret"));
    assert.equal(init.redirect, "error");
    assert(init.signal);
    assert.equal(
      headers.get(
        c.provider === "tiktok_ads" ? "Access-Token" : "Authorization"
      ),
      c.provider === "tiktok_ads" ? token : "Bearer " + token
    );
    seen.push(url);
    if (parsed.pathname.endsWith("CurrentUser/Query")) {
      assert.equal(init.method, "POST");
      return Response.json({ User: { Id: "42" } });
    }
    assert.equal(parsed.pathname, c.path);
    if (c.provider === "microsoft_ads") {
      assert.equal(headers.get("DeveloperToken"), c.extra.developerToken);
      assert.equal(JSON.parse(init.body).Predicates[0].Value, "42");
      assert.equal(JSON.parse(init.body).PageInfo.Size, 100);
    } else assert(!init.method || init.method === "GET");
    if (c.provider === "tiktok_ads")
      assert.deepEqual(JSON.parse(parsed.searchParams.get("advertiser_ids")), [
        "123",
      ]);
    if (c.provider === "linkedin_ads")
      assert.equal(headers.get("X-Restli-Protocol-Version"), "2.0.0");
    if (c.provider === "amazon_ads")
      assert.equal(
        headers.get("Amazon-Advertising-API-ClientId"),
        "fixture-app"
      );
    return Response.json(c.response);
  };
}
for (const c of cases)
  test(
    c.provider +
      " connects through a bounded authenticated account query, without writes or secrets in URLs",
    async () => {
      const seen = [];
      const result = await new ProviderGateway(transportFor(c, seen)).verify({
        provider: c.provider,
        accessToken: token,
        ...c.extra,
      });
      assert.equal(result.accounts[0].id, c.id);
      assert.equal(result.accounts[0].currency, "BRL");
      if (c.provider === "pinterest_ads")
        assert.equal(result.accounts[0].timeZone, "AMERICA_SAO_PAULO");
      assert.deepEqual(result.models, []);
      assert.equal(result.hasMore, c.provider === "pinterest_ads");
      assert.equal(seen.length, c.provider === "microsoft_ads" ? 2 : 1);
    }
  );
test("new connections refuse malformed responses, foreign accounts, failed subrequests and unauthorized credentials", async () => {
  for (const c of cases) {
    for (const response of [
      Response.json({}),
      Response.json({ private: token }, { status: 401 }),
      new Response("private " + token),
    ]) {
      await assert.rejects(
        new ProviderGateway(async () => response).verify({
          provider: c.provider,
          accessToken: token,
          ...c.extra,
        }),
        e => !e.message.includes(token)
      );
    }
  }
  for (const provider of ["spotify_ads", "snapchat_ads"]) {
    const c = cases.find(c => c.provider === provider);
    const body =
      provider === "spotify_ads"
        ? { id: "22222222-2222-4222-8222-222222222222" }
        : {
            request_status: "SUCCESS",
            adaccounts: [
              { sub_request_status: "ERROR", adaccount: { id: uuid } },
            ],
          };
    await assert.rejects(
      new ProviderGateway(async () => Response.json(body)).verify({
        provider,
        accessToken: token,
        ...c.extra,
      }),
      { code: "PROVIDER_UNAVAILABLE" }
    );
  }
  await assert.rejects(
    new ProviderGateway(async () =>
      Response.json({ code: 40104, message: token })
    ).verify({ provider: "tiktok_ads", accessToken: token, accountId: "123" }),
    { code: "PROVIDER_CREDENTIAL_INVALID" }
  );
});
test("Amazon region selection uses only fixed official origins", async () => {
  for (const [region, host] of [
    ["eu", "advertising-api-eu.amazon.com"],
    ["fe", "advertising-api-fe.amazon.com"],
  ]) {
    const g = new ProviderGateway(async url => {
      assert.equal(new URL(url).hostname, host);
      return Response.json([]);
    });
    assert.equal(
      (
        await g.verify({
          provider: "amazon_ads",
          accessToken: token,
          clientId: "app",
          region,
        })
      ).accounts.length,
      0
    );
  }
  let called = false;
  await assert.rejects(
    new ProviderGateway(async () => {
      called = true;
      return Response.json([]);
    }).verify({
      provider: "amazon_ads",
      accessToken: token,
      clientId: "app",
      region: "https://private.invalid",
    }),
    { code: "INVALID_INPUT" }
  );
  assert.equal(called, false);
});
test("64-bit account identifiers are preserved without rounding", async () => {
  const gateway = new ProviderGateway(
    async () =>
      new Response(
        '[{"profileId":9223372036854775807,"accountInfo":{"name":"Large ID account"},"currencyCode":"BRL"}]',
        { headers: { "Content-Type": "application/json" } }
      )
  );
  const result = await gateway.verify({
    provider: "amazon_ads",
    accessToken: token,
    clientId: "app",
    region: "na",
  });
  assert.equal(result.accounts[0].id, "9223372036854775807");
});
test(
  "all new connections persist through real HTTP/PostgreSQL, keep credentials private and enforce workspace isolation",
  { timeout: 120000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "gaia-ad-connections-"));
    let service, session, browser;
    let cookies = "";
    try {
      let current;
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
        transport: (url, init) => transportFor(current)(url, init),
      });
      const request = async (path, method = "GET", body, headers = {}) => {
        const r = await fetch(service.origin + "/api/v1" + path, {
          method,
          headers: {
            Origin: service.origin,
            Cookie: cookies,
            ...(session
              ? { Authorization: "Bearer " + session.accessToken }
              : {}),
            ...(body === undefined
              ? {}
              : {
                  "Content-Type": "application/json",
                  "Idempotency-Key": randomUUID(),
                }),
            ...headers,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        for (const entry of r.headers.getSetCookie()) {
          const name = entry.split("=")[0];
          cookies = cookies
            .split("; ")
            .filter(c => !c.startsWith(name + "="))
            .concat(entry.split(";")[0])
            .filter(Boolean)
            .join("; ");
        }
        return {
          status: r.status,
          body: r.status === 204 ? undefined : await r.json(),
        };
      };
      const csrf = (await request("/auth/bootstrap")).body.csrfToken;
      const credentials = {
        email: "ads@example.invalid",
        password: "A-connection-test-password-2026!",
      };
      const registered = await request(
        "/auth/register",
        "POST",
        { ...credentials, name: "Ads owner", workspaceName: "Ads test" },
        {
          "X-CSRF-Token": csrf,
          "X-Gaia-Bootstrap-Token": service.bootstrapToken,
        }
      );
      assert.equal(registered.status, 201);
      session = (
        await request("/auth/login", "POST", credentials, {
          "X-CSRF-Token": csrf,
        })
      ).body;
      const base = "/workspaces/" + registered.body.workspaceId;
      for (const c of cases) {
        current = c;
        const created = await request(base + "/integrations", "POST", {
          provider: c.provider,
          label: c.provider,
          accessToken: token,
          ...c.extra,
        });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        assert(!JSON.stringify(created.body).includes(token));
        assert(
          !JSON.stringify(created.body).includes("fixture-developer-secret")
        );
        const checked = await request(
          base + "/integrations/" + created.body.id + "/verify",
          "POST",
          { version: created.body.version }
        );
        assert.equal(checked.status, 200);
        assert.equal(
          checked.body.status,
          "connected",
          JSON.stringify(checked.body)
        );
        assert.equal(checked.body.accounts[0].id, c.id);
        const foreign = await request(
          "/workspaces/" +
            randomUUID() +
            "/integrations/" +
            created.body.id +
            "/verify",
          "POST",
          { version: checked.body.version }
        );
        assert.equal(foreign.status, 404);
        const disconnected = await request(
          base + "/integrations/" + created.body.id,
          "DELETE",
          { version: checked.body.version }
        );
        assert.equal(disconnected.status, 200);
        assert.equal(disconnected.body.configured, false);
        assert.equal(disconnected.body.accounts.length, 0);
      }
      const catalog = (await request(base + "/ad-platforms")).body.items;
      for (const c of cases) {
        const entry = catalog.find(item => item.id === c.provider);
        assert(
          entry.capabilities.some(
            cap =>
              cap.operation === "account_discovery" &&
              cap.implementation === "implemented"
          )
        );
        assert(
          entry.capabilities
            .filter(cap =>
              ["create_paused", "insights", "activate"].includes(cap.operation)
            )
            .every(cap => cap.implementation === "not_implemented")
        );
      }
      browser = await chromium.launch({
        ...(process.env.CHROMIUM_EXECUTABLE_PATH
          ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
          : existsSync("/usr/bin/chromium")
            ? { executablePath: "/usr/bin/chromium" }
            : {}),
        args: process.platform === "linux" ? ["--no-sandbox"] : [],
      });
      const page = await browser.newPage();
      await page.goto(service.origin);
      await page.getByLabel("E-mail", { exact: true }).fill(credentials.email);
      await page
        .getByLabel("Senha", { exact: true })
        .fill(credentials.password);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Conexões", exact: true })
        .click();
      const names = {
        tiktok_ads: "TikTok Ads",
        spotify_ads: "Spotify Ads",
        pinterest_ads: "Pinterest Ads",
        microsoft_ads: "Microsoft Advertising",
        linkedin_ads: "LinkedIn Ads",
        snapchat_ads: "Snapchat Ads",
        amazon_ads: "Amazon Ads",
      };
      for (const c of cases) {
        current = c;
        await page
          .getByRole("button", {
            name: "Conectar " + names[c.provider],
            exact: true,
          })
          .click();
        const modal = page.getByRole("dialog");
        await expect(modal.getByLabel("Serviço", { exact: true })).toHaveValue(
          c.provider
        );
        const label = "UI " + names[c.provider];
        await modal
          .getByLabel("Nome para identificar a conexão", { exact: true })
          .fill(label);
        await modal.locator('input[name="accessToken"]').fill(token);
        for (const [name, value] of Object.entries(c.extra)) {
          if (name === "region")
            await modal.locator('select[name="region"]').selectOption(value);
          else await modal.locator('input[name="' + name + '"]').fill(value);
        }
        await modal
          .getByRole("button", { name: "Salvar credenciais", exact: true })
          .click();
        await expect(modal).toHaveCount(0);
        const card = page
          .getByRole("heading", { name: label, exact: true })
          .locator("..");
        await card
          .getByRole("button", { name: "Verificar conexão", exact: true })
          .click();
        await expect(
          card.getByText("Conectada", { exact: true })
        ).toBeVisible();
        await expect(card.getByText(new RegExp(c.id))).toBeVisible();
      }
      await expect(
        page.getByText(
          /SDK|0 capacidades implementadas|Versão Final|sdk_evidence_live_pending/
        )
      ).toHaveCount(0);
    } finally {
      if (browser) await browser.close();
      if (service) await service.stop();
      await rm(root, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    }
  }
);
