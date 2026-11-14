import english from "./locales/en.json" with { type: "json" };
import spanish from "./locales/es.json" with { type: "json" };
export const LANGUAGES = Object.freeze(["pt-BR", "en", "es"]);
export function normalizeLanguage(value) {
  if (!LANGUAGES.includes(value)) throw new Error("LANGUAGE_INVALID");
  return value;
}
export function translate(source, language, parameters = {}) {
  normalizeLanguage(language);
  const space = source.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const key = (space?.[2] ?? source).replace(/\s+/g, " ");
  const catalog =
    language === "en" ? english : language === "es" ? spanish : null;
  const text = catalog && Object.hasOwn(catalog, key) ? catalog[key] : key;
  return (
    (space?.[1] ?? "") +
    text.replace(/\{(\w+)\}/g, (token, name) =>
      Object.hasOwn(parameters, name) ? String(parameters[name]) : token
    ) +
    (space?.[3] ?? "")
  );
}
