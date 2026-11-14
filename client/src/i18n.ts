import { useSyncExternalStore } from "react";
import {
  normalizeLanguage,
  translate,
  type Language,
} from "../../shared/languages.mjs";
const storageKey = "gaia.language.v1";
function savedLanguage(): Language {
  try {
    return normalizeLanguage(localStorage.getItem(storageKey) ?? "pt-BR");
  } catch {
    return "pt-BR";
  }
}
let language = savedLanguage(),
  generation = 0;
const listeners = new Set<() => void>();
function apply(value: Language) {
  language = value;
  document.documentElement.lang = value;
  for (const listener of listeners) listener();
}
export const getLanguage = () => language;
export const getLocale = () =>
  ({ "pt-BR": "pt-BR", en: "en-US", es: "es-ES" })[language];
export const decimalSeparator = () =>
  new Intl.NumberFormat(getLocale())
    .formatToParts(1.1)
    .find(p => p.type === "decimal")!.value;
export const t = (
  source: string | null | undefined,
  parameters?: Record<string, string | number>
) => (source == null ? "" : translate(source, language, parameters));
export function useLanguage() {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, getLanguage);
}
export async function setLanguage(value: unknown) {
  const next = normalizeLanguage(value);
  generation++;
  apply(next);
  let saved = true;
  try {
    localStorage.setItem(storageKey, next);
  } catch {
    saved = false;
  }
  if (window.gaiaLanguage) {
    try {
      saved = await window.gaiaLanguage.write(next);
    } catch {
      saved = false;
    }
  }
  return saved;
}
export function initializeLanguage() {
  apply(language);
  const original = generation;
  void window.gaiaLanguage
    ?.read()
    .then(value => {
      if (value === null || original !== generation) return;
      const next = normalizeLanguage(value);
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        /* Native preference still applies. */
      }
      apply(next);
    })
    .catch(() => {
      /* Language preferences never block startup. */
    });
  const storage = (event: StorageEvent) => {
    if (event.key !== storageKey) return;
    try {
      generation++;
      apply(normalizeLanguage(event.newValue ?? "pt-BR"));
    } catch {
      /* Reject unrecognized values from other tabs. */
    }
  };
  window.addEventListener("storage", storage);
  return () => window.removeEventListener("storage", storage);
}
declare global {
  interface Window {
    gaiaLanguage?: {
      read: () => Promise<unknown>;
      write: (value: Language) => Promise<boolean>;
    };
  }
}
