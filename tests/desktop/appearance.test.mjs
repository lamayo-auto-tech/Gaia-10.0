import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  appearanceStore,
  displayPreferences,
  trustedAppearanceSender,
} from "../../desktop/appearance.mjs";
test("display preferences survive a new store, serialize writes and reject extra fields or executable values", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-appearance-"));
  try {
    const store = appearanceStore(root);
    assert.equal(await store.read(), null);
    const light = { theme: "light", accent: "violet", textSize: "large" },
      dark = { theme: "dark", accent: "blue", textSize: "normal" };
    await Promise.all([store.write(light), store.write(dark)]);
    assert.deepEqual(await appearanceStore(root).read(), dark);
    assert.deepEqual(
      JSON.parse(await readFile(join(root, "appearance.json"), "utf8")),
      dark
    );
    for (const value of [
      null,
      [],
      { ...light, path: "../security.dpapi" },
      { ...light, theme: "url(javascript:alert(1))" },
      { ...light, accent: "red" },
      { ...light, textSize: "9999px" },
    ])
      assert.throws(() => displayPreferences(value));
    assert.deepEqual(await store.read(), dark);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("display preferences IPC allows only the trusted main frame at the current application origin", () => {
  const mainFrame = { url: "http://127.0.0.1:1234/" },
    contents = { mainFrame },
    window = { webContents: contents };
  assert(
    trustedAppearanceSender(
      { sender: contents, senderFrame: mainFrame },
      window,
      "http://127.0.0.1:1234"
    )
  );
  assert(
    !trustedAppearanceSender(
      { sender: contents, senderFrame: { url: mainFrame.url } },
      window,
      "http://127.0.0.1:1234"
    )
  );
  assert(
    !trustedAppearanceSender(
      { sender: {}, senderFrame: mainFrame },
      window,
      "http://127.0.0.1:1234"
    )
  );
  assert(
    !trustedAppearanceSender(
      { sender: contents, senderFrame: mainFrame },
      window,
      "http://127.0.0.1:9999"
    )
  );
  assert(!trustedAppearanceSender({}, window, undefined));
});
