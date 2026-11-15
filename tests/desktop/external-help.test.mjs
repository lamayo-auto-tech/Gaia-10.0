import test from "node:test";
import assert from "node:assert/strict";
import {
  HELP_URLS,
  externalHelpUrl,
  openExternalHelp,
} from "../../shared/external-help.mjs";

test(
  "each official provider help URL opens through the approved allowlist",
  async () => {
    const required = [
      "tiktok_ads",
      "spotify_ads",
      "pinterest_ads",
      "microsoft_ads",
      "linkedin_ads",
      "snapchat_ads",
      "amazon_ads",
      "meta",
      "google_oauth",
      "gemini",
      "openai",
      "anthropic",
      "whatsapp",
      "picpay_pix_sandbox",
    ];
    for (const provider of required) {
      const url = HELP_URLS[provider];
      assert.ok(url, provider);
      assert.equal(externalHelpUrl(url), url, provider);
      const opened = [];
      assert.equal(
        await openExternalHelp(url, async value => opened.push(value)),
        true
      );
      assert.deepEqual(opened, [url]);
    }
  }
);

test(
  "untrusted help destinations and credentials are never sent to system browser",
  async () => {
    for (const url of [
      "javascript:alert(1)",
      "http://platform.openai.com/api-keys",
      "https://evil.example/token",
      HELP_URLS.openai + "?token=secret",
      HELP_URLS.meta + "#access_token=secret",
      "https://user:pass@platform.openai.com/api-keys",
    ]) {
      assert.equal(externalHelpUrl(url), null);
      assert.equal(
        await openExternalHelp(url, async () =>
          assert.fail("opened untrusted URL")
        ),
        false
      );
    }
  }
);

test(
  "external browser launch failures remain safe and report failure",
  async () => {
    assert.equal(
      await openExternalHelp(HELP_URLS.whatsapp, async () => {
        throw new Error("browser missing");
      }),
      false
    );
  }
);
