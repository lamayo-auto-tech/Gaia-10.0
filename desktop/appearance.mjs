import { readFile, writeFile, rename, stat } from "node:fs/promises";
import { join } from "node:path";
export function displayPreferences(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(",") !== "accent,textSize,theme" ||
    !["dark", "light", "system"].includes(value.theme) ||
    !["blue", "green", "violet"].includes(value.accent) ||
    !["normal", "large"].includes(value.textSize)
  )
    throw new Error("DESKTOP_APPEARANCE_INVALID");
  return { theme: value.theme, accent: value.accent, textSize: value.textSize };
}
export function appearanceStore(root) {
  const file = join(root, "appearance.json");
  let writes = Promise.resolve();
  return {
    async read() {
      try {
        if ((await stat(file)).size > 1024) return null;
        const raw = await readFile(file, "utf8");
        if (raw.length > 1024) return null;
        return displayPreferences(JSON.parse(raw));
      } catch {
        return null;
      }
    },
    write(value) {
      const safe = displayPreferences(value);
      writes = writes
        .catch(() => {})
        .then(async () => {
          await writeFile(file + ".tmp", JSON.stringify(safe), { mode: 0o600 });
          await rename(file + ".tmp", file);
        });
      return writes.then(() => true);
    },
  };
}
export function trustedAppearanceSender(event, window, origin) {
  try {
    return Boolean(
      origin &&
      window &&
      event.sender === window.webContents &&
      event.senderFrame === window.webContents.mainFrame &&
      new URL(event.senderFrame.url).origin === origin
    );
  } catch {
    return false;
  }
}
