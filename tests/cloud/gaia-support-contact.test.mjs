import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const supportEmail = "zeniqsautoma@gmail.com";
const previousEmail = "davidcruner@gmail.com";
const publicFiles = [
  "website/index.html",
  "website/legal.html",
  "website/termos-contratacao.html",
];
test("GAIA public support contact uses the approved mailbox", () => {
  for (const file of publicFiles) {
    const source = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
    assert.ok(source.includes(supportEmail), `${file} missing current support email`);
    assert.ok(!source.includes(previousEmail), `${file} still contains previous email`);
    assert.ok(!/Davi(?:d)?(?:\\s+Ferreira)?\\s+Magalh[aã]es/i.test(source), `${file} must not expose a personal support name`);
  }
});
test("GAIA Windows help displays organizational support contact, not personal attribution", () => {
  const app = readFileSync(new URL("../../client/src/App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("Suporte GAIA · " + supportEmail));
  assert.ok(app.includes("mailto:" + supportEmail));
  assert.ok(!app.includes('<p className="muted">{t("GAIA · Criado por David Cruner")}</p>'));
});
