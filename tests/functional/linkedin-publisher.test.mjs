import test from "node:test";
import assert from "node:assert/strict";
import { linkedinFixture } from "./linkedin-native-fixture.mjs";
test("LinkedIn creates its own group/campaign/creative hierarchy paused, reserves 150 percent of nominal daily budget and confirms Rest.li controls", async () => {
  const f = linkedinFixture(),
    d = f.publisher.validate(f.input);
  assert.equal(d.dailyBudgetMinor, "2501");
  assert.equal(d.reservedBudgetMinor, "3752");
  await f.publisher.preflight(f.secret, d);
  const p = await f.publisher.publish(f.secret, d, f.send);
  assert.equal(f.acks.length, 3);
  assert.equal(
    p.resources.find(r => r.kind === "campaign").externalId,
    p.campaignId
  );
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "paused"
  );
  await f.publisher.control(f.secret, d, p, "resume", null, f.send);
  assert.equal(
    (await f.publisher.observe(f.secret, d, p)).configuration,
    "active"
  );
  const writes = f.calls.filter(c => c.body?.patch?.$set?.status === "ACTIVE");
  assert(writes.at(-1).path.includes("/adCampaignGroups/"));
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
  assert(!JSON.stringify(f.intents).includes(f.secret.accessToken));
});
test("LinkedIn rejects foreign/draft posts and audiences, forged hierarchy, wrong ACK and empty ambiguous analytics", async () => {
  for (const mode of ["foreign_post", "draft_post", "foreign_target"]) {
    const f = linkedinFixture();
    f.setMode(mode);
    await assert.rejects(
      f.publisher.preflight(f.secret, f.publisher.validate(f.input))
    );
    assert.equal(f.intents.length, 0);
  }
  const f = linkedinFixture(),
    d = f.publisher.validate(f.input),
    p = await f.publisher.publish(f.secret, d, f.send);
  f.setMode("foreign_hierarchy");
  await assert.rejects(f.publisher.observe(f.secret, d, p));
  f.setMode("wrong_ack");
  await assert.rejects(
    f.publisher.control(f.secret, d, p, "pause", null, f.send)
  );
  f.setMode("empty_report");
  await assert.rejects(
    f.publisher.metrics(f.secret, d, p, "2026-01-01", "2026-01-03")
  );
  for (const patch of [
    { organizationUrn: "urn:li:person:123" },
    { dailyBudgetMinor: 25 },
    { postUrn: "foreign" },
    { extra: true },
  ])
    assert.throws(() =>
      f.publisher.validate({
        ...f.input,
        configuration: { ...f.input.configuration, ...patch },
      })
    );
});
test("LinkedIn persists known IDs before failed confirmation and never repeats lost or rejected batch creates", async () => {
  for (const mode of ["lost_write", "item_failure", "lookup_failure"]) {
    const f = linkedinFixture();
    f.setMode(mode);
    await assert.rejects(
      f.publisher.publish(f.secret, f.publisher.validate(f.input), f.send)
    );
    assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
    assert.equal(f.stores.adCampaignGroups.size, 1);
    if (mode === "lookup_failure") assert.equal(f.acks.length, 1);
  }
});
