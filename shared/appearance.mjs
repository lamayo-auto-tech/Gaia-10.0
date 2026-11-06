// Fixed display preferences shared by the renderer and the restricted desktop bridge.
export const DEFAULT_APPEARANCE = Object.freeze({
  version: 2,
  theme: "dark",
  accent: "violet",
  customAccent: "#a394f5",
  surface: "obsidian",
  customSurfaces: false,
  background: "#0b0d13",
  panel: "#141720",
  fontSize: 13,
  fontFamily: "system",
  density: "compact",
  sidebar: "expanded",
  corners: "soft",
  glow: "subtle",
});
const enums = {
  theme: ["dark", "light", "system"],
  accent: ["blue", "green", "violet", "ruby", "custom"],
  surface: ["obsidian", "navy", "plum"],
  fontFamily: ["system", "humanist", "mono"],
  density: ["compact", "comfortable"],
  sidebar: ["expanded", "compact"],
  corners: ["sharp", "soft", "round"],
  glow: ["off", "subtle"],
};
const colors = ["customAccent", "background", "panel"];
export function normalizeAppearance(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("DISPLAY_PREFERENCES_INVALID");
  const keys = Object.keys(value);
  if (value.version === undefined) {
    if (
      keys.sort().join(",") !== "accent,textSize,theme" ||
      !enums.theme.includes(value.theme) ||
      !["blue", "green", "violet"].includes(value.accent) ||
      !["normal", "large"].includes(value.textSize)
    )
      throw new Error("DISPLAY_PREFERENCES_INVALID");
    return {
      ...DEFAULT_APPEARANCE,
      theme: value.theme,
      accent: value.accent,
      fontSize: value.textSize === "large" ? 18 : 13,
    };
  }
  if (
    value.version !== 2 ||
    keys.some(k => !Object.hasOwn(DEFAULT_APPEARANCE, k))
  )
    throw new Error("DISPLAY_PREFERENCES_INVALID");
  const p = { ...DEFAULT_APPEARANCE, ...value };
  for (const [key, allowed] of Object.entries(enums))
    if (!allowed.includes(p[key]))
      throw new Error("DISPLAY_PREFERENCES_INVALID");
  for (const key of colors) {
    if (typeof p[key] !== "string" || !/^#[0-9a-fA-F]{6}$/.test(p[key]))
      throw new Error("DISPLAY_PREFERENCES_INVALID");
    p[key] = p[key].toLowerCase();
  }
  if (
    ![12, 13, 14, 15, 16, 18].includes(p.fontSize) ||
    typeof p.customSurfaces !== "boolean"
  )
    throw new Error("DISPLAY_PREFERENCES_INVALID");
  return p;
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c =>
  "#" +
  c
    .map(n =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, "0")
    )
    .join("");
export function mixColor(a, b, amount) {
  const x = rgb(a),
    y = rgb(b);
  return hex(x.map((n, i) => n * (1 - amount) + y[i] * amount));
}
function luminance(h) {
  return rgb(h)
    .map(n => {
      const s = n / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    })
    .reduce((v, n, i) => v + n * [0.2126, 0.7152, 0.0722][i], 0);
}
export function contrastRatio(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function readableText(bg) {
  return contrastRatio("#ffffff", bg) >= contrastRatio("#000000", bg)
    ? "#ffffff"
    : "#000000";
}
function tone(color, bg, min = 4.6) {
  const target = readableText(bg);
  for (let i = 0; i <= 20; i++) {
    const candidate = mixColor(color, target, i / 20);
    if (contrastRatio(candidate, bg) >= min) return candidate;
  }
  return target;
}
function surfaceColors(bg, accent) {
  const text = readableText(bg);
  return {
    text,
    muted: tone(mixColor(text, bg, 0.32), bg),
    link: tone(accent, bg),
    line: mixColor(bg, text, 0.2),
    control: tone(mixColor(bg, text, 0.45), bg, 3.1),
  };
}
export function appearanceTokens(input, resolvedTheme = "dark") {
  const p = normalizeAppearance(input),
    light = resolvedTheme === "light";
  const palettes = {
    obsidian: light ? ["#f3f4f7", "#ffffff"] : ["#0b0d13", "#141720"],
    navy: light ? ["#f0f4fa", "#ffffff"] : ["#0b111c", "#121d2c"],
    plum: light ? ["#f5f2f8", "#ffffff"] : ["#110e18", "#1b1625"],
  };
  let [bg, panel] = palettes[p.surface];
  if (p.customSurfaces) {
    bg = p.background;
    panel = p.panel;
  }
  const accent =
    p.accent === "custom"
      ? p.customAccent
      : {
          blue: "#8aaff5",
          green: "#76d9c3",
          violet: "#a394f5",
          ruby: "#ef8299",
        }[p.accent];
  const root = surfaceColors(bg, accent),
    card = surfaceColors(panel, accent),
    field = mixColor(
      panel,
      readableText(panel) === "#ffffff" ? "#000000" : "#ffffff",
      0.18
    ),
    control = surfaceColors(field, accent);
  const chrome = mixColor(bg, panel, 0.4),
    nav = surfaceColors(chrome, accent),
    primaryText = readableText(accent),
    soft = mixColor(panel, accent, 0.12),
    selected = surfaceColors(soft, accent),
    alt = mixColor(panel, card.text, 0.025),
    alternate = surfaceColors(alt, accent);
  const tokens = {
    "--bg": bg,
    "--panel": panel,
    "--panel-alt": alt,
    "--alt-fg": alternate.text,
    "--alt-muted": alternate.muted,
    "--alt-link": alternate.link,
    "--chrome": chrome,
    "--field": field,
    "--fg": root.text,
    "--muted": root.muted,
    "--accent": root.link,
    "--border": root.line,
    "--ink": primaryText,
    "--panel-fg": card.text,
    "--panel-muted": card.muted,
    "--panel-link": card.link,
    "--panel-line": card.line,
    "--field-fg": control.text,
    "--field-muted": control.muted,
    "--field-link": control.link,
    "--control-border": control.control,
    "--chrome-fg": nav.text,
    "--chrome-muted": nav.muted,
    "--chrome-link": nav.link,
    "--primary": accent,
    "--on-primary": primaryText,
    "--primary-hover": mixColor(
      accent,
      primaryText === "#ffffff" ? "#000000" : "#ffffff",
      0.1
    ),
    "--accent-soft": soft,
    "--soft-fg": selected.text,
    "--soft-muted": selected.muted,
    "--soft-link": selected.link,
    "--accent-line": mixColor(panel, accent, 0.55),
    "--radius": { sharp: "2px", soft: "7px", round: "13px" }[p.corners],
    "--control-height": p.density === "compact" ? "34px" : "40px",
    "--space": p.density === "compact" ? "14px" : "20px",
    "--body-size": p.fontSize + "px",
    "--ui-font": {
      system: '"Segoe UI", Inter, system-ui, sans-serif',
      humanist: 'Verdana, "Segoe UI", sans-serif',
      mono: 'Consolas, "SFMono-Regular", monospace',
    }[p.fontFamily],
    "--glow": p.glow === "subtle" ? "0 0 18px " + accent + "12" : "none",
    "--danger": "#ffb9c2",
    "--danger-bg": "#38202a",
    "--success": "#a4e8ce",
    "--success-bg": "#15372e",
  };
  return tokens;
}
