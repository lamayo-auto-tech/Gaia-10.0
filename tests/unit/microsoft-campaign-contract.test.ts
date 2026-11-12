import test from "node:test";
import assert from "node:assert/strict";
import {
  microsoftAccountBinding,
  microsoftCampaignReceipts,
} from "../../server/src/adapters/providers/microsoft-campaign-contract.js";

test("Microsoft account binding keeps account and actual parent customer separate and exact", () => {
  assert.deepEqual(
    microsoftAccountBinding({
      Id: "9223372036854775807",
      ParentCustomerId: "100",
    }),
    { accountId: "9223372036854775807", parentCustomerId: "100" }
  );
  for (const account of [
    { Id: 9007199254740992, ParentCustomerId: "100" },
    { Id: "12" },
    { Id: "12", ParentCustomerId: "0" },
    { Id: "9223372036854775808", ParentCustomerId: "1" },
  ])
    assert.throws(() => microsoftAccountBinding(account), {
      code: "PROVIDER_UNAVAILABLE",
    });
});
test("Microsoft indexed partial errors do not erase confirmed sibling IDs or expose native details", () => {
  const response = microsoftCampaignReceipts(
    {
      CampaignIds: ["9223372036854775807", null],
      PartialErrors: [
        { Index: 1, Message: "secret response body", ErrorCode: "native-code" },
      ],
    },
    2
  );
  assert.deepEqual(response, [
    {
      index: 0,
      externalCampaignId: "9223372036854775807",
      outcome: "confirmed_id",
    },
    { index: 1, externalCampaignId: null, outcome: "reported_error" },
  ]);
  assert(!JSON.stringify(response).includes("secret"));
});
test("Microsoft missing, contradictory and duplicate IDs stay uncertain", () => {
  assert.deepEqual(
    microsoftCampaignReceipts({ CampaignIds: [null], PartialErrors: null }, 1),
    [{ index: 0, externalCampaignId: null, outcome: "unknown" }]
  );
  assert.equal(
    microsoftCampaignReceipts(
      { CampaignIds: ["42"], PartialErrors: [{ Index: 0 }] },
      1
    )[0]!.outcome,
    "unknown"
  );
  assert(
    microsoftCampaignReceipts({ CampaignIds: ["42", "42"] }, 2).every(
      r => r.outcome === "unknown"
    )
  );
});
test("Microsoft malformed batch responses fail without inferring successful writes", () => {
  for (const body of [
    { CampaignIds: ["1"] },
    { CampaignIds: ["1", null], PartialErrors: [{ Index: 2 }] },
    { CampaignIds: [1, null] },
    { CampaignIds: ["1", null], PartialErrors: {} },
    { CampaignIds: ["1", null], PartialErrors: [{}] },
  ])
    assert.throws(() => microsoftCampaignReceipts(body, 2), {
      code: "PROVIDER_UNAVAILABLE",
    });
  for (const count of [0, 101, 1.5])
    assert.throws(() => microsoftCampaignReceipts({}, count), {
      code: "INVALID_INPUT",
    });
});
