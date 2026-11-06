import { useState } from "react";
import { Field } from "./ui";
type Preferences = {
  theme: "dark" | "light" | "system";
  accent: "blue" | "green" | "violet";
  textSize: "normal" | "large";
};
const defaults: Preferences = {
  theme: "dark",
  accent: "blue",
  textSize: "normal",
};
const key = "gaia.appearance.v1";
export function readAppearance(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    return {
      theme: ["dark", "light", "system"].includes(saved.theme)
        ? saved.theme
        : "dark",
      accent: ["blue", "green", "violet"].includes(saved.accent)
        ? saved.accent
        : "blue",
      textSize: saved.textSize === "large" ? "large" : "normal",
    };
  } catch {
    return defaults;
  }
}
export function applyAppearance(p: Preferences) {
  const root = document.documentElement;
  root.dataset.theme =
    p.theme === "system"
      ? matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : p.theme;
  root.dataset.accent = p.accent;
  root.dataset.textSize = p.textSize;
}
export default function Appearance() {
  const [preferences, setPreferences] = useState(readAppearance),
    [message, setMessage] = useState("");
  const update = (p: Preferences) => {
    setPreferences(p);
    applyAppearance(p);
    try {
      localStorage.setItem(key, JSON.stringify(p));
      if (window.gaiaAppearance) {
        setMessage("Salvando aparência…");
        void window.gaiaAppearance.write(p).then(
          () => setMessage("Preferências salvas neste computador."),
          () =>
            setMessage(
              "A aparência foi aplicada, mas não foi possível salvar para a próxima abertura."
            )
        );
      } else setMessage("Preferências salvas neste navegador.");
    } catch {
      setMessage(
        "A aparência foi aplicada nesta sessão. O sistema não permitiu salvar a preferência."
      );
    }
  };
  return (
    <section className="card">
      <p className="eyebrow">DO SEU JEITO</p>
      <h2>Personalização</h2>
      <p>Escolha como deseja usar o GAIA neste computador.</p>
      <div className="two">
        <Field label="Tema">
          <select
            value={preferences.theme}
            onChange={e =>
              update({
                ...preferences,
                theme: e.target.value as Preferences["theme"],
              })
            }
          >
            <option value="dark">Escuro</option>
            <option value="light">Claro</option>
            <option value="system">Seguir o sistema</option>
          </select>
        </Field>
        <Field label="Cor de destaque">
          <select
            value={preferences.accent}
            onChange={e =>
              update({
                ...preferences,
                accent: e.target.value as Preferences["accent"],
              })
            }
          >
            <option value="blue">Azul</option>
            <option value="green">Verde</option>
            <option value="violet">Violeta</option>
          </select>
        </Field>
        <Field label="Tamanho do texto">
          <select
            value={preferences.textSize}
            onChange={e =>
              update({
                ...preferences,
                textSize: e.target.value as Preferences["textSize"],
              })
            }
          >
            <option value="normal">Padrão</option>
            <option value="large">Maior</option>
          </select>
        </Field>
      </div>
      {message && <p role="status">{message}</p>}
      <button className="quiet" onClick={() => update(defaults)}>
        Restaurar aparência padrão
      </button>
      <p className="muted">GAIA · Criado por David Cruner</p>
    </section>
  );
}

declare global {
  interface Window {
    gaiaAppearance?: {
      read: () => Promise<unknown>;
      write: (value: Preferences) => Promise<boolean>;
    };
  }
}
export async function loadNativeAppearance() {
  try {
    const value = await window.gaiaAppearance?.read();
    if (!value || typeof value !== "object") return;
    localStorage.setItem(key, JSON.stringify(value));
    applyAppearance(readAppearance());
  } catch {
    /* Display preferences do not block startup. */
  }
}
