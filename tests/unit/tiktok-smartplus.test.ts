import test from "node:test";
import assert from "node:assert/strict";
import {
  compileTikTokSmartPlusPausedCampaign,
  type TikTokSmartPlusPausedCampaign,
} from "../../server/src/adapters/providers/tiktok-smartplus.js";
const spec: TikTokSmartPlusPausedCampaign = {
  advertiserId: "9223372036854775807",
  campaignName: 'Native campaign "website"',
  requestId: "9223372036854775806",
  objective: "WEB_CONVERSIONS",
  budgetMode: "BUDGET_MODE_TOTAL",
  nativeBudgetDecimal: "123456789012.123456",
  operationStatus: "DISABLE",
  salesDestination: "WEBSITE",
  specialIndustries: [],
};
test("TikTok native campaign compiler preserves int64 IDs, JSON escaping and decimal bytes, always paused", () => {
  const original = structuredClone(spec);
  const result = compileTikTokSmartPlusPausedCampaign(spec);
  assert.match(result.body, /"budget":123456789012\.123456}/);
  const body = JSON.parse(result.body);
  assert.equal(body.advertiser_id, spec.advertiserId);
  assert.equal(body.request_id, spec.requestId);
  assert.equal(body.campaign_name, spec.campaignName);
  assert.equal(body.operation_status, "DISABLE");
  assert.equal(body.objective_type, "WEB_CONVERSIONS");
  assert.equal(body.budget_mode, "BUDGET_MODE_TOTAL");
  assert.deepEqual(spec, original);
});
test("TikTok native compiler rejects incompatible objectives, activation, ambiguous units and malformed IDs before transport", () => {
  for (const override of [
    { objective: "TRAFFIC" },
    { operationStatus: "ENABLE" },
    { operationStatus: "PAUSED" },
    { budgetMode: "BUDGET_MODE_DAY" },
    { advertiserId: Number("9223372036854775807") },
    { advertiserId: "9223372036854775808" },
    { advertiserId: "00123" },
    { requestId: "2d95208c-fd30-0000-0000-000000000000" },
    { requestId: "0" },
    { specialIndustries: ["NONE"] },
    { specialIndustries: ["CREDIT", "CREDIT"] },
    { nativeBudgetDecimal: "1e2" },
    { nativeBudgetDecimal: "0" },
    { nativeBudgetDecimal: "1,00" },
    { nativeBudgetDecimal: "1}\n{}" },
    { nativeBudgetDecimal: 100 },
    { campaignName: "secret\nvalue" },
    { dailyBudgetMinor: "1000" },
  ])
    assert.throws(
      () => compileTikTokSmartPlusPausedCampaign({ ...spec, ...override }),
      { code: "INVALID_INPUT" }
    );
  const missing = { ...spec } as Partial<TikTokSmartPlusPausedCampaign>;
  delete missing.requestId;
  assert.throws(() => compileTikTokSmartPlusPausedCampaign(missing), {
    code: "INVALID_INPUT",
  });
});
