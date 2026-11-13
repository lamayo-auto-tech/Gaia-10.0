import test from "node:test";
import assert from "node:assert/strict";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import {
  SnapchatPublisher,
  snapchatNativeContractBlocker,
} from "../../server/dist/adapters/providers/snapchat-publisher.js";

const draft = {
  provider: "snapchat_ads",
  format: "unsupported",
  accountId: "d2563a35-5d86-4999-b137-634f110d98ef",
  name: "Explicit native draft",
  currency: "USD",
  dailyBudgetMinor: "2500",
  configuration: {},
};

function fixture() {
  const calls = { gateway: 0, send: 0 };
  const publisher = new SnapchatPublisher(
    new ProviderGateway(async () => {
      calls.gateway++;
      throw new Error("unexpected gateway call with secret-provider-detail");
    })
  );
  const send = async () => {
    calls.send++;
    throw new Error("unexpected write intent with secret-provider-detail");
  };
  return { publisher, calls, send };
}

test("Snapchat rejects malformed unknown envelopes and lossy minor units without transport", () => {
  const { publisher, calls } = fixture();
  const malformed = [
    undefined,
    null,
    [],
    "draft",
    1,
    new Date(),
    Object.create({ provider: draft.provider }),
    ...Object.keys(draft).map(key => {
      const missing = { ...draft };
      delete missing[key];
      return missing;
    }),
    ...[
      { provider: "meta" },
      { format: "" },
      { format: "native format" },
      { accountId: 123 },
      { accountId: "../another-account" },
      { accountId: "" },
      { name: " " },
      { name: "x".repeat(256) },
      { currency: "usd" },
      { currency: "US" },
      { dailyBudgetMinor: 2500 },
      { dailyBudgetMinor: 9007199254740992 },
      { dailyBudgetMinor: "0" },
      { dailyBudgetMinor: "01" },
      { dailyBudgetMinor: "-1" },
      { dailyBudgetMinor: "+1" },
      { dailyBudgetMinor: "2.5" },
      { dailyBudgetMinor: "1e3" },
      { dailyBudgetMinor: " 2500" },
      { dailyBudgetMinor: "1".repeat(31) },
      { configuration: null },
      { configuration: [] },
      { configuration: new Date() },
      { authorization: "secret-provider-detail" },
    ].map(update => ({ ...draft, ...update })),
  ];
  for (const input of malformed)
    assert.throws(() => publisher.validate(input), { code: "INVALID_INPUT" });
  let getterCalls = 0;
  const accessor = Object.defineProperty({ ...draft }, "accountId", {
    enumerable: true,
    get() {
      getterCalls++;
      return draft.accountId;
    },
  });
  assert.throws(() => publisher.validate(accessor), { code: "INVALID_INPUT" });
  assert.equal(getterCalls, 0);
  assert.deepEqual(calls, { gateway: 0, send: 0 });
});

test("Snapchat blocks well-shaped envelopes, exact large budgets and guessed foreign payloads", () => {
  const { publisher, calls } = fixture();
  assert.equal(publisher.provider, "snapchat_ads");
  assert.equal(publisher.format, "unsupported");
  for (const input of [
    draft,
    { ...draft, dailyBudgetMinor: "9007199254740993" },
    { ...draft, dailyBudgetMinor: "999999999999999999999999999999" },
    {
      ...draft,
      format: "image",
      configuration: {
        campaign: { status: "PAUSED", objective: "TRAFFIC" },
        body: "secret-provider-detail",
        endpoint: "https://untrusted.invalid",
      },
    },
  ]) {
    assert.throws(
      () => publisher.validate(input),
      error => {
        assert.equal(error.code, "CAPABILITY_NOT_SUPPORTED");
        assert.deepEqual(error.fields, {
          provider: "snapchat_ads",
          reason: "NATIVE_CONTRACT_UNVERIFIED",
        });
        assert(!JSON.stringify(error).includes("secret-provider-detail"));
        return true;
      }
    );
  }
  assert.deepEqual(calls, { gateway: 0, send: 0 });
});

test("Snapchat blocks every native operation before account queries, write intents or fabricated metrics", async () => {
  const { publisher, calls, send } = fixture();
  const secret = {
    provider: "snapchat_ads",
    accountId: draft.accountId,
    accessToken: "secret-provider-detail",
  };
  const publication = {
    campaignId: "forged-campaign",
    resources: [
      {
        externalId: "forged-ad",
        kind: "ad",
        parentId: "unverified-parent",
        configuredState: "paused",
      },
    ],
  };
  const operations = [
    () => publisher.preflight(secret, draft),
    () => publisher.publish(secret, draft, send),
    ...["pause", "resume", "change_budget"].map(
      action => () =>
        publisher.control(secret, draft, publication, action, "2500", send)
    ),
    () => publisher.observe(secret, draft, publication),
    () =>
      publisher.metrics(secret, draft, publication, "2026-11-01", "2026-11-02"),
  ];
  for (const operation of operations)
    await assert.rejects(operation, error => {
      assert.equal(error.code, "CAPABILITY_NOT_SUPPORTED");
      assert.equal(error.fields.reason, "NATIVE_CONTRACT_UNVERIFIED");
      assert(!JSON.stringify(error).includes("secret-provider-detail"));
      return true;
    });
  assert.deepEqual(calls, { gateway: 0, send: 0 });
});

test("Snapchat diagnostics identify missing native schemas and semantic contracts", () => {
  const diagnostic = snapchatNativeContractBlocker;
  assert.equal(diagnostic.state, "blocked");
  assert.equal(diagnostic.reason, "NATIVE_CONTRACT_UNVERIFIED");
  assert.equal(
    diagnostic.source,
    "https://developers.snap.com/api/marketing-api/Ads-API/campaigns"
  );
  assert.equal(diagnostic.sourceAccess, "CONNECT_403_BEFORE_DOCUMENT_RESPONSE");
  assert(
    diagnostic.missingContracts.some(value =>
      value.includes("request/response schemas")
    )
  );
  assert(
    diagnostic.missingContracts.some(value => value.includes("currency units"))
  );
  assert(
    diagnostic.missingContracts.some(value => value.includes("ownership"))
  );
  assert(
    diagnostic.missingContracts.some(value => value.includes("reconciliation"))
  );
  assert(
    diagnostic.missingContracts.some(value => value.includes("reporting"))
  );
  for (const operation of [
    "preflight",
    "campaigns",
    "groups",
    "ads",
    "resources",
    "pause",
    "resume",
    "change_budget",
    "observe",
    "metrics",
  ])
    assert(diagnostic.blockedOperations.includes(operation));
});
