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
  origin,
  cookie = "",
  csrf,
  session,
  ws,
  connection,
  plan,
  gemini;
let emptyInsights = false;
let rejectAd = false;
let failNetwork = false;
let next = 1000;
const states = new Map(),
  calls = [];
let aiOutput;
const password = "A-commercial-fixture-password-2026!";
const day = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
}).format(new Date());
const blueprint = {
  name: "Campanha real de teste isolado",
  goal: "traffic",
  currency: "BRL",
  startsOn: day,
  endsOn: day,
  landingUrl: "https://www.amazon.com.br/oferta",
  summary: "Contrato de campanha complexa, sem chamadas externas.",
  specialCategory: "NONE",
  platforms: [
    {
      provider: "meta",
      dailyBudgetMinor: "3000",
      groups: [
        {
          name: "Grupo Brasil",
          audience: "Pessoas adultas no Brasil",
          audienceMode: "broad",
          ageMin: 18,
          ageMax: 65,
          countryCodes: ["BR"],
          locationQueries: [],
          maxCpcMinor: "100",
          keywords: [],
          negativeKeywords: [],
          ads: [
            {
              name: "Variação A",
              headlines: [
                "Conheça a oferta",
                "Veja os detalhes",
                "Escolha seu produto",
              ],
              descriptions: [
                "Acesse o site e conheça os detalhes.",
                "Compare as opções e saiba mais.",
              ],
              primaryText: "Conheça as opções disponíveis no site.",
              callToAction: "LEARN_MORE",
              imageAssetId: null,
            },
          ],
        },
      ],
    },
  ],
};
async function request(
  path,
  method = "GET",
  body,
  key = randomUUID(),
  extra = {}
) {
  const headers = {
    Origin: origin,
    Cookie: cookie,
    ...(session ? { Authorization: "Bearer " + session.accessToken } : {}),
    "Idempotency-Key": key,
    ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    ...extra,
  };
  const r = await fetch(origin + "/api/v1" + path, {
    method,
    headers,
    body:
      body === undefined
        ? undefined
        : Buffer.isBuffer(body)
          ? body
          : JSON.stringify(body),
  });
  for (const item of r.headers.getSetCookie()) {
    const name = item.split("=")[0];
    cookie = cookie
      .split("; ")
      .filter(v => !v.startsWith(name + "="))
      .concat(item.split(";")[0])
      .filter(Boolean)
      .join("; ");
  }
  return { status: r.status, body: r.status === 204 ? null : await r.json() };
}
async function ok(path, method = "GET", body, status = 200, key) {
  const r = await request(path, method, body, key);
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body;
}
const path = () => "/workspaces/" + ws;
async function waitJob(id) {
  for (let i = 0; i < 120; i++) {
    const job = await ok(path() + "/jobs/" + id);
    if (!["queued", "running"].includes(job.state)) return job;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("Job timeout");
}
async function transport(url, init) {
  calls.push({ url, method: init.method ?? "GET", body: init.body });
  assert(!url.includes("fixture-token"));
  if (url.includes(":generateContent"))
    return Response.json({
      candidates: [
        { content: { parts: [{ text: JSON.stringify(aiOutput) }] } },
      ],
    });
  if (url.includes("generativelanguage"))
    return Response.json({
      models: [
        {
          name: "models/fixture-model",
          supportedGenerationMethods: ["generateContent"],
        },
      ],
    });
  const u = new URL(url),
    endpoint = u.pathname.replace("/v26.0/", "");
  if ((init.method ?? "GET") === "POST") {
    if (failNetwork) throw new Error("Unconfirmed remote outcome");
    if (rejectAd && endpoint.endsWith("/ads")) {
      rejectAd = false;
      return Response.json({ error: { code: 100 } }, { status: 400 });
    }
    const form = new URLSearchParams(init.body);
    if (endpoint.endsWith("/adimages"))
      return Response.json({
        images: { fixture: { hash: "abcdefabcdefabcdefabcdefabcdefab" } },
      });
    if (/^\d+$/.test(endpoint)) {
      const row = states.get(endpoint);
      assert(row);
      if (form.has("status")) row.status = form.get("status");
      if (form.has("daily_budget")) row.daily_budget = form.get("daily_budget");
      return Response.json({ success: true });
    }
    const id = String(next++);
    states.set(id, {
      id,
      account_id: "123",
      status: form.get("status") ?? "PAUSED",
      daily_budget: form.get("daily_budget") ?? "3000",
    });
    return Response.json({ id });
  }
  if (endpoint === "me/adaccounts")
    return Response.json({
      data: [
        {
          id: "act_123",
          name: "Conta de teste isolado",
          currency: "BRL",
          timezone_name: "America/Sao_Paulo",
        },
      ],
    });
  if (endpoint === "act_123")
    return Response.json({
      id: "act_123",
      name: "Conta isolada",
      currency: "BRL",
      timezone_name: "America/Sao_Paulo",
      account_status: 1,
    });
  if (endpoint === "me/accounts")
    return Response.json({ data: [{ id: "456", name: "Página isolada" }] });
  if (endpoint.endsWith("/adspixels"))
    return Response.json({ data: [{ id: "789", name: "Pixel isolado" }] });
  if (endpoint.endsWith("/insights")) {
    const range = JSON.parse(u.searchParams.get("time_range")),
      previous = range.since === range.until && range.since !== day;
    return Response.json({
      data: emptyInsights
        ? []
        : [
            {
              date_start: previous ? range.since : day,
              impressions: "1200",
              clicks: previous ? "30" : "60",
              spend: previous ? "6.17" : "12.34",
              actions: [{ action_type: "purchase", value: "3" }],
              action_values: [{ action_type: "purchase", value: "120.50" }],
              reach: "1000",
              frequency: "1.2",
            },
          ],
    });
  }
  if (states.has(endpoint)) return Response.json(states.get(endpoint));
  throw new Error("Unexpected fixture endpoint " + endpoint);
}
test.before(async () => {
  root = await mkdtemp(join(tmpdir(), "gaia-commercial-"));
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
    transport,
  });
  origin = service.origin;
  csrf = (await ok("/auth/bootstrap")).csrfToken;
  const reg = await request(
    "/auth/register",
    "POST",
    {
      name: "Owner Test",
      email: "commercial@example.invalid",
      password,
      workspaceName: "Commercial Test",
    },
    randomUUID(),
    { "X-CSRF-Token": csrf, "X-Gaia-Bootstrap-Token": service.bootstrapToken }
  );
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  ws = reg.body.workspaceId;
  session = (
    await request(
      "/auth/login",
      "POST",
      { email: "commercial@example.invalid", password },
      randomUUID(),
      { "X-CSRF-Token": csrf }
    )
  ).body;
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
// Registration bootstrap is explicitly native; retry above is injected below through headers.
test("safe defaults block publication, and structured plans and media are tenant scoped", async () => {
  const policy = await ok(path() + "/policies");
  assert.equal(policy.killSwitch, true);
  assert.equal(policy.globalKillSwitch, true);
  connection = await ok(
    path() + "/integrations",
    "POST",
    { provider: "meta", label: "Meta isolada", accessToken: "fixture-token" },
    201
  );
  connection = await ok(
    path() + "/integrations/" + connection.id + "/verify",
    "POST",
    { version: connection.version }
  );
  assert.equal(connection.status, "connected");
  for (const kind of ["account", "page"])
    await ok(path() + "/integrations/" + connection.id + "/resources", "POST", {
      kind,
      accountId: "act_123",
      query: "",
      countryCode: "BR",
    });
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==",
    "base64"
  );
  const upload = await request(path() + "/media", "POST", image, randomUUID(), {
    "Content-Type": "image/png",
    "X-File-Name": encodeURIComponent("Imagem isolada.png"),
  });
  assert.equal(upload.status, 201, JSON.stringify(upload.body));
  blueprint.platforms[0].groups[0].ads[0].imageAssetId = upload.body.id;
  plan = await ok(path() + "/plans", "POST", { blueprint }, 201);
  assert.equal(plan.state, "draft");
  const review = await ok(path() + "/plans/" + plan.id + "/review", "POST", {
    version: plan.version,
    targets: [
      {
        provider: "meta",
        integrationId: connection.id,
        accountId: "act_123",
        pageId: "456",
        pixelId: null,
        groups: [{ groupIndex: 0, locationIds: [], customAudienceIds: [] }],
      },
    ],
  });
  assert.equal(review.ready, false);
  assert.equal(review.issues[0].code, "POLICY_BLOCKED");
  assert.equal(
    (await request("/workspaces/" + randomUUID() + "/plans/" + plan.id)).status,
    404
  );
  assert.equal(
    (
      await request(path() + "/plans", "POST", {
        blueprint: { ...blueprint, landingUrl: "https://127.0.0.1/" },
      })
    ).status,
    422
  );
});
async function reviewPublication() {
  return ok(path() + "/plans/" + plan.id + "/review", "POST", {
    version: plan.version,
    targets: [
      {
        provider: "meta",
        integrationId: connection.id,
        accountId: "act_123",
        pageId: "456",
        pixelId: null,
        groups: [{ groupIndex: 0, locationIds: [], customAudienceIds: [] }],
      },
    ],
  });
}
async function approve(review, endpoint = "publish", key = randomUUID()) {
  return ok(
    path() + "/plans/" + plan.id + "/" + endpoint,
    "POST",
    {
      approvalId: review.approvalId,
      confirmation: review.confirmation,
      version: plan.version,
    },
    202,
    key
  );
}
test("approval binds policy version; publication creates only paused entities and cannot replay", async () => {
  let p = await ok(path() + "/policies");
  const { canManageGlobal, globalKillSwitch, ...update } = p;
  assert(canManageGlobal);
  assert(globalKillSwitch);
  await ok(path() + "/policies", "PUT", {
    ...update,
    killSwitch: false,
    accountDailyCaps: [
      {
        provider: "meta",
        accountId: "act_123",
        currency: update.currency,
        dailyCapMinor: update.workspaceDailyCapMinor,
      },
    ],
  });
  p = await ok(path() + "/policies/global-switch", "POST", {
    enabled: false,
    password,
  });
  const old = await reviewPublication();
  assert.equal(old.ready, true, JSON.stringify(old));
  const { canManageGlobal: a, globalKillSwitch: b, ...updated } = p;
  void a;
  void b;
  await ok(path() + "/policies", "PUT", updated);
  const stale = await request(
    path() + "/plans/" + plan.id + "/publish",
    "POST",
    {
      approvalId: old.approvalId,
      confirmation: old.confirmation,
      version: plan.version,
    }
  );
  assert.equal(stale.status, 409, JSON.stringify(stale.body));
  const review = await reviewPublication();
  assert(review.ready);
  const key = randomUUID(),
    queued = await approve(review, "publish", key),
    same = await approve(review, "publish", key);
  assert.equal(same.id, queued.id);
  const replay = await request(
    path() + "/plans/" + plan.id + "/publish",
    "POST",
    {
      approvalId: review.approvalId,
      confirmation: review.confirmation,
      version: plan.version,
    }
  );
  assert.equal(replay.status, 409);
  const done = await waitJob(queued.id);
  assert.equal(done.state, "complete", JSON.stringify(done));
  assert.equal(done.steps.length, 5);
  assert([...states.values()].every(v => v.status === "PAUSED"));
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.state, "paused");
  const remote = await ok(path() + "/plans/" + plan.id + "/remote");
  assert.equal(remote.items[0].state, "paused");
  assert.equal(
    (
      await request(path() + "/plans/" + plan.id, "PUT", {
        blueprint,
        version: plan.version,
      })
    ).status,
    409
  );
});
async function actionReview(
  action,
  dailyBudgetMinor = null,
  from = null,
  to = null
) {
  return ok(path() + "/plans/" + plan.id + "/action-review", "POST", {
    action,
    dailyBudgetMinor,
    from,
    to,
    version: plan.version,
  });
}
test("activation, real fixture metrics, budget guards and kill-switch pause execute through the durable queue", async () => {
  const active = await waitJob(
    (await approve(await actionReview("resume"), "actions")).id
  );
  assert.equal(active.state, "complete", JSON.stringify(active));
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.state, "active");
  const unsynced = await ok(
    path() + "/plans/" + plan.id + "/metrics?from=" + day + "&to=" + day
  );
  assert.equal(unsynced.complete, false);
  assert.equal(unsynced.lastCollectedAt, null);
  const sync = await waitJob(
    (
      await approve(
        await actionReview("sync_metrics", null, day, day),
        "actions"
      )
    ).id
  );
  assert.equal(sync.state, "complete", JSON.stringify(sync));
  const metrics = await ok(
    path() + "/plans/" + plan.id + "/metrics?from=" + day + "&to=" + day
  );
  assert.equal(metrics.complete, true);
  assert.equal(metrics.totalCostMicros, "12340000");
  assert.equal(metrics.totalConversions, "3.000000");
  assert.equal(metrics.ctr, 5);
  assert.equal(
    (
      await request(path() + "/plans/" + plan.id + "/action-review", "POST", {
        action: "change_budget",
        dailyBudgetMinor: "6000",
        version: plan.version,
        from: null,
        to: null,
      })
    ).status,
    409
  );
  const budget = await waitJob(
    (await approve(await actionReview("change_budget", "3300"), "actions")).id
  );
  assert.equal(budget.state, "complete", JSON.stringify(budget));
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.blueprint.platforms[0].dailyBudgetMinor, "3300");
  assert.equal(
    (
      await request(path() + "/plans/" + plan.id + "/action-review", "POST", {
        action: "change_budget",
        dailyBudgetMinor: "3500",
        version: plan.version,
        from: null,
        to: null,
      })
    ).status,
    409
  );
  await ok(path() + "/policies/global-switch", "POST", {
    enabled: true,
    password,
  });
  const paused = await waitJob(
    (await approve(await actionReview("pause"), "actions")).id
  );
  assert.equal(paused.state, "complete", JSON.stringify(paused));
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.state, "paused");
});
test("structured commands create a complex local plan once, reject injected foreign IDs and share workspace AI quota", async () => {
  gemini = await ok(
    path() + "/integrations",
    "POST",
    { provider: "gemini", label: "Gemini isolado", apiKey: "fixture-token" },
    201
  );
  gemini = await ok(path() + "/integrations/" + gemini.id + "/verify", "POST", {
    version: gemini.version,
  });
  gemini = await ok(path() + "/integrations/" + gemini.id + "/model", "POST", {
    version: gemini.version,
    model: "models/fixture-model",
  });
  aiOutput = {
    intent: "create_campaign",
    reply: "Rascunho",
    questions: [],
    blueprint: { ...blueprint, name: "Criada por comando" },
    campaignId: null,
    action: null,
    dailyBudgetMinor: null,
    from: null,
    to: null,
    reason: "Pedido de planejamento",
  };
  const key = randomUUID(),
    body = {
      integrationId: gemini.id,
      message: "Crie uma campanha para revisar.",
      maxRequests: 20,
    };
  const first = await ok(path() + "/command", "POST", body, 201, key),
    cached = await ok(path() + "/command", "POST", body, 201, key);
  assert.equal(first.planId, cached.planId);
  assert.equal(first.applied, false);
  assert.equal((await ok(path() + "/plans/" + first.planId)).state, "draft");
  aiOutput = {
    ...aiOutput,
    intent: "control_campaign",
    blueprint: null,
    campaignId: randomUUID(),
    action: "resume",
  };
  assert.equal((await request(path() + "/command", "POST", body)).status, 422);
});
test("voice transcribes real audio request structure once and reports use stored metric facts", async () => {
  const body = {
    integrationId: gemini.id,
    message: "Mostre o relatório desta campanha.",
    maxRequests: 20,
  };
  aiOutput = {
    intent: "report",
    reply: "Model text ignored for metric facts",
    questions: [],
    blueprint: null,
    campaignId: plan.id,
    action: null,
    dailyBudgetMinor: null,
    from: day,
    to: day,
    reason: "Consulta solicitada",
  };
  const report = await ok(path() + "/command", "POST", body, 201);
  assert.equal(report.report.totalCostMicros, "12340000");
  assert.equal(report.report.totalClicks, "60");
  assert(!("days" in report.report));
  aiOutput = { text: "Crie uma campanha para revisar." };
  const key = randomUUID(),
    audio = Buffer.from("RIFF00000000WAVEfixture-audio");
  const first = await request(
    path() + "/integrations/" + gemini.id + "/transcribe",
    "POST",
    audio,
    key,
    { "Content-Type": "audio/wav" }
  );
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.text, aiOutput.text);
  const count = calls.length;
  const same = await request(
    path() + "/integrations/" + gemini.id + "/transcribe",
    "POST",
    audio,
    key,
    { "Content-Type": "audio/wav" }
  );
  assert.deepEqual(first.body, same.body);
  assert.equal(calls.length, count);
  const encoded = JSON.parse(
    calls.filter(c => c.url.includes(":generateContent")).at(-1).body
  );
  assert.equal(encoded.contents[0].parts[0].inlineData.mimeType, "audio/wav");
  assert.equal(
    encoded.contents[0].parts[0].inlineData.data,
    audio.toString("base64")
  );
  aiOutput = { unexpected: "invalid transcript" };
  assert.equal(
    (
      await request(
        path() + "/integrations/" + gemini.id + "/transcribe",
        "POST",
        audio,
        randomUUID(),
        { "Content-Type": "audio/wav" }
      )
    ).status,
    422
  );
});
test("L1 recommendations honor sample/policy gates, support rejection and approval, and compare actual periods", async () => {
  const previous = new Date(Date.parse(day) - 86400000)
      .toISOString()
      .slice(0, 10),
    from = new Date(Date.parse(day) - 6 * 86400000).toISOString().slice(0, 10);
  let comparison = await ok(
    path() + "/plans/" + plan.id + "/comparison?from=" + day + "&to=" + day
  );
  assert.equal(comparison.complete, false);
  assert.equal(comparison.costPercent, null);
  await waitJob(
    (
      await approve(
        await actionReview("sync_metrics", null, previous, previous),
        "actions"
      )
    ).id
  );
  comparison = await ok(
    path() + "/plans/" + plan.id + "/comparison?from=" + day + "&to=" + day
  );
  assert.equal(comparison.complete, true);
  assert.equal(comparison.costPercent, 100);
  assert.equal(comparison.clicksPercent, 100);
  assert(comparison.observations.length > 0);
  aiOutput = {
    action: "resume",
    dailyBudgetMinor: null,
    reason: "Fixture recommendation grounded in collected data.",
    confidence: 0.95,
  };
  let decision = await ok(
    path() + "/plans/" + plan.id + "/decisions",
    "POST",
    { integrationId: gemini.id, version: plan.version },
    201
  );
  assert.equal(decision.state, "blocked");
  assert.equal(
    (
      await request(path() + "/decisions/" + decision.id, "POST", {
        version: decision.version,
        approve: true,
      })
    ).status,
    409
  );
  await waitJob(
    (
      await approve(
        await actionReview("sync_metrics", null, from, day),
        "actions"
      )
    ).id
  );
  await ok(path() + "/policies/global-switch", "POST", {
    enabled: false,
    password,
  });
  const key = randomUUID(),
    body = { integrationId: gemini.id, version: plan.version };
  decision = await ok(
    path() + "/plans/" + plan.id + "/decisions",
    "POST",
    body,
    201,
    key
  );
  const same = await ok(
    path() + "/plans/" + plan.id + "/decisions",
    "POST",
    body,
    201,
    key
  );
  assert.equal(same.id, decision.id);
  assert.equal(decision.state, "proposed");
  const rejected = await ok(path() + "/decisions/" + decision.id, "POST", {
    version: decision.version,
    approve: false,
  });
  assert.equal(rejected.state, "rejected");
  decision = await ok(
    path() + "/plans/" + plan.id + "/decisions",
    "POST",
    body,
    201
  );
  const accepted = await ok(path() + "/decisions/" + decision.id, "POST", {
    version: decision.version,
    approve: true,
  });
  assert(accepted.jobId);
  assert.equal((await waitJob(accepted.jobId)).state, "complete");
  const listed = (await ok(path() + "/decisions")).items.find(
    d => d.id === decision.id
  );
  assert.equal(listed.state, "executed");
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.state, "active");
  await waitJob((await approve(await actionReview("pause"), "actions")).id);
  plan = await ok(path() + "/plans/" + plan.id);
});
test("explicit L2 owner grant synchronizes, evaluates guarded decisions and records actual execution", async () => {
  await ok(path() + "/policies/global-switch", "POST", {
    enabled: false,
    password,
  });
  let p = await ok(path() + "/policies");
  const { globalKillSwitch, canManageGlobal, ...body } = p;
  void globalKillSwitch;
  void canManageGlobal;
  aiOutput = {
    action: "pause",
    dailyBudgetMinor: null,
    reason: "Fixture: preservar controle após dados suficientes.",
    confidence: 0.95,
  };
  await ok(path() + "/policies", "PUT", {
    ...body,
    autonomy: "L2",
    automaticAiIntegrationId: gemini.id,
    automaticActions: ["pause"],
  });
  let decision;
  for (let i = 0; i < 150; i++) {
    const list = await ok(path() + "/decisions");
    decision = list.items.find(
      d =>
        d.campaignId === plan.id &&
        d.state === "executed" &&
        d.action === "pause"
    );
    if (decision) break;
    await new Promise(r => setTimeout(r, 100));
  }
  assert(decision, "Scheduled L2 decision was not executed");
  const job = await ok(path() + "/jobs/" + decision.jobId);
  assert.equal(job.operation, "pause");
  assert.equal(job.state, "complete");
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.state, "paused");
  p = await ok(path() + "/policies");
  const { globalKillSwitch: g, canManageGlobal: c, ...stop } = p;
  void g;
  void c;
  await ok(path() + "/policies", "PUT", {
    ...stop,
    autonomy: "L1",
    automaticAiIntegrationId: null,
  });
});
test("a successful empty reprocessing removes stale metrics instead of preserving invented results", async () => {
  emptyInsights = true;
  const job = await waitJob(
    (
      await approve(
        await actionReview("sync_metrics", null, day, day),
        "actions"
      )
    ).id
  );
  assert.equal(job.state, "complete");
  const report = await ok(
    path() + "/plans/" + plan.id + "/metrics?from=" + day + "&to=" + day
  );
  assert.equal(report.complete, true);
  assert.equal(report.days.length, 0);
  assert.equal(report.totalCostMicros, "0");
  assert(report.lastCollectedAt);
  emptyInsights = false;
});
test("a fresh human approval resumes a known rejected partial publication without duplicating confirmed entities", async () => {
  plan = await ok(
    path() + "/plans",
    "POST",
    { blueprint: { ...blueprint, name: "Retomada de publicação parcial" } },
    201
  );
  rejectAd = true;
  const first = await waitJob((await approve(await reviewPublication())).id);
  assert.equal(first.state, "failed", JSON.stringify(first));
  assert.equal(first.steps.filter(s => s.state === "complete").length, 4);
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.state, "attention");
  const created = calls.filter(
    c => c.method === "POST" && c.url.endsWith("/campaigns")
  ).length;
  const next = await reviewPublication();
  assert(next.ready, JSON.stringify(next));
  const resumed = await waitJob((await approve(next)).id);
  assert.equal(resumed.state, "complete", JSON.stringify(resumed));
  assert.equal(
    calls.filter(c => c.method === "POST" && c.url.endsWith("/campaigns"))
      .length,
    created
  );
  assert.equal(
    resumed.steps.filter(s => s.label.startsWith("Reutilizando")).length,
    4
  );
  plan = await ok(path() + "/plans/" + plan.id);
  assert.equal(plan.state, "paused");
  const copy = await ok(
    path() + "/plans/" + plan.id + "/duplicate",
    "POST",
    { name: "Cópia editável" },
    201
  );
  assert.equal(copy.state, "draft");
  assert.notEqual(copy.id, plan.id);
  const archived = await ok(path() + "/plans/" + copy.id + "/archive", "POST", {
    version: copy.version,
  });
  assert.equal(archived.state, "archived");
});
test("unconfirmed remote creation is marked uncertain and never automatically duplicated", async () => {
  await ok(path() + "/policies/global-switch", "POST", {
    enabled: false,
    password,
  });
  plan = await ok(
    path() + "/plans",
    "POST",
    { blueprint: { ...blueprint, name: "Publicação sem confirmação" } },
    201
  );
  const review = await reviewPublication();
  assert(review.ready);
  const before = calls.filter(
    c => c.method === "POST" && c.url.endsWith("/campaigns")
  ).length;
  failNetwork = true;
  const queued = await approve(review);
  const done = await waitJob(queued.id);
  assert.equal(done.state, "uncertain", JSON.stringify(done));
  await new Promise(r => setTimeout(r, 1200));
  assert.equal(
    calls.filter(c => c.method === "POST" && c.url.endsWith("/campaigns"))
      .length,
    before + 1
  );
  failNetwork = false;
  assert.equal((await reviewPublication()).ready, false);
  assert.equal((await ok(path() + "/plans/" + plan.id)).state, "failed");
});
