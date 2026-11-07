import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { createApp } from "../../server/dist/http/app.js";
import { commercialFixture } from "./commercial-fixture.mjs";
const endpoint = "https://api.openai.com/v1/responses";
test("OpenAI quota, temporary rate limits and unknown limits have distinct safe errors without retries", async () => {
  const cases = [
    [
      429,
      {
        error: {
          code: "insufficient_quota",
          message: "private-provider-fixture-key",
        },
      },
      "PROVIDER_QUOTA_EXCEEDED",
      undefined,
    ],
    [
      429,
      { error: { type: "insufficient_quota" } },
      "PROVIDER_QUOTA_EXCEEDED",
      undefined,
    ],
    [
      400,
      { error: { code: "billing_hard_limit_reached" } },
      "PROVIDER_QUOTA_EXCEEDED",
      undefined,
    ],
    [
      429,
      { error: { code: "rate_limit_exceeded" } },
      "PROVIDER_RATE_LIMITED",
      30,
    ],
    [429, { error: { type: "tokens" } }, "PROVIDER_USAGE_LIMIT", undefined],
    [
      401,
      { error: { code: "insufficient_quota" } },
      "PROVIDER_CREDENTIAL_INVALID",
      undefined,
    ],
    [
      500,
      { error: { code: "insufficient_quota" } },
      "PROVIDER_UNAVAILABLE",
      undefined,
    ],
  ];
  for (const [status, body, code, retry] of cases) {
    let calls = 0;
    const gateway = new ProviderGateway(async () => {
      calls++;
      return Response.json(body, { status, headers: { "Retry-After": "30" } });
    });
    await assert.rejects(gateway.request(endpoint, {}), e => {
      assert.equal(e.code, code);
      assert.equal(e.retryAfterSeconds, retry);
      assert(!e.message.includes("private-provider"));
      return true;
    });
    assert.equal(calls, 1);
  }
  for (const [header, expected] of [
    ["999999", 86400],
    ["bad-fixture-key", undefined],
    ["0", 1],
  ]) {
    await assert.rejects(
      new ProviderGateway(async () =>
        Response.json(
          { error: { code: "rate_limit_exceeded" } },
          { status: 429, headers: { "Retry-After": header } }
        )
      ).request(endpoint, {}),
      e => e.retryAfterSeconds === expected
    );
  }
});
async function aiConnection(f) {
  const p = f.product,
    tenant = run => p.execution.store.run(f.actor, f.workspace, "editor", run);
  let c = await tenant(t =>
    p.connections.save(
      t,
      {
        provider: "openai",
        label: "IA teste de limites",
        apiKey: "fixture-private-key",
      },
      randomUUID()
    )
  );
  c = await p.connections.verify(f.actor, f.workspace, c.id, c.version);
  return tenant(t =>
    p.connections.model(t, c.id, "gpt-4.1-mini", c.version, randomUUID())
  );
}
async function http(f, run) {
  const server = createApp(
    {
      readiness: async () => ({
        status: "ready",
        database: "connected",
        schema_version: "0009",
        queue_schema_version: 46,
      }),
      close: async () => {},
    },
    undefined,
    f.product
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await run("http://127.0.0.1:" + server.address().port);
  } finally {
    await new Promise((resolve, reject) =>
      server.close(e => (e ? reject(e) : resolve()))
    );
  }
}
async function command(f, origin, connection, maxRequests = 20) {
  return fetch(origin + "/api/v1/workspaces/" + f.workspace + "/command", {
    method: "POST",
    headers: {
      Origin: origin,
      Authorization: "Bearer " + f.login.body.accessToken,
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify({
      integrationId: connection.id,
      message: "Prepare uma campanha para revisão.",
      maxRequests,
    }),
  });
}
test("actual HTTP errors distinguish OpenAI billing from rate limits, do not leak provider text and never promise a timed billing reset", async () => {
  let code = "insufficient_quota",
    calls = 0;
  const f = await commercialFixture(async url => {
    if (url.includes("/models"))
      return Response.json({ data: [{ id: "gpt-4.1-mini" }] });
    calls++;
    return Response.json(
      { error: { code, message: "private-body-fixture-key" } },
      { status: 429, headers: { "Retry-After": "37" } }
    );
  });
  try {
    const c = await aiConnection(f);
    await http(f, async origin => {
      const billing = await command(f, origin, c);
      assert.equal(billing.status, 429);
      assert.equal(billing.headers.get("Retry-After"), null);
      const b = await billing.json();
      assert.equal(b.code, "PROVIDER_QUOTA_EXCEEDED");
      assert.match(b.title, /saldo/);
      assert(!JSON.stringify(b).includes("private-body"));
      code = "rate_limit_exceeded";
      const limited = await command(f, origin, c);
      assert.equal(limited.headers.get("Retry-After"), "37");
      assert.equal((await limited.json()).code, "PROVIDER_RATE_LIMITED");
      code = "unknown-future-code";
      const unknown = await command(f, origin, c);
      assert.equal(unknown.headers.get("Retry-After"), null);
      assert.equal((await unknown.json()).code, "PROVIDER_USAGE_LIMIT");
    });
    assert.equal(calls, 3);
    const events = (
      await f.admin.query(
        "SELECT metadata FROM gaia_business.audit_events WHERE workspace_id=$1 AND action='command.failed'",
        [f.workspace]
      )
    ).rows;
    assert.equal(events.length, 3);
    assert(!JSON.stringify(events).includes("private-body"));
  } finally {
    await f.close();
  }
});
test("local daily limits count the configured local day, distinguish user/workspace caps and return the next reset instead of fifteen seconds", async () => {
  let generations = 0;
  const f = await commercialFixture(async url => {
    if (url.includes("/models"))
      return Response.json({ data: [{ id: "gpt-4.1-mini" }] });
    generations++;
    throw new Error("Should not generate while local quota is exhausted");
  });
  try {
    const c = await aiConnection(f);
    await f.product.execution.store.run(f.actor, f.workspace, "editor", t =>
      f.product.execution.policies.get(t)
    );
    const zone = "Pacific/Kiritimati";
    await f.admin.query(
      "UPDATE gaia_business.policies SET ai_daily_limit=3,time_zone=$1 WHERE workspace_id=$2",
      [zone, f.workspace]
    );
    async function add(before = false) {
      await f.admin.query(
        "INSERT INTO gaia_business.ai_calls(workspace_id,id,actor_id,key_hash,body_hash,state,created_at) VALUES($1,$2,$3,$4,$5,'pending',CASE WHEN $6::boolean THEN (date_trunc('day',now() AT TIME ZONE $7) AT TIME ZONE $7)-interval '1 second' ELSE now() END)",
        [
          f.workspace,
          randomUUID(),
          f.actor.userId,
          randomUUID(),
          randomUUID(),
          before,
          zone,
        ]
      );
    }
    await add(true);
    await add();
    await add();
    await http(f, async origin => {
      const personal = await command(f, origin, c, 2);
      assert.equal(personal.status, 429);
      assert.equal((await personal.json()).code, "AI_USER_DAILY_LIMIT");
      const retry = Number(personal.headers.get("Retry-After"));
      assert(retry > 15 && retry <= 90000);
      const expected = (
        await f.admin.query(
          "SELECT ceil(extract(epoch FROM (((date_trunc('day',now() AT TIME ZONE $1)+interval '1 day') AT TIME ZONE $1)-now())))::int AS seconds",
          [zone]
        )
      ).rows[0].seconds;
      assert(Math.abs(retry - expected) <= 2);
      await add();
      const workspace = await command(f, origin, c, 50);
      assert.equal((await workspace.json()).code, "AI_WORKSPACE_DAILY_LIMIT");
      assert(Number(workspace.headers.get("Retry-After")) > 15);
    });
    assert.equal(generations, 0);
  } finally {
    await f.close();
  }
});
