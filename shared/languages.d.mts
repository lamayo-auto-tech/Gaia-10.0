export type Language = "pt-BR" | "en" | "es";
export const LANGUAGES: readonly Language[];
export function normalizeLanguage(value: unknown): Language;
export function translate(
  source: string,
  language: Language,
  parameters?: Record<string, string | number>
): string;
