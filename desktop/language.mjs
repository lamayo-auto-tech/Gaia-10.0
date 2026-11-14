import { readFile, writeFile, rename, stat } from "node:fs/promises";
import { join } from "node:path";
import { normalizeLanguage } from "../shared/languages.mjs";
export function languageStore(root) {
  const file = join(root, "language.json");
  let writes = Promise.resolve();
  return {
    async read() {
      try {
        if ((await stat(file)).size > 256) return null;
        return normalizeLanguage(JSON.parse(await readFile(file, "utf8")));
      } catch {
        return null;
      }
    },
    write(value) {
      const safe = normalizeLanguage(value);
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
