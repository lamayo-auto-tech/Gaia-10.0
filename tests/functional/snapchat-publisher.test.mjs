import test from "node:test";
import assert from "node:assert/strict";
import { additionalFixture } from "./additional-native-fixtures.mjs";
const provider = "snapchat_ads";
test("Snapchat validates owned READY media, creates the native paused hierarchy, controls exact budgets and collects scoped swipe/spend metrics", async () => {
  const f = additionalFixture(provider),
    d = f.publisher.validate(f.input);
  assert.equal(d.dailyBudgetMinor, "2500");
  await f.publisher.preflight(f.secret, d);
  const p = await f.publisher.publish(f.secret, d, f.send);
  assert.equal(f.acks.length, 3);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "paused"
  );
  await f.publisher.control(f.secret, d, p, "resume", null, f.send);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "active"
  );
  const active = f.calls.filter(
    c => c.method === "PUT" && JSON.stringify(c.body).includes("ACTIVE")
  );
  assert(active.at(-1).path.endsWith("/campaigns"));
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
  assert.equal(m.clicks, "13");
  assert.equal(m.costMicros, "17482913");
  assert.equal(m.complete, false);
  assert(!JSON.stringify(f.intents).includes(f.secret.accessToken));
  assert(!JSON.stringify(f.intents).includes("Authorization"));
});
test("Snapchat refuses foreign resources, processing media, unknown countries, forged parents and malformed money before publication", async () => {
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
    { dailyBudgetMicros: 25000000 },
    { dailyBudgetMicros: "5000001" },
    { countryCode: "US" },
    { minAge: 12 },
    { startTime: "invalid" },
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
test("Snapchat lost and per-item failed write responses never trigger another submission", async () => {
  for (const mode of ["lost_write", "partial_error"]) {
    const f = additionalFixture(provider);
    f.setMode(mode);
    await assert.rejects(
      f.publisher.publish(f.secret, f.publisher.validate(f.input), f.send)
    );
    assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
    assert.equal(f.stores.campaigns.size, 1);
  }
});
