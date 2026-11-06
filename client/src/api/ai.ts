export const aiProviderNames = {
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
} as const;
export type AiProvider = keyof typeof aiProviderNames;
export const isAiProvider = (provider: string): provider is AiProvider =>
  Object.hasOwn(aiProviderNames, provider);
