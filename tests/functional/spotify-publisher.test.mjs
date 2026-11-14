import test from "node:test";
import assert from "node:assert/strict";
import { additionalFixture } from "./additional-native-fixtures.mjs";
const provider = "spotify_ads";
test("Spotify pauses the empty root before children, validates audio/image readiness, controls delivery separately and preserves exact UTC reporting", async () => {
  const f = additionalFixture(provider),
    d = f.publisher.validate(f.input);
  await f.publisher.preflight(f.secret, d);
  const p = await f.publisher.publish(f.secret, d, f.send);
  const writes = f.calls.filter(
    c => c.method === "POST" || c.method === "PATCH"
  );
  assert.equal(writes.length, 4);
  assert.equal(writes[1].body.status, "PAUSED");
  assert.equal(writes[2].body.delivery, "OFF");
  assert.equal(writes[3].body.delivery, "OFF");
  assert.equal(f.acks.length, 4);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "paused"
  );
  await f.publisher.control(f.secret, d, p, "resume", null, f.send);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "active"
  );
  await f.publisher.control(f.secret, d, p, "pause", null, f.send);
  await f.publisher.control(f.secret, d, p, "change_budget", "3001", f.send);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).dailyBudgetMinor,
    "3001"
  );
  const m = await f.publisher.metrics(
    f.secret,
    d,
    p,
    "2026-01-01",
    "2026-01-03"
  );
  assert.equal(m.impressions, "9007199254740993");
  assert.equal(m.costMicros, "17482913");
  assert.equal(m.timeZone, "UTC");
  assert.equal(m.complete, false);
  assert(!JSON.stringify(f.intents).includes(f.secret.accessToken));
});
test("Spotify rejects unready or foreign assets, unsupported accounts/audiences and malformed monetary values without publishing", async () => {
  for (const mode of [
    "foreign_asset",
    "processing",
    "foreign_geo",
    "foreign_account",
  ]) {
    const f = additionalFixture(provider);
    f.setMode(mode);
    await assert.rejects(
      f.publisher.preflight(f.secret, f.publisher.validate(f.input))
    );
    assert.equal(f.intents.length, 0);
  }
  const f = additionalFixture(provider);
  for (const patch of [
    { dailyBudgetMicros: "25000001" },
    { audioAssetId: "invalid" },
    { language: "free text" },
    { landingUrl: "javascript:alert(1)" },
    { minAge: 10 },
    { extra: true },
  ])
    assert.throws(() =>
      f.publisher.validate({
        ...f.input,
        configuration: { ...f.input.configuration, ...patch },
      })
    );
  const d = f.publisher.validate(f.input),
    p = await f.publisher.publish(f.secret, d, f.send);
  f.setMode("foreign_hierarchy");
  await assert.rejects(f.publisher.observe(f.secret, d, p));
});
test("Spotify never creates delivery children after a lost empty-campaign response", async () => {
  const f = additionalFixture(provider);
  f.setMode("lost_write");
  await assert.rejects(
    f.publisher.publish(f.secret, f.publisher.validate(f.input), f.send)
  );
  assert.equal(f.stores.campaigns.size, 1);
  assert.equal(f.stores.groups.size, 0);
  assert.equal(f.stores.ads.size, 0);
  assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
});
