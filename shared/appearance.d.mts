export interface AppearancePreferences {
  version: 2;
  theme: "dark" | "light" | "system";
  accent: "blue" | "green" | "violet" | "ruby" | "custom";
  customAccent: string;
  surface: "obsidian" | "navy" | "plum";
  customSurfaces: boolean;
  background: string;
  panel: string;
  fontSize: 12 | 13 | 14 | 15 | 16 | 18;
  fontFamily: "system" | "humanist" | "mono";
  density: "compact" | "comfortable";
  sidebar: "expanded" | "compact";
  corners: "sharp" | "soft" | "round";
  glow: "off" | "subtle";
}
export const DEFAULT_APPEARANCE: Readonly<AppearancePreferences>;
export function normalizeAppearance(value: unknown): AppearancePreferences;
export function mixColor(a: string, b: string, amount: number): string;
export function contrastRatio(a: string, b: string): number;
export function readableText(bg: string): string;
export function appearanceTokens(
  value: AppearancePreferences,
  resolvedTheme?: "dark" | "light"
): Record<string, string>;
