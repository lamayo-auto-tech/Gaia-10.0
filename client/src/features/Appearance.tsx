import { useState } from "react";
import { Field } from "./ui";
import {
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  appearanceTokens,
  type AppearancePreferences,
} from "../../../shared/appearance.mjs";
type Preferences = AppearancePreferences;
const defaults: Preferences = { ...DEFAULT_APPEARANCE };
const key = "gaia.appearance.v1";
export function readAppearance(): Preferences {
  try {
    const stored = localStorage.getItem(key);
    return stored ? normalizeAppearance(JSON.parse(stored)) : { ...defaults };
  } catch {
    return { ...defaults };
  }
}
export function applyAppearance(input: Preferences) {
  const p = normalizeAppearance(input),
    root = document.documentElement;
  const theme =
    p.theme === "system"
      ? matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : p.theme;
  root.dataset.theme = theme;
  root.dataset.accent = p.accent;
  root.dataset.textSize = p.fontSize >= 16 ? "large" : "normal";
  root.dataset.density = p.density;
  root.dataset.sidebar = p.sidebar;
  root.dataset.glow = p.glow;
  for (const [name, value] of Object.entries(appearanceTokens(p, theme)))
    root.style.setProperty(name, value);
  root.style.colorScheme = theme;
}
const presets: { name: string; hint: string; value: Partial<Preferences> }[] = [
  {
    name: "Obsidiana",
    hint: "Grafite e violeta discreto",
    value: {
      theme: "dark",
      surface: "obsidian",
      accent: "violet",
      customSurfaces: false,
    },
  },
  {
    name: "Rubi",
    hint: "Grafite e detalhes em rubi",
    value: {
      theme: "dark",
      surface: "obsidian",
      accent: "ruby",
      customSurfaces: false,
    },
  },
  {
    name: "Maré",
    hint: "Azul profundo e verde suave",
    value: {
      theme: "dark",
      surface: "navy",
      accent: "green",
      customSurfaces: false,
    },
  },
  {
    name: "Papel",
    hint: "Claro, neutro e preciso",
    value: {
      theme: "light",
      surface: "obsidian",
      accent: "blue",
      customSurfaces: false,
    },
  },
];
export default function Appearance() {
  const [preferences, setPreferences] = useState(readAppearance),
    [message, setMessage] = useState("");
  const update = (input: Preferences) => {
    const p = normalizeAppearance(input);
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
        "A aparência foi aplicada nesta sessão. Não foi possível salvar a preferência."
      );
    }
  };
  const set = <K extends keyof Preferences>(name: K, value: Preferences[K]) =>
    update({ ...preferences, [name]: value });
  return (
    <section className="appearance-page card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">SEU AMBIENTE</p>
          <h2>Personalização</h2>
          <p className="muted">
            Ajuste o visual sem alterar campanhas, dados ou limites de uso.
          </p>
        </div>
        <button className="secondary" onClick={() => update({ ...defaults })}>
          Restaurar aparência padrão
        </button>
      </div>
      <div className="appearance-presets" aria-label="Estilos de aparência">
        {presets.map(p => (
          <button
            className="appearance-preset"
            key={p.name}
            onClick={() => update({ ...preferences, ...p.value })}
          >
            <span
              className={"preset-swatch preset-" + p.name.toLowerCase()}
              aria-hidden="true"
            />
            <strong>{p.name}</strong>
            <small>{p.hint}</small>
          </button>
        ))}
      </div>
      <div className="appearance-columns">
        <div>
          <h3>Paleta</h3>
          <div className="two">
            <Field label="Tema">
              <select
                value={preferences.theme}
                onChange={e =>
                  set("theme", e.target.value as Preferences["theme"])
                }
              >
                <option value="dark">Escuro</option>
                <option value="light">Claro</option>
                <option value="system">Seguir o sistema</option>
              </select>
            </Field>
            <Field label="Tom das superfícies">
              <select
                value={preferences.surface}
                onChange={e =>
                  set("surface", e.target.value as Preferences["surface"])
                }
              >
                <option value="obsidian">Grafite</option>
                <option value="navy">Azul profundo</option>
                <option value="plum">Ametista</option>
              </select>
            </Field>
            <Field label="Cor de destaque">
              <select
                value={preferences.accent}
                onChange={e =>
                  set("accent", e.target.value as Preferences["accent"])
                }
              >
                <option value="violet">Violeta</option>
                <option value="blue">Azul</option>
                <option value="green">Verde</option>
                <option value="ruby">Rubi</option>
                <option value="custom">Personalizada</option>
              </select>
            </Field>
            {preferences.accent === "custom" && (
              <Field
                label="Destaque personalizado"
                hint="O contraste do texto será ajustado automaticamente."
              >
                <input
                  type="color"
                  value={preferences.customAccent}
                  onChange={e => set("customAccent", e.target.value)}
                />
              </Field>
            )}
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={preferences.customSurfaces}
              onChange={e => set("customSurfaces", e.target.checked)}
            />
            Personalizar cores do fundo e dos painéis
          </label>
          {preferences.customSurfaces && (
            <div className="two">
              <Field label="Cor do fundo">
                <input
                  type="color"
                  value={preferences.background}
                  onChange={e => set("background", e.target.value)}
                />
              </Field>
              <Field label="Cor dos painéis">
                <input
                  type="color"
                  value={preferences.panel}
                  onChange={e => set("panel", e.target.value)}
                />
              </Field>
            </div>
          )}
          <Field label="Iluminação dos destaques">
            <select
              value={preferences.glow}
              onChange={e => set("glow", e.target.value as Preferences["glow"])}
            >
              <option value="subtle">Sutil</option>
              <option value="off">Sem iluminação</option>
            </select>
          </Field>
        </div>
        <div>
          <h3>Tipografia e disposição</h3>
          <div className="two">
            <Field label="Fonte da interface">
              <select
                value={preferences.fontFamily}
                onChange={e =>
                  set("fontFamily", e.target.value as Preferences["fontFamily"])
                }
              >
                <option value="system">Sistema · Segoe UI / Inter</option>
                <option value="humanist">Humanista · Verdana</option>
                <option value="mono">Técnica · Consolas</option>
              </select>
            </Field>
            <Field label="Tamanho do texto">
              <select
                value={preferences.fontSize}
                onChange={e =>
                  set(
                    "fontSize",
                    Number(e.target.value) as Preferences["fontSize"]
                  )
                }
              >
                {[12, 13, 14, 15, 16, 18].map(n => (
                  <option key={n} value={n}>
                    {n} px{n === 13 ? " · compacto" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Espaçamento">
              <select
                value={preferences.density}
                onChange={e =>
                  set("density", e.target.value as Preferences["density"])
                }
              >
                <option value="compact">Compacto</option>
                <option value="comfortable">Confortável</option>
              </select>
            </Field>
            <Field label="Barra lateral">
              <select
                value={preferences.sidebar}
                onChange={e =>
                  set("sidebar", e.target.value as Preferences["sidebar"])
                }
              >
                <option value="expanded">Ícones e nomes</option>
                <option value="compact">Somente ícones</option>
              </select>
            </Field>
            <Field label="Cantos dos painéis">
              <select
                value={preferences.corners}
                onChange={e =>
                  set("corners", e.target.value as Preferences["corners"])
                }
              >
                <option value="sharp">Retos</option>
                <option value="soft">Suaves</option>
                <option value="round">Arredondados</option>
              </select>
            </Field>
          </div>
        </div>
      </div>
      {message && (
        <p role="status" className="appearance-save">
          {message}
        </p>
      )}
      <p className="muted">
        Preferências locais. GAIA · Criado por David Cruner.
      </p>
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
    if (!value) return;
    const p = normalizeAppearance(value);
    localStorage.setItem(key, JSON.stringify(p));
    applyAppearance(p);
  } catch {
    /* Preferences never block startup. */
  }
}
