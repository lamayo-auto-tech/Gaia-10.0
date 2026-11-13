import test from "node:test";
import assert from "node:assert/strict";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { MicrosoftPublisher } from "../../server/dist/adapters/providers/microsoft-publisher.js";

const accountId = "9223372036854775001",
  customerId = "9223372036854775002";
const secret = {
  provider: "microsoft_ads",
  accountId,
  loginCustomerId: customerId,
  accessToken: "test-access-secret",
  developerToken: "test-developer-secret",
};
const input = () => ({
  provider: "microsoft_ads",
  format: "search_rsa",
  accountId,
  name: "Exact native search",
  currency: "USD",
  configuration: {
    customerId,
    timeZone: "PacificTimeUSCanadaTijuana",
    dailyBudgetMinor: "3001",
    adGroupName: "Explicit search group",
    bidMinor: "101",
    language: "English",
    network: "OwnedAndOperatedOnly",
    startDate: "2026-11-20",
    endDate: "2026-12-20",
    headlines: [
      "Find your next customer",
      "Explore our products",
      "Visit our website",
    ],
    descriptions: [
      "Find useful products for your business.",
      "Explore the range and learn more on our website.",
    ],
    finalUrl: "https://example.com/products",
    keywords: [{ text: "business products", matchType: "Exact" }],
    locationIds: ["190"],
  },
});
const wire = value =>
  JSON.stringify(value).replace(
    /"(DailyBudget|Amount)":"(\d+\.\d{2})"/g,
    '"$1":$2'
  );
const clone = value => JSON.parse(JSON.stringify(value));
const response = value =>
  new Response(wire(value), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
function fixture(options = {}) {
  const calls = [],
    intents = [],
    stores = new Map();
  let sequence = 9223372036854700000n;
  const account = {
    Id: accountId,
    ParentCustomerId: customerId,
    CurrencyCode: "USD",
    TimeZone: "PacificTimeUSCanadaTijuana",
    AccountLifeCycleStatus: "Active",
    ...options.account,
  };
  const descriptors = {
    Campaigns: { ids: "CampaignIds", parent: "AccountId" },
    AdGroups: { ids: "AdGroupIds", parent: "CampaignId" },
    Ads: { ids: "AdIds", parent: "AdGroupId" },
    Keywords: { ids: "KeywordIds", parent: "AdGroupId" },
    CampaignCriterions: { ids: "CampaignCriterionIds", parent: "CampaignId" },
  };
  const gateway = new ProviderGateway(async (url, init) => {
    const path = new URL(url).pathname.split("/v13/")[1],
      raw = String(init.body),
      body = JSON.parse(raw);
    calls.push({
      url,
      path,
      method: init.method,
      headers: new Headers(init.headers),
      raw,
      body,
    });
    const override = options.override?.({
      path,
      body,
      raw,
      method: init.method,
      stores,
    });
    if (override instanceof Response) return override;
    if (override) return response(override);
    if (path === "Account/Query") return response({ Account: account });
    const [endpoint, query] = path.split("/"),
      descriptor = descriptors[endpoint];
    assert(descriptor, `Unexpected Microsoft endpoint ${path}`);
    const store = stores.get(endpoint) ?? new Map();
    stores.set(endpoint, store);
    if (query === "QueryByIds") {
      const ids = body[descriptor.ids];
      return response({
        [endpoint]: ids.map(id => {
          const entity = store.get(id);
          return entity?.parent === body[descriptor.parent]
            ? clone(entity.value)
            : null;
        }),
        PartialErrors: [],
      });
    }
    assert.equal(query, undefined);
    const values = body[endpoint];
    assert.equal(values.length, 1);
    const value = clone(values[0]);
    const budget = raw.match(/"DailyBudget":(\d+\.\d{2})/),
      bid = raw.match(/"Amount":(\d+\.\d{2})/);
    if (budget) value.DailyBudget = budget[1];
    if (bid) value.CpcBid.Amount = bid[1];
    if (init.method === "PUT") {
      const current = store.get(value.Id);
      assert.equal(current?.parent, body[descriptor.parent]);
      Object.assign(current.value, value);
      return response({ PartialErrors: [] });
    }
    assert.equal(init.method, "POST");
    const id = (++sequence).toString();
    if (endpoint === "CampaignCriterions")
      Object.assign(value, { CampaignId: value.CampaignId, Status: "Active" });
    const parent =
      endpoint === "CampaignCriterions"
        ? value.CampaignId
        : body[descriptor.parent];
    store.set(id, { parent, value: { ...value, Id: id } });
    return response({
      [descriptor.ids]: [id],
      [endpoint === "CampaignCriterions"
        ? "NestedPartialErrors"
        : "PartialErrors"]: [],
    });
  });
  const publisher = new MicrosoftPublisher(gateway),
    send = async (intent, perform) => {
      intents.push(clone(intent));
      return perform();
    };
  return { publisher, calls, intents, stores, send };
}

test("Microsoft strictly validates an unknown envelope and derives exact nominal and conservative reservation money", () => {
  const { publisher, calls } = fixture(),
    draft = publisher.validate(input());
  assert.equal(draft.dailyBudgetMinor, "3001");
  assert.equal(draft.reservedBudgetMinor, "6002");
  assert.equal(draft.accountId, accountId);
  for (const patch of [
    { accountId: Number("9223372036854775001") },
    { name: "" },
    { currency: "usd" },
    { injected: true },
    { dailyBudgetMinor: "1" },
    { provider: "google_ads" },
  ])
    assert.throws(() => publisher.validate({ ...input(), ...patch }), {
      code: "INVALID_INPUT",
    });
  for (const patch of [
    { dailyBudgetMinor: "0" },
    { dailyBudgetMinor: "1.01" },
    { dailyBudgetMinor: "01" },
    { dailyBudgetMinor: 100 },
    { bidMinor: "9007199254740992" },
    { customerId: "9223372036854775808" },
    { injected: true },
    { headlines: ["A", "B"] },
    { headlines: ["A", "A", "C"] },
    { descriptions: ["Only one"] },
    { keywords: [{ text: "x", matchType: "Exact", Status: "Active" }] },
    { locationIds: [] },
    { locationIds: ["190", "190"] },
    { finalUrl: "https://user:secret@example.com" },
    { startDate: "2026-13-01" },
    { endDate: "2026-11-19" },
    { headlines: ["{keyword}", "B", "C"] },
  ])
    assert.throws(
      () =>
        publisher.validate({
          ...input(),
          configuration: { ...input().configuration, ...patch },
        }),
      { code: "INVALID_INPUT" }
    );
  for (const patch of [{ format: "display" }, { currency: "JPY" }])
    assert.throws(() => publisher.validate({ ...input(), ...patch }), {
      code: "CAPABILITY_NOT_SUPPORTED",
    });
  assert.equal(calls.length, 0);
});

test("Microsoft binds the observed account owner, currency and timezone before any write", async () => {
  for (const account of [
    { ParentCustomerId: accountId },
    { Id: "123" },
    { CurrencyCode: "EUR" },
    { TimeZone: "EasternTimeUSCanada" },
    { AccountLifeCycleStatus: "Inactive" },
  ]) {
    const f = fixture({ account }),
      draft = f.publisher.validate(input());
    await assert.rejects(f.publisher.publish(secret, draft, f.send), {
      code: "RESOURCE_NOT_VERIFIED",
    });
    assert.equal(f.intents.length, 0);
    assert.equal(f.calls.length, 1);
  }
  const f = fixture(),
    draft = f.publisher.validate(input());
  await assert.rejects(
    f.publisher.preflight({ ...secret, loginCustomerId: "123" }, draft),
    { code: "RESOURCE_NOT_VERIFIED" }
  );
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await f.publisher.preflight(secret, draft), {
    id: accountId,
    currency: "USD",
    timeZone: input().configuration.timeZone,
  });
  assert.equal(f.calls[0].body.AccountId, accountId);
});

test("Microsoft publishes paused Search RSA, keywords and presence targeting with exact int64 IDs and durable credential-free intents", async () => {
  const f = fixture(),
    draft = f.publisher.validate(input());
  const publication = await f.publisher.publish(secret, draft, f.send);
  assert.equal(publication.resources.length, 6);
  assert.match(publication.campaignId, /^92233720368547\d{5}$/);
  assert.equal(f.intents.length, 6);
  assert.equal(new Set(f.intents.map(i => i.key)).size, f.intents.length);
  assert(!JSON.stringify(f.intents).includes(secret.accessToken));
  assert(!JSON.stringify(f.intents).includes(secret.developerToken));
  assert(!JSON.stringify(f.intents).includes("Authorization"));
  for (const call of f.calls) {
    assert.equal(call.headers.get("CustomerId"), customerId);
    assert.equal(call.headers.get("CustomerAccountId"), accountId);
  }
  const writes = f.calls.filter(c => !c.path.includes("/"));
  assert.deepEqual(
    writes.map(c => c.path),
    [
      "Campaigns",
      "AdGroups",
      "CampaignCriterions",
      "CampaignCriterions",
      "Keywords",
      "Ads",
    ]
  );
  assert(writes[0].raw.includes('"DailyBudget":30.01'));
  assert(writes[1].raw.includes('"Amount":1.01'));
  assert.deepEqual(writes[0].body.Campaigns[0].BiddingScheme, {
    Type: "EnhancedCpc",
  });
  assert.equal(writes[0].body.Campaigns[0].CampaignType, "Search");
  assert.equal(writes[1].body.AdGroups[0].AdGroupType, "SearchStandard");
  for (const index of [0, 1, 4, 5])
    assert.equal(
      Object.values(writes[index].body).find(Array.isArray)[0].Status,
      "Paused"
    );
  assert.deepEqual(writes[3].body.CampaignCriterions[0].Criterion, {
    Type: "LocationIntentCriterion",
    IntentOption: "PeopleIn",
  });
  assert.equal(writes[5].body.Ads[0].Headlines[0].Asset.Type, "TextAsset");
  assert(
    publication.resources
      .filter(r => !r.kind.startsWith("location"))
      .every(r => r.configuredState === "paused")
  );
  assert(
    publication.resources
      .filter(r => r.kind.startsWith("location"))
      .every(r => r.configuredState === undefined)
  );
  assert.deepEqual(await f.publisher.observe(secret, draft, publication), {
    configuration: "paused",
    dailyBudgetMinor: "3001",
  });
});

test("Microsoft does not treat partial errors, malformed IDs or contradictory receipts as successful and never retries", async () => {
  for (const [payload, code] of [
    [
      {
        CampaignIds: [null],
        PartialErrors: [{ Index: 0, Message: "unfiltered sensitive detail" }],
      },
      "PROVIDER_REJECTED",
    ],
    [{ CampaignIds: [null], PartialErrors: [] }, "REMOTE_OUTCOME_UNKNOWN"],
    [
      { CampaignIds: ["9223372036854700001"], PartialErrors: [{ Index: 0 }] },
      "REMOTE_OUTCOME_UNKNOWN",
    ],
    [
      { CampaignIds: [9223372036854700000], PartialErrors: [] },
      "REMOTE_OUTCOME_UNKNOWN",
    ],
    [{ CampaignIds: ["1", "2"], PartialErrors: [] }, "REMOTE_OUTCOME_UNKNOWN"],
    [
      { CampaignIds: ["1"], PartialErrors: [{ Index: 1 }] },
      "REMOTE_OUTCOME_UNKNOWN",
    ],
  ]) {
    const f = fixture({
      override: c => (c.path === "Campaigns" ? payload : undefined),
    });
    await assert.rejects(
      f.publisher.publish(secret, f.publisher.validate(input()), f.send),
      error => {
        assert.equal(error.code, code);
        assert(!error.message.includes("sensitive"));
        return true;
      }
    );
    assert.equal(f.intents.length, 1);
    assert.equal(f.calls.filter(c => c.path === "Campaigns").length, 1);
  }
  const f = fixture({
    override: c =>
      c.path === "CampaignCriterions"
        ? {
            CampaignCriterionIds: ["12"],
            NestedPartialErrors: [{ Index: 0, BatchErrors: [{ Code: 1 }] }],
          }
        : undefined,
  });
  await assert.rejects(
    f.publisher.publish(secret, f.publisher.validate(input()), f.send),
    { code: "REMOTE_OUTCOME_UNKNOWN" }
  );
  assert.equal(f.intents.length, 3);
});

test("Microsoft controls observe actual configured state, pause campaign first, resume campaign last and use exact budget updates", async () => {
  const f = fixture(),
    draft = f.publisher.validate(input()),
    publication = await f.publisher.publish(secret, draft, f.send);
  let offset = f.calls.length;
  await f.publisher.control(secret, draft, publication, "resume", null, f.send);
  let updates = f.calls.slice(offset).filter(c => c.method === "PUT");
  assert.equal(updates.at(-1).path, "Campaigns");
  assert(
    updates.every(
      c => Object.values(c.body).find(Array.isArray)[0].Status === "Active"
    )
  );
  assert.deepEqual(await f.publisher.observe(secret, draft, publication), {
    configuration: "active",
    dailyBudgetMinor: "3001",
  });
  offset = f.calls.length;
  await f.publisher.control(secret, draft, publication, "pause", null, f.send);
  updates = f.calls.slice(offset).filter(c => c.method === "PUT");
  assert.equal(updates[0].path, "Campaigns");
  assert(
    updates.every(
      c => Object.values(c.body).find(Array.isArray)[0].Status === "Paused"
    )
  );
  await f.publisher.control(
    secret,
    draft,
    publication,
    "change_budget",
    "4207",
    f.send
  );
  assert(
    f.calls
      .findLast(c => c.method === "PUT")
      .raw.includes('"DailyBudget":42.07')
  );
  assert.deepEqual(await f.publisher.observe(secret, draft, publication), {
    configuration: "paused",
    dailyBudgetMinor: "4207",
  });
  const count = f.calls.length;
  await assert.rejects(
    f.publisher.metrics(secret, draft, publication, "2026-11-01", "2026-11-10"),
    { code: "CAPABILITY_NOT_SUPPORTED" }
  );
  assert.equal(f.calls.length, count);
});

test("Microsoft readback catches a provider that leaves a created campaign active", async () => {
  const f = fixture({
    override: c =>
      c.path === "Campaigns/QueryByIds"
        ? {
            Campaigns: [
              {
                Id: c.body.CampaignIds[0],
                Name: input().name,
                Status: "Active",
                CampaignType: "Search",
                BudgetType: "DailyBudgetStandard",
                DailyBudget: "30.01",
                TimeZone: input().configuration.timeZone,
              },
            ],
            PartialErrors: [],
          }
        : undefined,
  });
  await assert.rejects(
    f.publisher.publish(secret, f.publisher.validate(input()), f.send),
    { code: "REMOTE_OUTCOME_UNKNOWN" }
  );
  assert.equal(f.intents.length, 1);
});

test("Microsoft preserves an uncertain write when the subsequent verification read is rejected", async () => {
  const f = fixture({
    override: call =>
      call.path === "Campaigns/QueryByIds"
        ? new Response(JSON.stringify({ error: "invalid_grant" }), {
            status: 401,
          })
        : undefined,
  });
  await assert.rejects(
    f.publisher.publish(secret, f.publisher.validate(input()), f.send),
    { code: "REMOTE_OUTCOME_UNKNOWN", certainty: "unknown" }
  );
  assert.equal(f.intents.length, 1);
  assert.equal(f.calls.filter(call => call.path === "Campaigns").length, 1);
});

test("Microsoft reports the known ACK identity before a failed verification read", async () => {
  const f = fixture({
    override: call =>
      call.path === "Campaigns/QueryByIds"
        ? Response.json({ error: "forbidden" }, { status: 403 })
        : undefined,
  });
  const acknowledgements = [];
  const send = async (_intent, perform) =>
    perform(async receipt => acknowledgements.push(receipt));
  await assert.rejects(
    f.publisher.publish(secret, f.publisher.validate(input()), send),
    { code: "REMOTE_OUTCOME_UNKNOWN" }
  );
  assert.equal(acknowledgements.length, 1);
  assert.equal(acknowledgements[0].kind, "campaign");
  assert.equal(acknowledgements[0].configuredState, "unknown");
  assert.match(acknowledgements[0].externalId, /^\d+$/);
  assert.equal(f.calls.filter(call => call.path === "Campaigns").length, 1);
});
