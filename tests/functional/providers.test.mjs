import test from "node:test";
import assert from "node:assert/strict";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";

test("provider gateway uses fixed HTTPS origins and maps errors without response disclosure", async () => {
  const secret = { provider: "meta", accessToken: "fixture-only-secret" };
  for (const [status, code] of [
    [401, "PROVIDER_CREDENTIAL_INVALID"],
    [403, "PROVIDER_PERMISSION_MISSING"],
    [429, "RATE_LIMITED"],
    [500, "PROVIDER_UNAVAILABLE"],
  ]) {
    const g = new ProviderGateway(
      async () =>
        new Response("private error " + secret.accessToken, { status })
    );
    await assert.rejects(
      g.verify(secret),
      e => e.code === code && !e.message.includes(secret.accessToken)
    );
  }
  for (const transport of [
    async () => {
      throw new Error("private network error");
    },
    async () => new Response("not JSON"),
    async () => new Response(null),
    async () => Response.json({}),
    async () => new Response("x".repeat(2 * 1024 * 1024 + 1)),
  ])
    await assert.rejects(new ProviderGateway(transport).verify(secret), {
      code: "PROVIDER_UNAVAILABLE",
    });
  const g = new ProviderGateway();
  for (const url of [
    "http://graph.facebook.com/path",
    "https://private.invalid/path",
    "https://user:password@graph.facebook.com/path",
  ])
    await assert.rejects(g.request(url, {}), { code: "INVALID_INPUT" });
});
test("Meta and Google Ads preserve unknown metadata and never put credentials in URLs", async () => {
  const meta = new ProviderGateway(async (url, init) => {
    assert(!url.includes("fixture-token"));
    assert.equal(
      new Headers(init.headers).get("Authorization"),
      "Bearer fixture-token"
    );
    return Response.json({
      data: [
        {
          id: "act_123",
          name: "Nome real",
          currency: "BRL",
          timezone_name: "America/Sao_Paulo",
        },
        { id: "not-an-account" },
      ],
      paging: { next: "https://untrusted.invalid/ignored" },
    });
  });
  const result = await meta.verify({
    provider: "meta",
    accessToken: "fixture-token",
  });
  assert.equal(result.accounts.length, 1);
  assert.equal(result.hasMore, true);
  const google = new ProviderGateway(async (url, init) => {
    assert(!url.includes("fixture-secret"));
    if (url.includes("oauth2.googleapis.com")) {
      assert.equal(url, "https://oauth2.googleapis.com/token");
      const params = new URLSearchParams(init.body);
      assert.equal(params.get("refresh_token"), "fixture-refresh");
      assert.equal(params.get("client_secret"), "fixture-secret");
      return Response.json({ access_token: "fixture-access" });
    }
    const h = new Headers(init.headers);
    assert.equal(h.get("Authorization"), "Bearer fixture-access");
    assert.equal(h.get("developer-token"), "fixture-developer");
    assert.equal(h.get("login-customer-id"), "1234567890");
    if (url.includes("googleAds:search"))
      return Response.json({
        results: [
          {
            customerClient: {
              clientCustomer: "customers/123",
              descriptiveName: "Conta 123",
              currencyCode: "BRL",
              timeZone: "America/Sao_Paulo",
              manager: false,
              status: "ENABLED",
            },
          },
        ],
      });
    return Response.json({ resourceNames: ["customers/123", "bad"] });
  });
  const g = await google.verify({
    provider: "google_ads",
    clientId: "fixture-client",
    clientSecret: "fixture-secret",
    refreshToken: "fixture-refresh",
    developerToken: "fixture-developer",
    loginCustomerId: "123-456-7890",
  });
  assert.deepEqual(g.accounts, [
    {
      id: "123",
      name: "Conta 123",
      currency: "BRL",
      timeZone: "America/Sao_Paulo",
    },
  ]);
  await assert.rejects(
    new ProviderGateway(async () => Response.json({})).verify({
      provider: "google_ads",
    }),
    { code: "PROVIDER_CREDENTIAL_INVALID" }
  );
  let token = false;
  await assert.rejects(
    new ProviderGateway(async () => {
      if (!token) {
        token = true;
        return Response.json({ access_token: "fixture" });
      }
      return Response.json({});
    }).verify({
      provider: "google_ads",
      clientId: "c",
      clientSecret: "s",
      refreshToken: "r",
      developerToken: "d",
    }),
    { code: "PROVIDER_UNAVAILABLE" }
  );
});
test("Gemini uses the API key header, verifies generation models and returns only actual text and usage", async () => {
  const g = new ProviderGateway(async (url, init) => {
    assert(!url.includes("fixture-key"));
    assert.equal(
      new Headers(init.headers).get("x-goog-api-key"),
      "fixture-key"
    );
    if (!url.includes(":generateContent"))
      return Response.json({
        models: [
          {
            name: "models/allowed",
            supportedGenerationMethods: ["generateContent"],
          },
          {
            name: "models/embedding",
            supportedGenerationMethods: ["embedContent"],
          },
          {
            name: "https://untrusted.invalid",
            supportedGenerationMethods: ["generateContent"],
          },
        ],
        nextPageToken: "ignored",
      });
    const body = JSON.parse(init.body);
    assert.equal(body.generationConfig.maxOutputTokens, 2048);
    assert(!JSON.stringify(body).includes("fixture-key"));
    return Response.json({
      candidates: [{ content: { parts: [{ text: "Fixture text" }] } }],
    });
  });
  const s = {
    provider: "gemini",
    apiKey: "fixture-key",
    model: "models/allowed",
  };
  const verify = await g.verify(s);
  assert.deepEqual(verify.models, ["models/allowed"]);
  assert(verify.hasMore);
  const result = await g.chat(s, "Question", { workspace: "current" });
  assert.equal(result.answer, "Fixture text");
  assert.equal(result.usage.inputTokens, null);
  assert.equal(result.actionsExecuted, false);
  await assert.rejects(
    g.chat({ ...s, model: "https://untrusted.invalid" }, "Question", {}),
    { code: "INTEGRATION_NOT_CONFIGURED" }
  );
  await assert.rejects(
    new ProviderGateway(async () => Response.json({})).verify(s),
    { code: "PROVIDER_UNAVAILABLE" }
  );
  await assert.rejects(
    new ProviderGateway(async () => Response.json({ candidates: [] })).chat(
      s,
      "Q",
      {}
    ),
    { code: "PROVIDER_UNAVAILABLE" }
  );
});


test("provider gateway rejects malformed URLs before transport and closes invalid response streams", async () => {
  const url = "https://api.openai.com/v1/models";
  let calls = 0;
  const never = new ProviderGateway(async () => {
    calls++;
    throw new Error("must not contact provider");
  });
  for (const invalid of ["not a URL", "https://api.openai.com/v1/models#fragment", "https://api.openai.com:444/v1/models"]) {
    await assert.rejects(never.request(invalid, {}), { code: "INVALID_INPUT" });
  }
  assert.equal(calls, 0);

  const bytes = Buffer.concat([Buffer.from('{"text":"'), Buffer.from([0xc3, 0x28]), Buffer.from('"}')]);
  const invalid = new Response(bytes);
  await assert.rejects(new ProviderGateway(async () => invalid).request(url, {}), {
    code: "PROVIDER_UNAVAILABLE",
  });
  assert.equal(invalid.body.locked, false);

  let cancelled = false;
  const oversized = new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1)); },
    cancel() { cancelled = true; },
  }));
  await assert.rejects(new ProviderGateway(async () => oversized).request(url, {}), {
    code: "PROVIDER_UNAVAILABLE",
  });
  assert.equal(cancelled, true);
  assert.equal(oversized.body.locked, false);

  const interrupted = new Response(new ReadableStream({
    pull(controller) { controller.error(new Error("private transport failure")); },
  }));
  await assert.rejects(new ProviderGateway(async () => interrupted).request(url, {}),
    error => error.code === "PROVIDER_UNAVAILABLE" && !error.message.includes("private"));
  assert.equal(interrupted.body.locked, false);

  const valid = Response.json({ data: [] });
  assert.deepEqual(await new ProviderGateway(async () => valid).request(url, {}), { data: [] });
  assert.equal(valid.body.locked, false);

  let unexpectedBodyCancelled = false;
  const unexpectedBody = new Response(new ReadableStream({
    cancel() { unexpectedBodyCancelled = true; },
  }), { status: 200 });
  await assert.rejects(new ProviderGateway(async () => unexpectedBody).requestNoContent(url, {}), {
    code: "PROVIDER_UNAVAILABLE",
  });
  assert.equal(unexpectedBodyCancelled, true);
  await new ProviderGateway(async () => new Response(null, { status: 204 })).requestNoContent(url, {});
});
