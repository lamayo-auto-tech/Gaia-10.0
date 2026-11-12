import test from "node:test";
import assert from "node:assert/strict";
import {
  pinterestCampaignRequest,
  pinterestGroupRequest,
  pinterestAdRequest,
  pinterestPausedReceipt,
  type PinterestConsiderationSpec,
} from "../../server/src/adapters/providers/pinterest-native.js";
const spec: PinterestConsiderationSpec = {
  accountId: "9223372036854775807",
  campaignName: "Native consideration",
  groupName: "Selected locations",
  adName: "Existing Pin",
  pinId: "394205773611545468",
  locationCodes: ["BR"],
  dailyBudgetMicros: "30000000",
  bidMicros: "1000000",
  startTime: 1800000000,
  endTime: 1800086400,
};
test("Pinterest native hierarchy is paused, uses explicit micros, preserves IDs and creates no organic Pin", () => {
  const campaign = pinterestCampaignRequest(spec),
    group = pinterestGroupRequest(spec, "444"),
    ad = pinterestAdRequest(spec, "555");
  assert(campaign.path.includes(spec.accountId));
  assert.equal(campaign.body[0]!.status, "PAUSED");
  assert.equal(campaign.body[0]!.is_campaign_budget_optimization, false);
  assert.equal(campaign.body[0]!.objective_type, "CONSIDERATION");
  assert.equal(group.body[0]!.budget_in_micro_currency, 30000000);
  assert.equal(group.body[0]!.campaign_id, "444");
  assert.equal(group.body[0]!.status, "PAUSED");
  assert.equal(ad.body[0]!.ad_group_id, "555");
  assert.equal(ad.body[0]!.pin_id, spec.pinId);
  assert.equal(ad.body[0]!.status, "PAUSED");
  assert.equal(ad.path, `/v5/ad_accounts/${spec.accountId}/ads`);
});
test("Pinterest rejects lossy or unbounded money, bad IDs, missing locations and inverted schedules before transport", () => {
  for (const update of [
    { dailyBudgetMicros: "9007199254740992" },
    { dailyBudgetMicros: "0" },
    { dailyBudgetMicros: "1.5" },
    { bidMicros: "-1" },
    { accountId: "../other" },
    { pinId: "" },
    { locationCodes: [] },
    { locationCodes: ["BR", "BR"] },
    { endTime: spec.startTime },
    { startTime: NaN },
  ])
    assert.throws(() => pinterestCampaignRequest({ ...spec, ...update }), {
      code: "INVALID_INPUT",
    });
});
test("Pinterest batch receipt requires exact ownership, parent, Pin and paused configuration", () => {
  const receipt = {
    items: [
      {
        data: {
          id: "666",
          ad_account_id: spec.accountId,
          campaign_id: "444",
          ad_group_id: "555",
          pin_id: spec.pinId,
          status: "PAUSED",
        },
        exceptions: [],
      },
    ],
  };
  const expected = {
    accountId: spec.accountId,
    campaignId: "444",
    groupId: "555",
    pinId: spec.pinId,
  };
  assert.deepEqual(pinterestPausedReceipt(receipt, expected), {
    externalId: "666",
    configuredState: "paused",
  });
  for (const update of [
    { ad_account_id: "1" },
    { campaign_id: "1" },
    { ad_group_id: "1" },
    { pin_id: "1" },
    { status: "ACTIVE" },
    { id: 666 },
  ]) {
    assert.throws(
      () =>
        pinterestPausedReceipt(
          { items: [{ data: { ...receipt.items[0]!.data, ...update } }] },
          expected
        ),
      { code: "REMOTE_OUTCOME_UNKNOWN" }
    );
  }
  for (const value of [
    { items: [] },
    { items: [receipt.items[0], receipt.items[0]] },
    { items: [{ data: receipt.items[0]!.data, exceptions: [{ code: 1 }] }] },
    { items: [{ data: { id: "666" } }] },
  ]) {
    assert.throws(() => pinterestPausedReceipt(value, expected), {
      code: "REMOTE_OUTCOME_UNKNOWN",
    });
  }
});
