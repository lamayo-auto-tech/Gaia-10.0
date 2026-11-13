import test from "node:test";
import assert from "node:assert/strict";
import { AmazonPublisher } from "../../server/dist/adapters/providers/amazon-publisher.js";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";

const profileId = "9223372036854775807";
const secret = {
  provider: "amazon_ads",
  region: "eu",
  accountId: profileId,
  clientId: "private-client",
  accessToken: "private-token",
};
const input = () => ({
  provider: "amazon_ads",
  format: "sponsored_products_manual",
  accountId: profileId,
  name: "Selected seller product",
  currency: "EUR",
  configuration: {
    region: "eu",
    startDate: "2027-01-01",
    endDate: "2027-01-31",
    dailyBudget: "10.29",
    adGroupName: "Selected product",
    defaultBid: "0.31",
    product: {
      sourceAdId: "800",
      asin: "B0986YK83J",
      sku: "seller-selected-sku",
    },
    keywords: [{ text: "soap bar", matchType: "EXACT", bid: "0.29" }],
  },
});
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
function fixture(options = {}) {
  const calls = [],
    intents = [],
    saved = new Map();
  const store = {
    campaigns: [],
    adGroups: [],
    keywords: [],
    productAds: [
      {
        adId: "800",
        campaignId: "801",
        adGroupId: "802",
        state: "ENABLED",
        asin: "B0986YK83J",
        sku: "seller-selected-sku",
      },
    ],
  };
  const definitions = {
    campaigns: ["campaignId", "campaign", "spCampaign"],
    adGroups: ["adGroupId", "adGroup", "spAdGroup"],
    productAds: ["adId", "productAd", "spProductAd"],
    keywords: ["keywordId", "keyword", "spKeyword"],
  };
  let sequence = 1000;
  const gateway = new ProviderGateway(async (url, init) => {
    const path = new URL(url).pathname,
      headers = new Headers(init.headers);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    const call = { url, path, method: init.method ?? "GET", body, headers };
    calls.push(call);
    assert.equal(new URL(url).hostname, "advertising-api-eu.amazon.com");
    assert.equal(headers.get("Authorization"), "Bearer private-token");
    assert.equal(
      headers.get("Amazon-Advertising-API-ClientId"),
      "private-client"
    );
    assert.equal(headers.get("Amazon-Ads-AccountId"), null);
    if (path === "/v2/profiles") {
      assert.equal(headers.get("Amazon-Advertising-API-Scope"), null);
      return json(
        options.profiles ?? [
          {
            profileId,
            currencyCode: "EUR",
            timezone: "Europe/Berlin",
            accountInfo: { type: "seller" },
          },
        ]
      );
    }
    assert.equal(headers.get("Amazon-Advertising-API-Scope"), profileId);
    const [, , resource, operation] = path.split("/");
    assert(resource in definitions);
    const [id, singular, media] = definitions[resource];
    assert.equal(headers.get("Accept"), `application/vnd.${media}.v3+json`);
    assert.equal(
      headers.get("Content-Type"),
      `application/vnd.${media}.v3+json`
    );
    if (operation === "list" && options.listFailure === resource)
      return json({}, 403);
    if (operation === "list")
      return json({
        [resource]: options.list?.(resource, store, call) ?? store[resource],
        totalResults: store[resource].length,
      });
    assert.equal(headers.get("Prefer"), "return=representation");
    assert.equal(body[resource].length, 1);
    const submitted = body[resource][0];
    let representation;
    if (init.method === "POST") {
      representation = { ...submitted, [id]: String(sequence++) };
      store[resource].push(representation);
    } else {
      assert.equal(init.method, "PUT");
      representation = store[resource].find(row => row[id] === submitted[id]);
      assert(representation);
      Object.assign(representation, submitted);
    }
    const item = {
      index: 0,
      [id]: representation[id],
      [singular]: globalThis.structuredClone(representation),
    };
    // The official ad-group success example omits state and campaign ownership.
    if (resource === "adGroups" && !options.fullAdGroups)
      item.adGroup = {
        adGroupId: representation.adGroupId,
        name: representation.name,
      };
    const response = { [resource]: { error: [], success: [item] } };
    return json(options.response?.(resource, response, call) ?? response, 207);
  });
  const publisher = new AmazonPublisher(gateway),
    draft = publisher.validate(input());
  const send = async (intent, write) => {
    intents.push(globalThis.structuredClone(intent));
    assert.match(intent.key, /^amazon_ads:[a-z_]+:[a-f0-9]{64}$/);
    const serialized = JSON.stringify(intent);
    for (const value of [
      "private-token",
      "private-client",
      "Authorization",
      "headers",
      "https:",
    ])
      assert(!serialized.includes(value));
    if (saved.has(intent.key)) return saved.get(intent.key);
    const receipt = await write();
    saved.set(intent.key, receipt);
    return receipt;
  };
  return { publisher, draft, calls, intents, saved, store, send };
}

test("Amazon validates a strict native envelope and exact currency decimals before transport", () => {
  const f = fixture();
  assert.equal(f.draft.dailyBudgetMinor, "1029");
  assert.equal(f.draft.configuration.defaultBid, "0.31");
  assert.equal(f.calls.length, 0);
  const raw = input();
  for (const change of [
    { dailyBudgetMinor: "1" },
    { provider: "google_ads" },
    { format: "unified_sp" },
    { accountId: Number(profileId) },
    { currency: "usd" },
    { name: "" },
    {
      configuration: { ...raw.configuration, endpoint: "https://example.com" },
    },
    { configuration: { ...raw.configuration, dailyBudget: 10.29 } },
    { configuration: { ...raw.configuration, dailyBudget: "1e2" } },
    { configuration: { ...raw.configuration, dailyBudget: "0.001" } },
    { configuration: { ...raw.configuration, dailyBudget: "0" } },
    {
      configuration: { ...raw.configuration, dailyBudget: "90071992547409.93" },
    },
    { configuration: { ...raw.configuration, startDate: "2027-02-29" } },
    { configuration: { ...raw.configuration, endDate: "2026-12-31" } },
    {
      configuration: { ...raw.configuration, product: { asin: "B0986YK83J" } },
    },
    { configuration: { ...raw.configuration, keywords: [] } },
    {
      configuration: {
        ...raw.configuration,
        keywords: [
          raw.configuration.keywords[0],
          raw.configuration.keywords[0],
        ],
      },
    },
    {
      configuration: {
        ...raw.configuration,
        keywords: [
          { text: "soap", matchType: "EXACT", bid: "0.20", state: "ENABLED" },
        ],
      },
    },
  ])
    assert.throws(() => f.publisher.validate({ ...raw, ...change }), {
      code: "INVALID_INPUT",
    });
  const yen = input();
  yen.currency = "JPY";
  yen.configuration.dailyBudget = "101";
  yen.configuration.defaultBid = "2";
  yen.configuration.keywords[0].bid = "2";
  assert.equal(f.publisher.validate(yen).dailyBudgetMinor, "101");
  yen.configuration.dailyBudget = "101.01";
  assert.throws(() => f.publisher.validate(yen), { code: "INVALID_INPUT" });
});

test("Amazon preflight binds the regional profile, currency and actually selected ASIN/SKU", async () => {
  const f = fixture();
  assert.deepEqual(await f.publisher.preflight(secret, f.draft), {
    id: profileId,
    currency: "EUR",
    timeZone: "Europe/Berlin",
  });
  assert(
    f.calls.every(call => call.method === "GET" || call.path.endsWith("/list"))
  );
  for (const update of [
    { region: "na" },
    { accountId: "2" },
    { provider: "pinterest_ads" },
  ]) {
    const count = f.calls.length;
    await assert.rejects(
      f.publisher.preflight({ ...secret, ...update }, f.draft),
      { code: "RESOURCE_NOT_VERIFIED" }
    );
    assert.equal(f.calls.length, count);
  }
  for (const profile of [
    {
      profileId: Number(profileId),
      currencyCode: "EUR",
      timezone: "Europe/Berlin",
      accountInfo: { type: "seller" },
    },
    {
      profileId,
      currencyCode: "USD",
      timezone: "Europe/Berlin",
      accountInfo: { type: "seller" },
    },
    {
      profileId,
      currencyCode: "EUR",
      timezone: "invented/timezone",
      accountInfo: { type: "seller" },
    },
    {
      profileId,
      currencyCode: "EUR",
      timezone: "Europe/Berlin",
      accountInfo: { type: "vendor" },
    },
  ]) {
    const wrong = fixture({ profiles: [profile] });
    await assert.rejects(wrong.publisher.preflight(secret, wrong.draft), {
      code: "RESOURCE_NOT_VERIFIED",
    });
  }
  for (const update of [
    { sku: "other-sku" },
    { asin: "B087TKYT4X" },
    { state: "ARCHIVED" },
  ]) {
    const wrong = fixture();
    Object.assign(wrong.store.productAds[0], update);
    await assert.rejects(
      wrong.publisher.publish(secret, wrong.draft, wrong.send),
      { code: "RESOURCE_NOT_VERIFIED" }
    );
    assert.equal(wrong.intents.length, 0);
  }
});

test("Amazon publishes the entire real-product hierarchy paused through deterministic safe intents", async () => {
  const f = fixture();
  const publication = await f.publisher.publish(secret, f.draft, f.send);
  assert.equal(publication.campaignId, "1000");
  assert.deepEqual(
    publication.resources.map(row => [row.kind, row.configuredState]),
    [
      ["campaign", "paused"],
      ["ad_group", "paused"],
      ["product_ad", "paused"],
      ["keyword", "paused"],
    ]
  );
  assert.equal(publication.resources[1].parentId, publication.campaignId);
  assert.equal(
    publication.resources[2].parentId,
    publication.resources[1].externalId
  );
  const writes = f.calls.filter(
    call => !call.path.endsWith("/list") && call.method !== "GET"
  );
  assert.equal(writes.length, 4);
  assert(
    writes.every(call => Object.values(call.body)[0][0].state === "PAUSED")
  );
  assert.equal(writes[0].body.campaigns[0].budget.budget, 10.29);
  assert.equal(writes[2].body.productAds[0].sku, "seller-selected-sku");
  assert.equal(writes[2].body.productAds[0].asin, "B0986YK83J");
  assert.equal(writes[3].body.keywords[0].bid, 0.29);
  assert(f.calls.some(call => call.path === "/sp/adGroups/list"));
  const firstKeys = f.intents.map(intent => intent.key),
    before = f.calls.length;
  assert.deepEqual(
    await f.publisher.publish(secret, f.draft, f.send),
    publication
  );
  assert.deepEqual(
    f.intents.slice(4).map(intent => intent.key),
    firstKeys
  );
  assert.equal(
    f.calls.length,
    before + 2,
    "replayed receipts perform only read preflight, never repeat writes"
  );
});

test("Amazon vendor publication preserves the selected ASIN without fabricating a seller SKU", async () => {
  const f = fixture({
    profiles: [
      {
        profileId,
        currencyCode: "EUR",
        timezone: "Europe/Berlin",
        accountInfo: { type: "vendor" },
      },
    ],
  });
  const selected = input();
  delete selected.configuration.product.sku;
  delete f.store.productAds[0].sku;
  const draft = f.publisher.validate(selected);
  const publication = await f.publisher.publish(secret, draft, f.send);
  assert.equal(publication.resources.length, 4);
  const ad = f.calls.find(
    call => call.path === "/sp/productAds" && call.method === "POST"
  ).body.productAds[0];
  assert.equal(ad.asin, "B0986YK83J");
  assert.equal(Object.hasOwn(ad, "sku"), false);
});

test("Amazon indexed batch and configured-state contradictions stay uncertain and stop dependency creation", async () => {
  const changes = [
    batch => {
      batch.success[0].index = 1;
    },
    batch => {
      batch.success.push(batch.success[0]);
    },
    batch => {
      batch.error.push({
        index: 0,
        errors: [{ errorType: "INVALID_ARGUMENT" }],
      });
    },
    batch => {
      delete batch.error;
    },
    batch => {
      delete batch.success[0].campaign;
    },
    batch => {
      batch.success[0].campaign.state = "ENABLED";
    },
    batch => {
      batch.success[0].campaign.campaignId = "5";
    },
    batch => {
      batch.success[0].campaign.budget.budget = 10.3;
    },
    batch => {
      batch.success[0].campaign.targetingType = "AUTO";
    },
  ];
  for (const change of changes) {
    const f = fixture({
      response(resource, response) {
        if (resource === "campaigns") change(response.campaigns);
        return response;
      },
    });
    await assert.rejects(f.publisher.publish(secret, f.draft, f.send), {
      code: "REMOTE_OUTCOME_UNKNOWN",
      certainty: "unknown",
    });
    assert.equal(f.intents.length, 1);
  }
  for (const resource of ["adGroups", "productAds", "keywords"]) {
    const f = fixture({
      fullAdGroups: true,
      response(type, response) {
        if (type === resource) {
          const singular = {
            adGroups: "adGroup",
            productAds: "productAd",
            keywords: "keyword",
          }[type];
          response[type].success[0][singular].campaignId = "999";
        }
        return response;
      },
    });
    await assert.rejects(f.publisher.publish(secret, f.draft, f.send), {
      code: "REMOTE_OUTCOME_UNKNOWN",
    });
    assert.equal(
      f.intents.length,
      { adGroups: 2, productAds: 3, keywords: 4 }[resource]
    );
  }
});

test("Amazon refuses unconfirmed ad-group state even when the indexed write succeeds", async () => {
  const f = fixture({
    list(resource, store) {
      return resource === "adGroups"
        ? store.adGroups.map(row => ({ ...row, state: "ENABLED" }))
        : store[resource];
    },
  });
  await assert.rejects(f.publisher.publish(secret, f.draft, f.send), {
    code: "REMOTE_OUTCOME_UNKNOWN",
  });
  assert.equal(f.intents.length, 2);
  const rejectedRead = fixture({ listFailure: "adGroups" });
  await assert.rejects(
    rejectedRead.publisher.publish(
      secret,
      rejectedRead.draft,
      rejectedRead.send
    ),
    {
      code: "REMOTE_OUTCOME_UNKNOWN",
      certainty: "unknown",
    }
  );
  assert.equal(rejectedRead.intents.length, 2);
});

test("Amazon observes campaign budget and enables children before the paused campaign", async () => {
  const f = fixture(),
    publication = await f.publisher.publish(secret, f.draft, f.send);
  assert.deepEqual(await f.publisher.observe(secret, f.draft, publication), {
    configuration: "paused",
    dailyBudgetMinor: "1029",
  });
  const start = f.calls.length;
  await f.publisher.control(
    secret,
    f.draft,
    publication,
    "resume",
    null,
    f.send
  );
  const updates = f.calls.slice(start).filter(call => call.method === "PUT");
  assert.deepEqual(
    updates.map(call => call.path),
    ["/sp/keywords", "/sp/productAds", "/sp/adGroups", "/sp/campaigns"]
  );
  assert(
    updates.every(call => Object.values(call.body)[0][0].state === "ENABLED")
  );
  assert.deepEqual(await f.publisher.observe(secret, f.draft, publication), {
    configuration: "active",
    dailyBudgetMinor: "1029",
  });
  f.store.keywords[0].state = "PAUSED";
  assert.equal(
    (await f.publisher.observe(secret, f.draft, publication)).configuration,
    "unknown"
  );
  await assert.rejects(
    f.publisher.control(secret, f.draft, publication, "resume", null, f.send),
    { code: "RESOURCE_NOT_VERIFIED" }
  );
  await f.publisher.control(
    secret,
    f.draft,
    publication,
    "pause",
    null,
    f.send
  );
  assert.equal(
    (await f.publisher.observe(secret, f.draft, publication)).configuration,
    "paused"
  );
  await f.publisher.control(
    secret,
    f.draft,
    publication,
    "change_budget",
    "1031",
    f.send
  );
  assert.equal(
    (await f.publisher.observe(secret, f.draft, publication)).dailyBudgetMinor,
    "1031"
  );
  assert.equal(f.store.campaigns[0].budget.budget, 10.31);
  await assert.rejects(
    f.publisher.control(
      secret,
      f.draft,
      publication,
      "change_budget",
      "1.1",
      f.send
    ),
    { code: "INVALID_INPUT" }
  );
});

test("Amazon missing observations and unsupported reports never invent state or zero metrics", async () => {
  const f = fixture(),
    publication = await f.publisher.publish(secret, f.draft, f.send);
  f.store.campaigns.length = 0;
  assert.deepEqual(await f.publisher.observe(secret, f.draft, publication), {
    configuration: "unknown",
    dailyBudgetMinor: null,
  });
  const count = f.calls.length;
  await assert.rejects(
    f.publisher.metrics(
      secret,
      f.draft,
      publication,
      "2027-01-01",
      "2027-01-02"
    ),
    { code: "CAPABILITY_NOT_SUPPORTED" }
  );
  assert.equal(f.calls.length, count);
  const forged = {
    ...publication,
    resources: publication.resources.map((row, i) =>
      i === 2 ? { ...row, parentId: "5" } : row
    ),
  };
  await assert.rejects(f.publisher.observe(secret, f.draft, forged), {
    code: "INVALID_INPUT",
  });
});

test("Amazon reports the known ad-group ACK before a rejected confirmation read", async () => {
  const f = fixture({ listFailure: "adGroups" }),
    acknowledgements = [];
  const send = async (_intent, perform) =>
    perform(async receipt => acknowledgements.push(receipt));
  await assert.rejects(f.publisher.publish(secret, f.draft, send), {
    code: "REMOTE_OUTCOME_UNKNOWN",
  });
  assert.equal(acknowledgements.length, 2);
  assert.equal(acknowledgements[1].kind, "ad_group");
  assert.equal(acknowledgements[1].configuredState, "unknown");
  assert.ok(acknowledgements[1].externalId);
  assert.equal(acknowledgements[1].parentId, acknowledgements[0].externalId);
});
