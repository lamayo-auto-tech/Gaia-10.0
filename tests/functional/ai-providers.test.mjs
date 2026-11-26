import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import {
  validAiModel,
  isAiProvider,
} from "../../server/dist/adapters/providers/ai.js";
import { commercialFixture } from "./commercial-fixture.mjs";
const intent = {
  intent: "clarify",
  reply: "Qual período deseja?",
  questions: ["Informe o período."],
  blueprint: null,
  campaignId: null,
  action: null,
  dailyBudgetMinor: null,
  from: null,
  to: null,
  reason: "",
};
function result(provider, content, schema = true) {
  return provider === "openai"
    ? {
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: schema ? JSON.stringify(content) : content,
              },
            ],
          },
        ],
        usage: { input_tokens: 11, output_tokens: 7 },
      }
    : {
        stop_reason: schema ? "tool_use" : "end_turn",
        content: [
          schema
            ? { type: "tool_use", name: "gaia_response", input: content }
            : { type: "text", text: content },
        ],
        usage: { input_tokens: 12, output_tokens: 8 },
      };
}
for (const provider of ["openai", "anthropic"]) {
  test(
    provider +
      " uses official model discovery, secure headers and validated structured/chat responses",
    async () => {
      const calls = [],
        model = provider === "openai" ? "gpt-4.1-mini" : "claude-sonnet-4-5";
      let response;
      const gateway = new ProviderGateway(async (url, init) => {
        calls.push({ url, init });
        assert(!url.includes("fixture-key"));
        const headers = new Headers(init.headers);
        assert.equal(
          headers.get(provider === "openai" ? "authorization" : "x-api-key"),
          provider === "openai" ? "Bearer fixture-key" : "fixture-key"
        );
        if (provider === "anthropic")
          assert.equal(headers.get("anthropic-version"), "2023-06-01");
        if (url.includes("/models"))
          return Response.json({
            data: [
              { id: model },
              { id: "https://untrusted.invalid" },
              { id: "tts-1" },
              { id: "gpt-audio" },
              { id: model },
            ],
            has_more: true,
          });
        return Response.json(response);
      });
      const secret = { provider, apiKey: "fixture-key", model };
      assert.deepEqual((await gateway.verify(secret)).models, [model]);
      assert((await gateway.verify(secret)).hasMore);
      const schema = {
        type: "object",
        additionalProperties: false,
        properties: { value: { type: "string" } },
        required: ["value"],
      };
      response = result(provider, { value: "accepted" });
      assert.deepEqual(
        await gateway.structured(secret, schema, "instruction", {
          privateBusiness: "authorized",
        }),
        { value: "accepted" }
      );
      const body = JSON.parse(calls.at(-1).init.body);
      assert(!JSON.stringify(body).includes("fixture-key"));
      if (provider === "openai") {
        assert.equal(body.text.format.strict, true);
        assert.deepEqual(body.text.format.schema, schema);
      } else {
        assert.deepEqual(body.tools[0].input_schema, schema);
        assert.deepEqual(body.tool_choice, {
          type: "tool",
          name: "gaia_response",
        });
      }
      response = result(provider, "Resposta real da fixture", false);
      const chat = await gateway.chat(secret, "Pergunta", []);
      assert.equal(chat.answer, "Resposta real da fixture");
      assert.equal(chat.actionsExecuted, false);
      assert.equal(chat.usage.outputTokens, provider === "openai" ? 7 : 8);
      for (const invalid of provider === "openai"
        ? [
            {},
            { ...response, status: "incomplete" },
            { status: "completed", output: [] },
          ]
        : [
            {},
            { ...response, stop_reason: "max_tokens" },
            {
              stop_reason: "tool_use",
              content: [{ type: "tool_use", name: "untrusted", input: {} }],
            },
            {
              stop_reason: "tool_use",
              content: [{ type: "tool_use", name: "gaia_response" }],
            },
          ]) {
        response = invalid;
        await assert.rejects(
          gateway.structured(secret, schema, "instruction", {}),
          { code: "AI_OUTPUT_INVALID" }
        );
      }
      response = result(provider, "malformed");
      if (provider === "openai") response.output[0].content[0].text = "{";
      if (provider === "openai")
        await assert.rejects(
          gateway.structured(secret, schema, "instruction", {}),
          { code: "AI_OUTPUT_INVALID" }
        );
      await assert.rejects(
        gateway.structured(
          { ...secret, model: "../../private" },
          schema,
          "instruction",
          {}
        ),
        { code: "INTEGRATION_NOT_CONFIGURED" }
      );
      for (const status of [401, 403, 429, 500])
        await assert.rejects(
          new ProviderGateway(async () =>
            Response.json(
              { error: { message: "private-fixture-key" } },
              { status }
            )
          ).verify(secret),
          e => !e.message.includes("private-fixture-key")
        );
    }
  );
  test(
    provider +
      " is stored encrypted, creates a tenant draft once and shares authorization with existing AI flows",
    async () => {
      const model =
        provider === "openai" ? "gpt-4.1-mini" : "claude-sonnet-4-5";
      let current = intent;
      let generated = 0;
      const f = await commercialFixture(async (url, init) => {
        if (url.includes("/models"))
          return Response.json({ data: [{ id: model }] });
        generated++;
        const body = JSON.parse(init.body);
        assert(!JSON.stringify(body).includes("fixture-private-key"));
        return Response.json(result(provider, current));
      });
      try {
        const { product: p, actor, workspace } = f;
        const tenant = run =>
          p.execution.store.run(actor, workspace, "editor", run);
        let connection = await tenant(t =>
          p.connections.save(
            t,
            { provider, label: "IA isolada", apiKey: "fixture-private-key" },
            randomUUID()
          )
        );
        assert(!JSON.stringify(connection).includes("fixture-private-key"));
        connection = await p.connections.verify(
          actor,
          workspace,
          connection.id,
          connection.version
        );
        connection = await tenant(t =>
          p.connections.model(
            t,
            connection.id,
            model,
            connection.version,
            randomUUID()
          )
        );
        const day = new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Sao_Paulo",
        }).format(new Date());
        const blueprint = {
          name: "Plano por " + provider,
          goal: "traffic",
          currency: "BRL",
          startsOn: day,
          endsOn: day,
          landingUrl: "https://www.amazon.com.br/oferta",
          summary: "Teste isolado",
          specialCategory: "NONE",
          platforms: [
            {
              provider: "meta",
              dailyBudgetMinor: "1000",
              groups: [
                {
                  name: "Público",
                  audience: "Pessoas adultas",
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
                      name: "Anúncio",
                      headlines: ["Conheça a oferta"],
                      descriptions: ["Visite o site para saber mais."],
                      primaryText: "Veja as opções disponíveis.",
                      callToAction: "LEARN_MORE",
                      imageAssetId: null,
                    },
                  ],
                },
              ],
            },
          ],
        };
        current = {
          ...intent,
          intent: "create_campaign",
          questions: [],
          blueprint,
        };
        const key = randomUUID(),
          body = {
            integrationId: connection.id,
            message: "Prepare um rascunho para revisão.",
            maxRequests: 20,
          };
        const first = await p.commands.run(actor, workspace, body, key),
          cached = await p.commands.run(actor, workspace, body, key);
        assert.equal(first.planId, cached.planId);
        assert.equal(first.applied, false);
        assert.equal(generated, 1);
        const plan = await tenant(t => p.execution.plans.row(t, first.planId));
        assert.equal(plan.origin, provider);
        assert.equal(plan.state, "draft");
        const stored = (
          await f.admin.query(
            "SELECT envelope FROM gaia_business.credentials WHERE integration_id=$1",
            [connection.id]
          )
        ).rows[0];
        assert(!JSON.stringify(stored).includes("fixture-private-key"));
        await assert.rejects(
          p.commands.run(
            { ...actor, userId: randomUUID() },
            workspace,
            body,
            randomUUID()
          ),
          e => ["PERMISSION_MISSING", "NOT_FOUND"].includes(e.code)
        );
      } finally {
        await f.close();
      }
    }
  );
}
test("AI model validation and Gemini thought parts cannot leak into the structured JSON", async () => {
  assert(isAiProvider("gemini"));
  assert(!isAiProvider("meta"));
  assert(validAiModel("openai", "gpt-4.1"));
  assert(!validAiModel("openai", "https://private.invalid"));
  assert(!validAiModel("meta", "gpt-4.1"));
  const g = new ProviderGateway(async () =>
    Response.json({
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: "internal thinking" },
              { text: JSON.stringify(intent) },
            ],
          },
        },
      ],
    })
  );
  assert.deepEqual(
    await g.structured(
      { provider: "gemini", model: "models/fixture", apiKey: "fixture" },
      {},
      "instruction",
      {}
    ),
    intent
  );
});
test("OpenAI voice uses multipart audio with a fixed transcription model, safe errors and no hidden tool execution", async () => {
  const bytes = Buffer.from("RIFFfixture-audio-bytes");
  const g = new ProviderGateway(async (url, init) => {
    assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
    assert.equal(
      new Headers(init.headers).get("Authorization"),
      "Bearer fixture-key"
    );
    assert.equal(init.body.get("model"), "whisper-1");
    assert.equal(init.body.get("file").type, "audio/wav");
    assert.deepEqual(
      Buffer.from(await init.body.get("file").arrayBuffer()),
      bytes
    );
    return Response.json({ text: "  Prepare um rascunho  " });
  });
  assert.deepEqual(
    await g.transcribeOpenAi(
      { provider: "openai", apiKey: "fixture-key" },
      bytes,
      "audio/wav"
    ),
    { text: "Prepare um rascunho" }
  );
  await assert.rejects(
    g.transcribeOpenAi(
      { provider: "anthropic", apiKey: "fixture-key" },
      bytes,
      "audio/wav"
    ),
    { code: "INTEGRATION_NOT_CONFIGURED" }
  );
  await assert.rejects(
    g.transcribeOpenAi(
      { provider: "openai", apiKey: "fixture-key" },
      bytes,
      "text/html"
    ),
    { code: "INVALID_INPUT" }
  );
  await assert.rejects(
    new ProviderGateway(async () =>
      Response.json({ text: 12 })
    ).transcribeOpenAi(
      { provider: "openai", apiKey: "fixture" },
      bytes,
      "audio/wav"
    ),
    { code: "AI_OUTPUT_INVALID" }
  );
});
test("OpenAI audio reuses the protected connection, enforces idempotency and never repeats a paid transcription", async () => {
  let audioCalls = 0;
  const f = await commercialFixture(async (url, init) => {
    if (url.includes("/models"))
      return Response.json({ data: [{ id: "gpt-4.1-mini" }] });
    assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
    audioCalls++;
    assert.equal(init.body.get("model"), "whisper-1");
    return Response.json({ text: "Prepare uma campanha para revisão." });
  });
  try {
    const { product: p, actor, workspace } = f;
    const tenant = run =>
      p.execution.store.run(actor, workspace, "editor", run);
    let c = await tenant(t =>
      p.connections.save(
        t,
        { provider: "openai", label: "Voz", apiKey: "fixture-private-key" },
        randomUUID()
      )
    );
    c = await p.connections.verify(actor, workspace, c.id, c.version);
    c = await tenant(t =>
      p.connections.model(t, c.id, "gpt-4.1-mini", c.version, randomUUID())
    );
    const bytes = Buffer.from("RIFFfixture-audio-content-2026"),
      key = randomUUID();
    const first = await p.voice.transcribe(
      actor,
      workspace,
      c.id,
      bytes,
      "audio/wav",
      key
    );
    const cached = await p.voice.transcribe(
      actor,
      workspace,
      c.id,
      bytes,
      "audio/wav",
      key
    );
    assert.deepEqual(cached, first);
    assert.equal(audioCalls, 1);
    await assert.rejects(
      p.voice.transcribe(
        actor,
        workspace,
        c.id,
        Buffer.from("RIFFdifferent-fixture-content"),
        "audio/wav",
        key
      ),
      { code: "IDEMPOTENCY_CONFLICT" }
    );
    assert.equal(audioCalls, 1);
  } finally {
    await f.close();
  }
});

test("Gemini truncation or a safety stop never becomes a complete proposal", async () => {
  for (const finishReason of ["MAX_TOKENS", "SAFETY"]) {
    const g = new ProviderGateway(async () =>
      Response.json({
        candidates: [
          {
            finishReason,
            content: { parts: [{ text: JSON.stringify(intent) }] },
          },
        ],
      })
    );
    await assert.rejects(
      g.structured(
        { provider: "gemini", model: "models/fixture", apiKey: "fixture" },
        {},
        "instruction",
        {}
      ),
      { code: "AI_OUTPUT_INVALID" }
    );
  }
});
