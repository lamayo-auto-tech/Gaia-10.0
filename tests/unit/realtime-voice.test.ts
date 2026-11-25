import test from "node:test";
import assert from "node:assert/strict";
import {
  connectRealtime,
  endRealtime,
  realtimeConfiguration,
  validAudioSdp,
} from "../../server/src/adapters/providers/realtime.js";

const languages = [
  ["pt-BR", "Brazilian Portuguese", "pt"],
  ["en", "English", "en"],
  ["es", "Spanish", "es"],
] as const;
const sdp = [
  "v=0",
  "o=- 0 0 IN IP4 127.0.0.1",
  "s=-",
  "t=0 0",
  "m=audio 9 UDP/TLS/RTP/SAVPF 111",
  "c=IN IP4 0.0.0.0",
  "a=fingerprint:sha-256 AA:BB:CC:DD:EE:FF",
  "",
].join("\r\n");

test("Realtime builds language-specific audio-only, action-free sessions", () => {
  for (const [language, title, transcription] of languages) {
    const conf = realtimeConfiguration({
      model: "gpt-realtime-2.1-mini",
      language,
      voice: "marin",
      instructions: "Give concise answers.",
    });
    assert(conf.instructions.includes(title));
    assert.deepEqual(conf.output_modalities, ["audio"]);
    assert.deepEqual(conf.tools, []);
    assert.equal(conf.tool_choice, "none");
    assert.equal(conf.audio.input.transcription.language, transcription);
    assert.equal(conf.audio.output.voice, "marin");
    assert.equal(conf.audio.input.turn_detection.interrupt_response, true);
  }
});

test("Realtime validates supported models, voice, language, and audio-only SDP", () => {
  assert.equal(validAudioSdp(sdp), true);
  assert.equal(validAudioSdp(sdp + "m=video 9 UDP/TLS/RTP/SAVPF 98\r\n"), false);
  assert.equal(validAudioSdp("not an sdp"), false);
  const base = {
    model: "gpt-realtime-2.1-mini",
    language: "pt-BR",
    voice: "marin",
  } as const;
  assert.throws(() => realtimeConfiguration({ ...base, language: "de" as "en" }), {
    code: "INVALID_INPUT",
  });
  assert.throws(() => realtimeConfiguration({ ...base, voice: "unknown" as "marin" }), {
    code: "INVALID_INPUT",
  });
  assert.throws(() => realtimeConfiguration({ ...base, instructions: "a".repeat(1001) }), {
    code: "INVALID_INPUT",
  });
});

test("Realtime creates and ends calls through authenticated server-side transport", async () => {
  let calls = 0;
  const transport = async (url: string, init: RequestInit): Promise<Response> => {
    calls++;
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer fixture_key");
    assert.equal(init.redirect, "error");
    if (calls === 1) {
      assert.equal(url, "https://api.openai.com/v1/realtime/calls");
      assert.equal(init.method, "POST");
      assert(init.body instanceof FormData);
      assert.equal(init.body.get("sdp"), sdp);
      const conf = JSON.parse(String(init.body.get("session"))) as {
        instructions: string;
        audio: { input: { transcription: { language: string } } };
      };
      assert(conf.instructions.includes("Spanish"));
      assert.equal(conf.audio.input.transcription.language, "es");
      return new Response(sdp, {
        status: 201,
        headers: { Location: "/v1/realtime/calls/call_fixture" },
      });
    }
    assert.equal(url, "https://api.openai.com/v1/realtime/calls/call_fixture/hangup");
    return new Response(null, { status: 204 });
  };
  const secret = { provider: "openai" as const, apiKey: "fixture_key" };
  const result = await connectRealtime(transport, secret, sdp, {
    model: "gpt-realtime-2.1",
    voice: "cedar",
    language: "es",
  });
  assert.equal(result.callId, "call_fixture");
  assert.equal(result.answerSdp, sdp);
  await endRealtime(transport, secret, result.callId);
  assert.equal(calls, 2);
});


test("Realtime cancels oversized or interrupted response streams and rejects malformed UTF-8", async () => {
  const secret = { provider: "openai" as const, apiKey: "fixture_key" };
  const options = {
    model: "gpt-realtime-2.1-mini", voice: "marin", language: "pt-BR",
  } as const;
  let cancelled = false;
  const oversized = new Response(new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new Uint8Array(65537)); },
    cancel() { cancelled = true; },
  }), { status: 201, headers: { Location: "/v1/realtime/calls/call_fixture" } });
  const interrupted = new Response(new ReadableStream<Uint8Array>({
    pull(controller) { controller.error(new Error("private transport detail")); },
  }));
  const malformed = new Response(new Uint8Array([0xc3, 0x28]));
  for (const response of [oversized, interrupted, malformed]) {
    await assert.rejects(
      connectRealtime(async () => response, secret, sdp, options),
      (error: unknown) => error instanceof Error &&
        "code" in error && error.code === "PROVIDER_UNAVAILABLE" &&
        !error.message.includes("private")
    );
    assert.equal(response.body?.locked, false);
  }
  assert.equal(cancelled, true);
  const good = new Response(sdp, {
    status: 201, headers: { Location: "/v1/realtime/calls/call_fixture" },
  });
  assert.equal((await connectRealtime(async () => good, secret, sdp, options)).answerSdp, sdp);
  assert.equal(good.body?.locked, false);
});
