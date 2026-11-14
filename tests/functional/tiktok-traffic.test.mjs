import test from "node:test";
import assert from "node:assert/strict";
import { tiktokTrafficFixture } from "./tiktok-traffic-fixture.mjs";
test("TikTok manual traffic validates owned video/cover/identity/regions, creates every level disabled, controls exact native budgets and reports in account timezone", async () => {
  const f = tiktokTrafficFixture(),
    d = f.publisher.validate(f.input);
  await f.publisher.preflight(f.secret, d);
  const p = await f.publisher.publish(f.secret, d, f.send);
  assert.equal(f.acks.length, 3);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "paused"
  );
  const group = [...f.stores.adgroup.values()][0];
  assert.match(
    group.schedule_start_time,
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
  );
  assert.equal(group.bid_price, 1.01);
  assert.equal(group.budget, 50);
  await f.publisher.control(f.secret, d, p, "resume", null, f.send);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "active"
  );
  const enables = f.calls.filter(c => c.body?.operation_status === "ENABLE");
  assert.equal(enables.at(-1).path, "campaign/status/update");
  await f.publisher.control(f.secret, d, p, "pause", null, f.send);
  await f.publisher.control(f.secret, d, p, "change_budget", "6001", f.send);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).dailyBudgetMinor,
    "6001"
  );
  const m = await f.publisher.metrics(
    f.secret,
    d,
    p,
    "2026-01-01",
    "2026-01-03"
  );
  assert.equal(m.costMicros, "17482913");
  assert.equal(m.impressions, "9007199254740993");
  assert.equal(m.timeZone, "America/Sao_Paulo");
  assert(!JSON.stringify(f.intents).includes(f.secret.accessToken));
});
test("TikTok traffic refuses unusable videos, wrong cover ratios, foreign identity/location and malformed schedules/budgets before writing", async () => {
  for (const mode of [
    "unready_video",
    "wrong_placement",
    "foreign_image",
    "wrong_ratio",
    "foreign_identity",
    "foreign_region",
  ]) {
    const f = tiktokTrafficFixture();
    f.setMode(mode);
    await assert.rejects(
      f.publisher.preflight(f.secret, f.publisher.validate(f.input))
    );
    assert.equal(f.intents.length, 0);
  }
  const f = tiktokTrafficFixture();
  for (const patch of [
    { dailyBudgetMinor: "4999" },
    { dailyBudgetMinor: 5000 },
    { ageGroups: ["AGE_13_17"] },
    { specialIndustries: ["guessed"] },
    { locationIds: ["1", "1"] },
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
test("TikTok known IDs survive failed confirmation; lost or partial responses never advance or repeat writes", async () => {
  for (const mode of ["lost_write", "lookup_failure"]) {
    const f = tiktokTrafficFixture();
    f.setMode(mode);
    await assert.rejects(
      f.publisher.publish(f.secret, f.publisher.validate(f.input), f.send)
    );
    assert.equal(f.stores.campaign.size, 1);
    assert.equal(f.stores.adgroup.size, 0);
    assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
    if (mode === "lookup_failure") assert.equal(f.acks.length, 1);
  }
  const f = tiktokTrafficFixture(),
    d = f.publisher.validate(f.input),
    p = await f.publisher.publish(f.secret, d, f.send);
  f.setMode("partial_error");
  await assert.rejects(
    f.publisher.control(f.secret, d, p, "resume", null, f.send)
  );
});
