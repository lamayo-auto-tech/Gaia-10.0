import test from "node:test";
import assert from "node:assert/strict";
import { parseVoiceEvent } from "../../client/src/features/live-voice-events.js";

test("voice transcription recognizes all three language-neutral event families", () => {
  const user = parseVoiceEvent({
    type: "conversation.item.input_audio_transcription.completed",
    item_id: "item_1",
    transcript: "Olá, como vai?",
    event_id: "evt_1",
  });
  assert.deepEqual(user, {
    kind: "transcript",
    eventId: "evt_1",
    id: "user:item_1",
    role: "user",
    text: "Olá, como vai?",
    append: false,
  });
  const spanish = parseVoiceEvent({
    type: "response.output_audio_transcript.delta",
    item_id: "item_2",
    delta: "¿Cómo estás?",
  });
  assert.deepEqual(spanish, {
    kind: "transcript",
    eventId: undefined,
    id: "assistant:item_2",
    role: "assistant",
    text: "¿Cómo estás?",
    append: true,
  });
  const english = parseVoiceEvent({
    type: "response.output_audio_transcript.done",
    item_id: "item_2",
    transcript: "How can I help?",
  });
  assert.equal(english?.kind, "transcript");
  assert.equal(english?.kind === "transcript" && english.append, false);
});

test("voice events reject untrusted payloads and never show provider error text", () => {
  for (const payload of [
    null,
    {},
    [],
    { type: "response.output_audio_transcript.delta", delta: "orphan" },
    { type: "response.output_audio_transcript.delta", item_id: "../bad", delta: "bad" },
    { type: "response.output_audio_transcript.delta", item_id: "item_1", delta: "x".repeat(12001) },
    { type: "response.function_call_arguments.delta", item_id: "item_1", delta: "tool" },
  ])
    assert.equal(parseVoiceEvent(payload), null);
  assert.deepEqual(
    parseVoiceEvent({
      type: "error",
      event_id: "err_1",
      error: { message: "secret provider payload" },
    }),
    { kind: "error", eventId: "err_1" }
  );
  assert.deepEqual(
    parseVoiceEvent({
      type: "conversation.item.input_audio_transcription.failed",
      event_id: "err_2",
      error: { message: "private diagnostic" },
    }),
    { kind: "transcription_failed", eventId: "err_2" }
  );
});
