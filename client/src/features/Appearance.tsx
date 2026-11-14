import { t } from "../i18n";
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
      ? matchMedia(t("(prefers-color-scheme: light)")).matches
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
          <p className="eyebrow">{t("SEU AMBIENTE")}</p>
          <h2>{t("Personalização")}</h2>
          <p className="muted">
            {t(
              "Ajuste o visual sem alterar campanhas, dados ou limites de uso."
            )}
          </p>
        </div>
        <button className="secondary" onClick={() => update({ ...defaults })}>
          {t("Restaurar aparência padrão")}
        </button>
      </div>
      <div
        className="appearance-presets"
        aria-label={t("Estilos de aparência")}
      >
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
            <strong>{t(p.name)}</strong>
            <small>{t(p.hint)}</small>
          </button>
        ))}
      </div>
      <div className="appearance-columns">
        <div>
          <h3>{t("Paleta")}</h3>
          <div className="two">
            <Field label={t("Tema")}>
              <select
                value={preferences.theme}
                onChange={e =>
                  set("theme", e.target.value as Preferences["theme"])
                }
              >
                <option value="dark">{t("Escuro")}</option>
                <option value="light">{t("Claro")}</option>
                <option value="system">{t("Seguir o sistema")}</option>
              </select>
            </Field>
            <Field label={t("Tom das superfícies")}>
              <select
                value={preferences.surface}
                onChange={e =>
                  set("surface", e.target.value as Preferences["surface"])
                }
              >
                <option value="obsidian">{t("Grafite")}</option>
                <option value="navy">{t("Azul profundo")}</option>
                <option value="plum">{t("Ametista")}</option>
              </select>
            </Field>
            <Field label={t("Cor de destaque")}>
              <select
                value={preferences.accent}
                onChange={e =>
                  set("accent", e.target.value as Preferences["accent"])
                }
              >
                <option value="violet">{t("Violeta")}</option>
                <option value="blue">{t("Azul")}</option>
                <option value="green">{t("Verde")}</option>
                <option value="ruby">{t("Rubi")}</option>
                <option value="custom">{t("Personalizada")}</option>
              </select>
            </Field>
            {preferences.accent === "custom" && (
              <Field
                label={t("Destaque personalizado")}
                hint={t("O contraste do texto será ajustado automaticamente.")}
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
            {t("Personalizar cores do fundo e dos painéis")}
          </label>
          {preferences.customSurfaces && (
            <div className="two">
              <Field label={t("Cor do fundo")}>
                <input
                  type="color"
                  value={preferences.background}
                  onChange={e => set("background", e.target.value)}
                />
              </Field>
              <Field label={t("Cor dos painéis")}>
                <input
                  type="color"
                  value={preferences.panel}
                  onChange={e => set("panel", e.target.value)}
                />
              </Field>
            </div>
          )}
          <Field label={t("Iluminação dos destaques")}>
            <select
              value={preferences.glow}
              onChange={e => set("glow", e.target.value as Preferences["glow"])}
            >
              <option value="subtle">{t("Sutil")}</option>
              <option value="off">{t("Sem iluminação")}</option>
            </select>
          </Field>
        </div>
        <div>
          <h3>{t("Tipografia e disposição")}</h3>
          <div className="two">
            <Field label={t("Fonte da interface")}>
              <select
                value={preferences.fontFamily}
                onChange={e =>
                  set("fontFamily", e.target.value as Preferences["fontFamily"])
                }
              >
                <option value="system">
                  {t("Sistema · Segoe UI / Inter")}
                </option>
                <option value="humanist">{t("Humanista · Verdana")}</option>
                <option value="mono">{t("Técnica · Consolas")}</option>
              </select>
            </Field>
            <Field label={t("Tamanho do texto")}>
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
                    {n} {t(" px")}
                    {n === 13 ? t(" · compacto") : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Espaçamento")}>
              <select
                value={preferences.density}
                onChange={e =>
                  set("density", e.target.value as Preferences["density"])
                }
              >
                <option value="compact">{t("Compacto")}</option>
                <option value="comfortable">{t("Confortável")}</option>
              </select>
            </Field>
            <Field label={t("Barra lateral")}>
              <select
                value={preferences.sidebar}
                onChange={e =>
                  set("sidebar", e.target.value as Preferences["sidebar"])
                }
              >
                <option value="expanded">{t("Ícones e nomes")}</option>
                <option value="compact">{t("Somente ícones")}</option>
              </select>
            </Field>
            <Field label={t("Cantos dos painéis")}>
              <select
                value={preferences.corners}
                onChange={e =>
                  set("corners", e.target.value as Preferences["corners"])
                }
              >
                <option value="sharp">{t("Retos")}</option>
                <option value="soft">{t("Suaves")}</option>
                <option value="round">{t("Arredondados")}</option>
              </select>
            </Field>
          </div>
        </div>
      </div>
      {message && (
        <p role="status" className="appearance-save">
          {t(message)}
        </p>
      )}
      <p className="muted">
        {t("Preferências locais. GAIA · Criado por David Cruner.")}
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
