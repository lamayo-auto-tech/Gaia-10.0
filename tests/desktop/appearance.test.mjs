import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  appearanceStore,
  displayPreferences,
  trustedAppearanceSender,
} from "../../desktop/appearance.mjs";
import {
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  appearanceTokens,
  contrastRatio,
} from "../../shared/appearance.mjs";
test("display preferences survive a new store, serialize writes and reject extra fields or executable values", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-appearance-"));
  try {
    const store = appearanceStore(root);
    assert.equal(await store.read(), null);
    const light = { theme: "light", accent: "violet", textSize: "large" },
      dark = { theme: "dark", accent: "blue", textSize: "normal" };
    await Promise.all([store.write(light), store.write(dark)]);
    assert.deepEqual(
      await appearanceStore(root).read(),
      normalizeAppearance(dark)
    );
    assert.deepEqual(
      JSON.parse(await readFile(join(root, "appearance.json"), "utf8")),
      normalizeAppearance(dark)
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
    assert.deepEqual(await store.read(), normalizeAppearance(dark));
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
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

test("versioned display preferences migrate legacy files, persist custom options and fail closed on damaged or oversized data", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-appearance-v2-"));
  try {
    const file = join(root, "appearance.json"),
      store = appearanceStore(root);
    await writeFile(
      file,
      JSON.stringify({ theme: "light", accent: "green", textSize: "large" })
    );
    assert.deepEqual(await store.read(), {
      ...DEFAULT_APPEARANCE,
      theme: "light",
      accent: "green",
      fontSize: 18,
    });
    const custom = {
      ...DEFAULT_APPEARANCE,
      accent: "custom",
      customAccent: "#AABBCC",
      customSurfaces: true,
      background: "#000000",
      panel: "#ffffff",
      fontFamily: "mono",
      fontSize: 12,
      density: "comfortable",
      sidebar: "compact",
      corners: "sharp",
      glow: "off",
    };
    await store.write(custom);
    assert.deepEqual(await appearanceStore(root).read(), {
      ...custom,
      customAccent: "#aabbcc",
    });
    for (const bad of [
      { ...custom, version: 3 },
      { ...custom, fontSize: 999 },
      { ...custom, customAccent: "url(https://foreign.invalid)" },
      { ...custom, background: "#000;display:none" },
      { ...custom, customSurfaces: "true" },
      { ...custom, fontFamily: "file:///secret" },
      { ...custom, theme: null },
      { ...custom, apiKey: "not-allowed" },
    ])
      assert.throws(() => store.write(bad));
    await writeFile(file, "x".repeat(4097));
    assert.equal(await store.read(), null);
    await writeFile(file, "{");
    assert.equal(await store.read(), null);
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
test("display palette maintains readable text, buttons and field boundaries across preset and custom colors", () => {
  const colors = [
    "#000000",
    "#ffffff",
    "#777777",
    "#808080",
    "#00ff00",
    "#ff0000",
    "#0000ff",
    "#ffee00",
    "#141720",
  ];
  for (const theme of ["light", "dark"])
    for (const bg of colors)
      for (const panel of colors)
        for (const accent of colors) {
          const t = appearanceTokens(
            {
              ...DEFAULT_APPEARANCE,
              theme,
              customSurfaces: true,
              background: bg,
              panel,
              accent: "custom",
              customAccent: accent,
            },
            theme
          );
          for (const [surface, texts] of [
            ["--bg", ["--fg", "--muted", "--accent"]],
            ["--panel", ["--panel-fg", "--panel-muted", "--panel-link"]],
            ["--field", ["--field-fg", "--field-muted", "--field-link"]],
            ["--chrome", ["--chrome-fg", "--chrome-muted", "--chrome-link"]],
            ["--primary", ["--on-primary"]],
            ["--panel-alt", ["--alt-fg", "--alt-muted", "--alt-link"]],
            ["--accent-soft", ["--soft-fg", "--soft-muted", "--soft-link"]],
            ["--primary-hover", ["--on-primary"]],
          ])
            for (const text of texts)
              assert(
                contrastRatio(t[surface], t[text]) >= 4.5,
                JSON.stringify({ surface, text, bg, panel, accent, t })
              );
          assert(contrastRatio(t["--field"], t["--control-border"]) >= 3);
        }
});
