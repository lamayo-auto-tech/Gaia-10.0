export type VoiceEvent =
  | { kind: "error"; eventId?: string }
  | { kind: "transcription_failed"; eventId?: string }
  | {
      kind: "transcript";
      eventId?: string;
      id: string;
      role: "user" | "assistant";
      text: string;
      append: boolean;
    };

const inputDelta = "conversation.item.input_audio_transcription.delta";
const inputDone = "conversation.item.input_audio_transcription.completed";
const outputDeltas = new Set([
  "response.output_audio_transcript.delta",
  "response.audio_transcript.delta",
]);
const outputDone = new Set([
  "response.output_audio_transcript.done",
  "response.audio_transcript.done",
]);

/** Only extract known Realtime events. Never display arbitrary provider errors. */
export function parseVoiceEvent(value: unknown): VoiceEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return null;
  const data = value as Record<string, unknown>;
  const eventId =
    typeof data.event_id === "string" && data.event_id.length <= 512
      ? data.event_id
      : undefined;
  if (data.type === "error") return { kind: "error", eventId };
  if (data.type === "conversation.item.input_audio_transcription.failed")
    return { kind: "transcription_failed", eventId };
  const type = String(data.type);
  const user = type === inputDelta || type === inputDone;
  const assistant = outputDeltas.has(type) || outputDone.has(type);
  if (!user && !assistant) return null;
  const id =
    typeof data.item_id === "string"
      ? data.item_id
      : assistant && typeof data.response_id === "string"
        ? data.response_id
        : null;
  if (!id || !/^[A-Za-z0-9_-]{1,200}$/.test(id)) return null;
  const append = type === inputDelta || outputDeltas.has(type);
  const text = append ? data.delta : data.transcript;
  if (typeof text !== "string" || !text || text.length > 12000) return null;
  const role = user ? "user" : "assistant";
  return {
    kind: "transcript",
    eventId,
    id: role + ":" + id,
    role,
    text,
    append,
  };
}
