import { normalizeAppearance } from "../shared/appearance.mjs";
import { readFile, writeFile, rename, stat } from "node:fs/promises";
import { join } from "node:path";
export function displayPreferences(value) {
  try {
    return normalizeAppearance(value);
  } catch {
    throw new Error("DESKTOP_APPEARANCE_INVALID");
  }
}
export function appearanceStore(root) {
  const file = join(root, "appearance.json");
  let writes = Promise.resolve();
  return {
    async read() {
      try {
        if ((await stat(file)).size > 4096) return null;
        const raw = await readFile(file, "utf8");
        if (raw.length > 4096) return null;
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
