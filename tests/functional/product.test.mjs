import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { startDesktop } from "../../desktop/service.mjs";
import { testSecretStore } from "./native-fixture.mjs";
let service,
  root,
  csrf,
  cookies = "",
  session,
  workspace,
  origin;
let providerCalls = 0;
let providerFailure = false;
const password = "A-local-HTTP-test-password-2026!";
const secret = "fixture-only-provider-secret";
async function request(path, method = "GET", body, headers = {}) {
  const r = await fetch(origin + "/api/v1" + path, {
    method,
    headers: {
      Origin: origin,
      Cookie: cookies,
      ...(session ? { Authorization: "Bearer " + session.accessToken } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const set = r.headers.getSetCookie();
  if (set.length) {
    for (const entry of set) {
      const name = entry.split("=")[0];
      cookies = cookies
        .split("; ")
        .filter(c => !c.startsWith(name + "="))
        .concat(entry.split(";")[0])
        .filter(Boolean)
        .join("; ");
    }
  }
  return {
    status: r.status,
    body: r.status === 204 ? undefined : await r.json(),
    headers: r.headers,
  };
}
test.before(async () => {
  root = await mkdtemp(join(tmpdir(), "gaia-product-"));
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
    transport: async (url, init) => {
      providerCalls++;
      if (providerFailure) throw new Error("fixture network failure");
      assert(!url.includes(secret));
      assert(!url.includes("access_token="));
      assert(!url.includes("key="));
      const headers = new Headers(init.headers);
      if (url.includes("facebook")) {
        assert.equal(headers.get("Authorization"), "Bearer " + secret);
        return Response.json({
          data: [
            {
              id: "act_123",
              name: "Fixture account",
              currency: "BRL",
              timezone_name: "America/Sao_Paulo",
            },
          ],
        });
      }
      if (url.includes(":generateContent"))
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  { text: "Fixture response for integration testing only." },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 42, candidatesTokenCount: 12 },
        });
      assert.equal(headers.get("x-goog-api-key"), secret);
      return Response.json({
        models: [
          {
            name: "models/fixture-model",
            supportedGenerationMethods: ["generateContent"],
          },
        ],
      });
    },
  });
  origin = service.origin;
  csrf = (await request("/auth/bootstrap")).body.csrfToken;
});
test.after(async () => {
  if (service) await service.stop();
  if (root)
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
});
test("HTTP account creation requires native bootstrap and CSRF, then issues HttpOnly refresh cookie", async () => {
  const body = {
    name: "Owner HTTP",
    email: "http@example.invalid",
    password,
    workspaceName: "HTTP workspace",
  };
  assert.equal(
    (
      await request("/auth/register", "POST", body, {
        "Idempotency-Key": randomUUID(),
      })
    ).status,
    403
  );
  const r = await request("/auth/register", "POST", body, {
    "Idempotency-Key": randomUUID(),
    "X-CSRF-Token": csrf,
    "X-Gaia-Bootstrap-Token": service.bootstrapToken,
  });
  assert.equal(r.status, 201);
  workspace = r.body.workspaceId;
  const login = await request(
    "/auth/login",
    "POST",
    { email: body.email, password },
    { "X-CSRF-Token": csrf }
  );
  assert.equal(login.status, 200);
  assert.match(login.headers.get("set-cookie"), /HttpOnly/);
  assert.match(login.headers.get("set-cookie"), /SameSite=Strict/);
  session = login.body;
  assert(
    !JSON.stringify((await request("/workspaces")).body).includes(password)
  );
});
test("campaign saves are idempotent, versioned, persisted and constrained", async () => {
  const path = "/workspaces/" + workspace + "/campaigns";
  const body = {
      name: "Campanha HTTP",
      objective: "traffic",
      channel: "undecided",
      budgetMinor: "25099",
      currency: "BRL",
      audience: "Público local",
      notes: "Planejamento",
      startsOn: "2026-12-01",
      endsOn: "2026-12-15",
    },
    key = randomUUID();
  const r = await request(path, "POST", body, { "Idempotency-Key": key });
  assert.equal(r.status, 201);
  assert.equal(r.body.budgetMinor, "25099");
  assert.equal(
    (await request(path, "POST", body, { "Idempotency-Key": key })).body.id,
    r.body.id
  );
  assert.equal(
    (
      await request(
        path,
        "POST",
        { ...body, name: "Other" },
        { "Idempotency-Key": key }
      )
    ).status,
    409
  );
  const changed = await request(
    path + "/" + r.body.id,
    "PUT",
    { ...body, name: "Alterada", version: 1 },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(changed.status, 200);
  assert.equal(changed.body.version, 2);
  assert.equal(
    (
      await request(
        path + "/" + r.body.id,
        "PUT",
        { ...body, version: 1 },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    409
  );
  assert.equal(
    (
      await request(
        path + "/" + r.body.id + "/archive",
        "POST",
        { version: 2 },
        { "Idempotency-Key": randomUUID() }
      )
    ).body.status,
    "archived"
  );
  assert.equal(
    (await request("/workspaces/" + randomUUID() + "/campaigns")).status,
    404
  );
  assert.equal(
    (
      await request(
        path,
        "POST",
        { ...body, budgetMinor: "1.25" },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    422
  );
});
test("provider-specific vault never returns secrets and verification depends on provider transport", async () => {
  const path = "/workspaces/" + workspace + "/integrations";
  const before = providerCalls;
  const save = await request(
    path,
    "POST",
    { provider: "meta", label: "Meta fixture", accessToken: secret },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(save.status, 201);
  assert.equal(save.body.status, "not_verified");
  assert.equal(providerCalls, before);
  assert(!JSON.stringify(save.body).includes(secret));
  const r = await request(path + "/" + save.body.id + "/verify", "POST", {
    version: save.body.version,
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "connected");
  assert.equal(r.body.accounts[0].id, "act_123");
  assert(r.body.checkedAt);
  assert(!JSON.stringify(r.body).includes(secret));
  const removed = await request(
    path + "/" + r.body.id,
    "DELETE",
    { version: r.body.version },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(removed.body.configured, false);
  assert.equal(removed.body.status, "disconnected");
});
test("AI selects only verified models, enforces limits and caches requests without executing actions", async () => {
  const path = "/workspaces/" + workspace;
  const saved = await request(
    path + "/integrations",
    "POST",
    { provider: "gemini", label: "Gemini fixture", apiKey: secret },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(saved.status, 201);
  const checked = await request(
    path + "/integrations/" + saved.body.id + "/verify",
    "POST",
    { version: saved.body.version }
  );
  assert.equal(checked.status, 200);
  const model = await request(
    path + "/integrations/" + saved.body.id + "/model",
    "POST",
    { version: checked.body.version, model: "models/fixture-model" },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(model.status, 200);
  const key = randomUUID(),
    body = {
      integrationId: saved.body.id,
      message: "Fixture question",
      maxRequests: 1,
    };
  const r = await request(path + "/assistant", "POST", body, {
    "Idempotency-Key": key,
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.actionsExecuted, false);
  const count = providerCalls;
  assert.deepEqual(
    (
      await request(path + "/assistant", "POST", body, {
        "Idempotency-Key": key,
      })
    ).body,
    r.body
  );
  assert.equal(providerCalls, count);
  assert.equal(
    (
      await request(path + "/assistant", "POST", body, {
        "Idempotency-Key": randomUUID(),
      })
    ).status,
    429
  );
  const audit = await request(path + "/audit");
  assert.equal(audit.status, 200);
  assert(!JSON.stringify(audit.body).includes(secret));
  assert(audit.body.items.every(e => e.integrityVerified));
});

test("connection replacement resets verification and records real provider failures without exposing secrets", async () => {
  const path = "/workspaces/" + workspace + "/integrations";
  const body = {
    provider: "google_ads",
    label: "Google fixture",
    clientId: "fixture.apps.googleusercontent.com",
    clientSecret: secret,
    refreshToken: secret,
    developerToken: secret,
    loginCustomerId: "123-456-7890",
  };
  const key = randomUUID(),
    save = await request(path, "POST", body, { "Idempotency-Key": key });
  assert.equal(save.status, 201);
  assert.equal(save.body.settings.loginCustomerId, "1234567890");
  assert.equal(
    (await request(path, "POST", body, { "Idempotency-Key": key })).body.id,
    save.body.id
  );
  const replaced = await request(
    path + "/" + save.body.id,
    "PUT",
    { ...body, version: save.body.version },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(replaced.status, 200);
  assert.equal(replaced.body.credentialVersion, 2);
  assert.equal(replaced.body.status, "not_verified");
  assert.equal(
    (
      await request(
        path + "/" + save.body.id,
        "PUT",
        { ...body, version: save.body.version },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    409
  );
  assert.equal(
    (
      await request(path + "/" + save.body.id + "/verify", "POST", {
        version: save.body.version,
      })
    ).status,
    409
  );
  providerFailure = true;
  const checked = await request(path + "/" + save.body.id + "/verify", "POST", {
    version: replaced.body.version,
  });
  providerFailure = false;
  assert.equal(checked.status, 200);
  assert.equal(checked.body.status, "error");
  assert.equal(checked.body.checkCode, "PROVIDER_UNAVAILABLE");
  assert(checked.body.checkedAt);
  assert(!JSON.stringify(checked.body).includes(secret));
  assert.equal(
    (
      await request(
        path + "/" + save.body.id,
        "DELETE",
        { version: 1 },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    409
  );
  const removed = await request(
    path + "/" + save.body.id,
    "DELETE",
    { version: checked.body.version },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(removed.status, 200);
  const reconnected = await request(
    path + "/" + save.body.id,
    "PUT",
    { ...body, version: removed.body.version },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(reconnected.status, 200);
  assert.equal(reconnected.body.configured, true);
  assert.equal(
    (
      await request(path + "/" + randomUUID() + "/verify", "POST", {
        version: 1,
      })
    ).status,
    404
  );
  const bad = await request(
    path,
    "POST",
    { provider: "meta", label: "Bad", accessToken: "line\nfeed" },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(bad.status, 422);
});
test("campaign pagination and business bounds preserve consistent cursors and archived drafts", async () => {
  const path = "/workspaces/" + workspace + "/campaigns",
    body = {
      name: "Pagination fixture",
      objective: "leads",
      channel: "meta",
      budgetMinor: "0",
      currency: "BRL",
      audience: "",
      notes: "",
      startsOn: null,
      endsOn: null,
    };
  for (let i = 0; i < 51; i++)
    assert.equal(
      (
        await request(
          path,
          "POST",
          { ...body, name: "Fixture " + i },
          { "Idempotency-Key": randomUUID() }
        )
      ).status,
      201
    );
  const first = await request(path);
  assert.equal(first.body.items.length, 50);
  assert(first.body.nextCursor);
  const second = await request(
    path + "?before=" + encodeURIComponent(first.body.nextCursor)
  );
  assert(second.body.items.length >= 2);
  assert.equal(second.body.nextCursor, null);
  assert(
    !first.body.items.some(a => second.body.items.some(b => a.id === b.id))
  );
  assert.equal((await request(path + "?before=bad")).status, 422);
  for (const invalid of [
    { budgetMinor: "100000000001" },
    { startsOn: "2026-12-02", endsOn: "2026-12-01" },
    { name: "\n" },
  ])
    assert.equal(
      (
        await request(
          path,
          "POST",
          { ...body, ...invalid },
          { "Idempotency-Key": randomUUID() }
        )
      ).status,
      422
    );
  const item = first.body.items[0],
    archived = await request(
      path + "/" + item.id + "/archive",
      "POST",
      { version: item.version },
      { "Idempotency-Key": randomUUID() }
    );
  assert.equal(archived.body.status, "archived");
  assert.equal(
    (
      await request(
        path + "/" + item.id + "/archive",
        "POST",
        { version: 1 },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    409
  );
  const restored = await request(
    path + "/" + item.id + "/archive",
    "POST",
    { version: archived.body.version },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(restored.body.status, "draft");
  const audit = await request("/workspaces/" + workspace + "/audit");
  assert(audit.body.nextCursor);
  const next = await request(
    "/workspaces/" + workspace + "/audit?before=" + audit.body.nextCursor
  );
  assert.equal(next.status, 200);
  assert(next.body.items.every(e => e.integrityVerified));
  assert.equal(
    (await request("/workspaces/" + workspace + "/audit?before=invalid"))
      .status,
    422
  );
});
test("AI rejects unverified configuration and never retries uncertain provider outcomes", async () => {
  const base = "/workspaces/" + workspace,
    path = base + "/integrations",
    items = (await request(path)).body.items,
    gemini = items.find(
      c => c.provider === "gemini" && c.status === "connected"
    );
  assert(gemini);
  const body = {
      integrationId: gemini.id,
      message: "Failure fixture",
      maxRequests: 50,
    },
    key = randomUUID();
  providerFailure = true;
  const failed = await request(base + "/assistant", "POST", body, {
    "Idempotency-Key": key,
  });
  providerFailure = false;
  assert.equal(failed.status, 503);
  const count = providerCalls;
  assert.equal(
    (
      await request(base + "/assistant", "POST", body, {
        "Idempotency-Key": key,
      })
    ).status,
    409
  );
  assert.equal(providerCalls, count);
  assert.equal(
    (
      await request(
        base + "/assistant",
        "POST",
        { ...body, message: "Changed" },
        { "Idempotency-Key": key }
      )
    ).status,
    409
  );
  const unverified = await request(
    path,
    "POST",
    { provider: "gemini", label: "Unverified fixture", apiKey: secret },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(
    (
      await request(
        base + "/assistant",
        "POST",
        { ...body, integrationId: unverified.body.id },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    409
  );
  const checked = await request(
    path + "/" + unverified.body.id + "/verify",
    "POST",
    { version: unverified.body.version }
  );
  assert.equal(checked.status, 200);
  assert.equal(
    (
      await request(
        base + "/assistant",
        "POST",
        { ...body, integrationId: unverified.body.id },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    409
  );
  assert.equal(
    (
      await request(
        path + "/" + unverified.body.id + "/model",
        "POST",
        { model: "models/not-returned", version: checked.body.version },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    422
  );
  assert.equal(
    (
      await request(
        path + "/" + unverified.body.id + "/model",
        "POST",
        { model: "models/fixture-model", version: 1 },
        { "Idempotency-Key": randomUUID() }
      )
    ).status,
    409
  );
});

test("UTF-8 campaign notes fit the documented field limits", async () => {
  const path = "/workspaces/" + workspace + "/campaigns";
  const notes = "🌿".repeat(4500),
    audience = "á".repeat(3500);
  const r = await request(
    path,
    "POST",
    {
      name: "UTF-8 fixture",
      objective: "awareness",
      channel: "undecided",
      budgetMinor: "0",
      currency: "BRL",
      audience,
      notes,
      startsOn: null,
      endsOn: null,
    },
    { "Idempotency-Key": randomUUID() }
  );
  assert.equal(r.status, 201);
  assert.equal(r.body.notes, notes);
});
