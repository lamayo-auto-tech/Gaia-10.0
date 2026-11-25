import { ApplicationError } from "../../domain/errors.js";
import type { ProviderSecret, Verification } from "./gateway.js";
export type AiProvider = "gemini" | "openai" | "anthropic";
export const isAiProvider = (provider: string): provider is AiProvider =>
  ["gemini", "openai", "anthropic"].includes(provider);
export const validAiModel = (
  provider: string,
  model: unknown
): model is string =>
  typeof model === "string" &&
  (provider === "gemini"
    ? /^models\/[A-Za-z0-9_.-]{1,130}$/.test(model)
    : ["openai", "anthropic"].includes(provider) &&
      /^[A-Za-z0-9_.:-]{1,150}$/.test(model));
type Request = (
  url: string,
  init: RequestInit
) => Promise<Record<string, unknown>>;
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const usageNumber = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
function headers(s: ProviderSecret): Record<string, string> {
  if (!s.apiKey || !["openai", "anthropic"].includes(s.provider))
    throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
  return s.provider === "openai"
    ? {
        Authorization: "Bearer " + s.apiKey,
        "Content-Type": "application/json",
      }
    : {
        "x-api-key": s.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      };
}
export async function verifyExternalAi(
  request: Request,
  s: ProviderSecret
): Promise<Verification> {
  const r = await request(
    s.provider === "openai"
      ? "https://api.openai.com/v1/models"
      : "https://api.anthropic.com/v1/models?limit=100",
    { headers: headers(s) }
  );
  if (!Array.isArray(r.data))
    throw new ApplicationError("PROVIDER_UNAVAILABLE");
  const models = r.data
    .map(object)
    .map(m => m.id)
    .filter((m): m is string => validAiModel(s.provider, m))
    .filter(m =>
      s.provider === "anthropic"
        ? m.startsWith("claude-")
        : /^(gpt-|chatgpt-|o[1-9])/.test(m) &&
          !/(audio|realtime|transcri|tts|image|instruct|search|o1-mini|o1-preview)/.test(
            m
          )
    );
  return {
    accounts: [],
    models: [...new Set(models)].slice(0, 100),
    hasMore: Boolean(r.has_more) || r.data.length > 100,
  };
}
export async function externalAi(
  request: Request,
  s: ProviderSecret,
  instruction: string,
  context: unknown,
  maxTokens: number,
  schema?: unknown
) {
  if (!validAiModel(s.provider, s.model))
    throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
  if (s.provider === "openai") {
    const r = await request("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: headers(s),
      body: JSON.stringify({
        model: s.model,
        instructions: instruction,
        input: [
          {
            role: "user",
            content: [{ type: "input_text", text: JSON.stringify(context) }],
          },
        ],
        max_output_tokens: maxTokens,
        ...(schema
          ? {
              text: {
                format: {
                  type: "json_schema",
                  name: "gaia_response",
                  schema,
                  strict: true,
                },
              },
            }
          : {}),
      }),
    });
    if (r.status !== "completed")
      throw new ApplicationError("AI_OUTPUT_INVALID");
    const text = array(r.output)
      .map(object)
      .filter(p => p.type === "message")
      .flatMap(p => array(p.content))
      .map(object)
      .filter(p => p.type === "output_text")
      .map(p => (typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim();
    if (!text || Buffer.byteLength(text) > 60000)
      throw new ApplicationError("AI_OUTPUT_INVALID");
    let content: unknown = text;
    if (schema) {
      try {
        content = JSON.parse(text);
      } catch {
        throw new ApplicationError("AI_OUTPUT_INVALID");
      }
    }
    const usage = object(r.usage);
    return {
      content,
      usage: {
        inputTokens: usageNumber(usage.input_tokens),
        outputTokens: usageNumber(usage.output_tokens),
      },
    };
  }
  if (s.provider !== "anthropic")
    throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
  const r = await request("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: headers(s),
    body: JSON.stringify({
      model: s.model,
      system: instruction,
      messages: [{ role: "user", content: JSON.stringify(context) }],
      max_tokens: maxTokens,
      ...(schema
        ? {
            tools: [
              {
                name: "gaia_response",
                description:
                  "Retorne os dados para validação local do GAIA, sem executar ações externas.",
                input_schema: schema,
              },
            ],
            tool_choice: { type: "tool", name: "gaia_response" },
          }
        : {}),
    }),
  });
  const parts = array(r.content).map(object);
  let content: unknown;
  if (schema) {
    const tools = parts.filter(p => p.type === "tool_use");
    if (
      r.stop_reason !== "tool_use" ||
      tools.length !== 1 ||
      tools[0]!.name !== "gaia_response"
    )
      throw new ApplicationError("AI_OUTPUT_INVALID");
    content = tools[0]!.input;
  } else {
    if (r.stop_reason !== "end_turn")
      throw new ApplicationError("AI_OUTPUT_INVALID");
    content = parts
      .filter(p => p.type === "text")
      .map(p => (typeof p.text === "string" ? p.text : ""))
      .join("\n")
      .trim();
    if (!content) throw new ApplicationError("AI_OUTPUT_INVALID");
  }
  const serialized = JSON.stringify(content);
  if (serialized === undefined || Buffer.byteLength(serialized) > 60000)
    throw new ApplicationError("AI_OUTPUT_INVALID");
  const usage = object(r.usage);
  return {
    content,
    usage: {
      inputTokens: usageNumber(usage.input_tokens),
      outputTokens: usageNumber(usage.output_tokens),
    },
  };
}
