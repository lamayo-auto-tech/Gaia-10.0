import assert from "node:assert/strict";
import test from "node:test";
import { PinterestPublisher } from "../../server/dist/adapters/providers/pinterest-publisher.js";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";

const accountId = "987654321012345678";
const campaignId = "887654321012345678";
const groupId = "787654321012345678";
const adId = "687654321012345678";
const pinId = "587654321012345678";
const secret = {
  provider: "pinterest_ads",
  accountId,
  accessToken: "test-pinterest-vault-token",
};
const input = () => ({
  provider: "pinterest_ads",
  format: "CONSIDERATION",
  accountId,
  name: "Existing Pin consideration",
  currency: "BRL",
  configuration: {
    groupName: "Selected locations",
    adName: "Existing Pin",
    pinId,
    locationCodes: ["BR"],
    dailyBudgetMicros: "123450000",
    bidMicros: "250000",
    startTime: 1_800_000_000,
    endTime: 1_800_086_400,
  },
});
function fixture(options = {}) {
  const requests = [],
    intents = [];
  let insideSend = false,
    writeCount = 0;
  const campaign = {
    id: campaignId,
    ad_account_id: accountId,
    status: "PAUSED",
    objective_type: "CONSIDERATION",
    is_campaign_budget_optimization: false,
  };
  const group = {
    id: groupId,
    ad_account_id: accountId,
    campaign_id: campaignId,
    status: "PAUSED",
    budget_type: "DAILY",
    budget_in_micro_currency: 123450000,
    bid_in_micro_currency: 250000,
    billable_event: "CLICKTHROUGH",
    bid_strategy_type: "MAX_BID",
  };
  const ad = {
    id: adId,
    ad_account_id: accountId,
    campaign_id: campaignId,
    ad_group_id: groupId,
    pin_id: pinId,
    creative_type: "REGULAR",
    status: "PAUSED",
  };
  const resources = { campaigns: campaign, ad_groups: group, ads: ad };
  const publisher = new PinterestPublisher(
    new ProviderGateway(async (raw, init = {}) => {
      const url = new URL(raw),
        method = init.method ?? "GET";
      assert.equal(url.origin, "https://api.pinterest.com");
      assert.equal(
        new Headers(init.headers).get("Authorization"),
        "Bearer " + secret.accessToken
      );
      assert.equal(new Headers(init.headers).has("Idempotency-Key"), false);
      const body = init.body ? JSON.parse(init.body) : undefined;
      requests.push({ url, method, body });
      const response = value =>
        new Response(JSON.stringify(value), { status: 200 });
      if (method !== "GET") {
        assert.equal(
          insideSend,
          true,
          "every provider write must occur in NativeSend"
        );
        writeCount += 1;
        if (options.writeFailure === writeCount)
          throw new Error("controlled connection loss");
        const kind = url.pathname.split("/").at(-1),
          resource = resources[kind];
        assert.ok(resource, "only documented write collections are used");
        assert.equal(body.length, 1);
        if (method === "PATCH") {
          assert.equal(body[0].id, resource.id);
          Object.assign(resource, body[0]);
        }
        const result = {
          items: [
            {
              data: { ...resource },
              ...(kind === "ads" ? {} : { exceptions: [] }),
            },
          ],
        };
        return response(
          options.receipt ? options.receipt(result, writeCount) : result
        );
      }
      if (url.pathname === `/v5/ad_accounts/${accountId}`)
        return response({
          id: accountId,
          currency: options.currency ?? "BRL",
          time_zone: "America/Sao_Paulo",
        });
      if (url.pathname === `/v5/pins/${pinId}`) {
        assert.equal(url.searchParams.get("ad_account_id"), accountId);
        return response({
          id: pinId,
          is_owner: options.isOwner ?? true,
          is_standard: true,
          creative_type: "REGULAR",
        });
      }
      if (url.pathname === "/v5/resources/targeting/LOCATION") {
        assert.equal(url.searchParams.get("ad_account_id"), accountId);
        return response(options.locations ?? [{ BR: "Brazil" }]);
      }
      if (url.pathname.endsWith("/campaigns/analytics")) {
        assert.equal(url.searchParams.get("granularity"), "TOTAL");
        assert.equal(url.searchParams.get("campaign_ids"), campaignId);
        assert.equal(url.searchParams.has("reporting_timezone"), false);
        return response(
          options.metrics ?? [
            {
              CAMPAIGN_ID: campaignId,
              TOTAL_IMPRESSION: "9007199254740993",
              TOTAL_CLICKTHROUGH: 23,
              SPEND_IN_MICRO_DOLLAR: "1000001",
            },
          ]
        );
      }
      for (const [kind, resource] of Object.entries(resources)) {
        if (
          url.pathname === `/v5/ad_accounts/${accountId}/${kind}/${resource.id}`
        )
          return response(
            options.readback
              ? options.readback(kind, { ...resource })
              : resource
          );
      }
      assert.fail("unexpected controlled transport request: " + url.pathname);
    })
  );
  const send = async (intent, callback) => {
    assert.equal(JSON.stringify(intent).includes(secret.accessToken), false);
    assert.match(intent.key, /^pinterest:[a-z_:0-9]+:[a-f0-9]{64}$/);
    assert.equal(
      intent.request.method === "POST" || intent.request.method === "PATCH",
      true
    );
    intents.push(structuredClone(intent));
    insideSend = true;
    try {
      return await callback();
    } finally {
      insideSend = false;
    }
  };
  return {
    publisher,
    requests,
    intents,
    send,
    campaign,
    group,
    ad,
    writes: () => writeCount,
  };
}
const rejectsCode = (promise, code) =>
  assert.rejects(promise, error => error.code === code);

test("Pinterest validates the strict native envelope and exact currency reservation", () => {
  const { publisher } = fixture();
  const draft = publisher.validate(input());
  assert.equal(draft.dailyBudgetMinor, "12345");
  assert.equal(draft.accountId, accountId);
  for (const mutate of [
    x => (x.configuration.dailyBudgetMicros = "123450001"),
    x => (x.configuration.dailyBudgetMicros = "9007199254740992"),
    x => (x.configuration.bidMicros = 250000),
    x => (x.configuration.locationCodes = ["BR", "BR"]),
    x => (x.configuration.locationCodes = ["Brazil"]),
    x => (x.configuration.status = "ACTIVE"),
    x => (x.configuration.endTime = x.configuration.startTime),
    x => (x.currency = "JPY"),
    x => (x.currency = "USD "),
    x => (x.accountId = Number(accountId)),
    x => (x.accountId = "1234567890123456789"),
    x => (x.provider = "meta"),
    x => (x.format = "TRAFFIC"),
    x => (x.dailyBudgetMinor = "12345"),
    x => (x.accessToken = "arbitrary"),
  ]) {
    const invalid = input();
    mutate(invalid);
    assert.throws(
      () => publisher.validate(invalid),
      error => error.code === "INVALID_INPUT"
    );
  }
});

test("Pinterest preflight verifies selected account, owned existing Pin and provider targeting codes", async () => {
  const f = fixture(),
    draft = f.publisher.validate(input());
  assert.deepEqual(await f.publisher.preflight(secret, draft), {
    id: accountId,
    currency: "BRL",
    timeZone: "America/Sao_Paulo",
  });
  assert.equal(f.writes(), 0);
  for (const options of [
    { currency: "USD" },
    { isOwner: false },
    { locations: [{ US: "United States" }] },
    { locations: [{}] },
  ]) {
    const blocked = fixture(options);
    await rejectsCode(
      blocked.publisher.publish(
        secret,
        blocked.publisher.validate(input()),
        blocked.send
      ),
      "RESOURCE_NOT_VERIFIED"
    );
    assert.equal(blocked.writes(), 0);
  }
  await rejectsCode(
    f.publisher.preflight({ ...secret, accountId: "1" }, draft),
    "RESOURCE_NOT_VERIFIED"
  );
  assert.equal(f.requests.length, 3);
});

test("Pinterest pause preflight retains account verification when the original Pin is unavailable", async () => {
  const f = fixture({ isOwner: false, locations: [] });
  const draft = f.publisher.validate(input());
  assert.deepEqual(await f.publisher.preflight(secret, draft, "pause"), {
    id: accountId,
    currency: "BRL",
    timeZone: "America/Sao_Paulo",
  });
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].url.pathname, `/v5/ad_accounts/${accountId}`);
  assert.equal(f.writes(), 0);
  await rejectsCode(
    f.publisher.preflight(secret, draft, "resume"),
    "RESOURCE_NOT_VERIFIED"
  );
  const mismatched = fixture({ currency: "USD" });
  await rejectsCode(
    mismatched.publisher.preflight(secret, draft, "pause"),
    "RESOURCE_NOT_VERIFIED"
  );
});

test("Pinterest publishes a complete paused hierarchy through deterministic durable intents", async () => {
  const f = fixture(),
    draft = f.publisher.validate(input());
  const publication = await f.publisher.publish(secret, draft, f.send);
  assert.deepEqual(publication, {
    campaignId,
    resources: [
      { kind: "campaign", externalId: campaignId, configuredState: "paused" },
      {
        kind: "ad_group",
        externalId: groupId,
        parentId: campaignId,
        configuredState: "paused",
      },
      {
        kind: "ad",
        externalId: adId,
        parentId: groupId,
        configuredState: "paused",
      },
    ],
  });
  const writes = f.requests.filter(request => request.method === "POST");
  assert.equal(writes.length, 3);
  assert.equal(
    writes.every(request => request.body[0].status === "PAUSED"),
    true
  );
  assert.equal(writes[0].body[0].is_campaign_budget_optimization, false);
  assert.equal(writes[1].body[0].campaign_id, campaignId);
  assert.equal(writes[1].body[0].budget_in_micro_currency, 123450000);
  assert.equal(writes[1].body[0].bid_in_micro_currency, 250000);
  assert.deepEqual(writes[1].body[0].targeting_spec, { LOCATION: ["BR"] });
  assert.equal(writes[2].body[0].pin_id, pinId);
  const second = fixture();
  await second.publisher.publish(
    secret,
    second.publisher.validate(input()),
    second.send
  );
  assert.deepEqual(second.intents, f.intents);
});

test("Pinterest stops without retry after ambiguous batch items and transport loss", async () => {
  for (const receipt of [
    result => ({ items: [...result.items, ...result.items] }),
    result => ({ items: [{ ...result.items[0], exceptions: [{ code: 1 }] }] }),
    result => ({
      items: [{ data: { ...result.items[0].data, ad_account_id: "1" } }],
    }),
    result => ({
      items: [{ data: { ...result.items[0].data, status: "ACTIVE" } }],
    }),
    result => ({
      items: [{ data: { ...result.items[0].data, id: Number(campaignId) } }],
    }),
  ]) {
    const f = fixture({ receipt });
    await rejectsCode(
      f.publisher.publish(secret, f.publisher.validate(input()), f.send),
      "REMOTE_OUTCOME_UNKNOWN"
    );
    assert.equal(f.writes(), 1);
  }
  const f = fixture({ writeFailure: 2 });
  await rejectsCode(
    f.publisher.publish(secret, f.publisher.validate(input()), f.send),
    "PROVIDER_UNAVAILABLE"
  );
  assert.equal(f.writes(), 2);
  assert.equal(f.intents.length, 2);
});

test("Pinterest controls explicit IDs, activates children first and reads exact budget", async () => {
  const f = fixture(),
    draft = f.publisher.validate(input());
  const publication = await f.publisher.publish(secret, draft, f.send);
  await f.publisher.control(secret, draft, publication, "resume", null, f.send);
  const resumed = f.requests.filter(request => request.method === "PATCH");
  assert.deepEqual(
    resumed.map(request => request.url.pathname.split("/").at(-1)),
    ["ads", "ad_groups", "campaigns"]
  );
  assert.equal(
    resumed.every(request => request.body[0].status === "ACTIVE"),
    true
  );
  assert.deepEqual(await f.publisher.observe(secret, draft, publication), {
    configuration: "active",
    dailyBudgetMinor: "12345",
  });
  await f.publisher.control(
    secret,
    draft,
    publication,
    "change_budget",
    "67890",
    f.send
  );
  assert.deepEqual(await f.publisher.observe(secret, draft, publication), {
    configuration: "active",
    dailyBudgetMinor: "67890",
  });
  await f.publisher.control(secret, draft, publication, "pause", null, f.send);
  assert.deepEqual(
    f.requests
      .filter(request => request.method === "PATCH")
      .slice(-3)
      .map(request => request.url.pathname.split("/").at(-1)),
    ["campaigns", "ad_groups", "ads"]
  );
  assert.deepEqual(await f.publisher.observe(secret, draft, publication), {
    configuration: "paused",
    dailyBudgetMinor: "67890",
  });
  const count = f.writes();
  await rejectsCode(
    f.publisher.control(
      secret,
      draft,
      publication,
      "change_budget",
      "1.2",
      f.send
    ),
    "INVALID_INPUT"
  );
  await rejectsCode(
    f.publisher.control(
      secret,
      draft,
      { ...publication, campaignId: "1" },
      "resume",
      null,
      f.send
    ),
    "INVALID_INPUT"
  );
  assert.equal(f.writes(), count);
});

test("Pinterest rejects foreign parents before control and ambiguous update receipts", async () => {
  const f = fixture({
    readback: (kind, resource) =>
      kind === "ad_groups" ? { ...resource, campaign_id: "1" } : resource,
  });
  const draft = f.publisher.validate(input()),
    publication = await f.publisher.publish(secret, draft, f.send);
  await rejectsCode(
    f.publisher.control(
      secret,
      draft,
      publication,
      "change_budget",
      "1",
      f.send
    ),
    "RESOURCE_NOT_VERIFIED"
  );
  assert.equal(f.writes(), 3);
  const g = fixture({
    receipt: (result, count) =>
      count === 4
        ? {
            items: [
              {
                data: { ...result.items[0].data, budget_in_micro_currency: 1 },
              },
            ],
          }
        : result,
  });
  const gd = g.publisher.validate(input()),
    gp = await g.publisher.publish(secret, gd, g.send);
  await rejectsCode(
    g.publisher.control(secret, gd, gp, "change_budget", "1", g.send),
    "REMOTE_OUTCOME_UNKNOWN"
  );
  assert.equal(g.writes(), 4);
});

test("Pinterest refuses resume when remote budget drift exceeds the approved draft", async () => {
  const f = fixture(),
    draft = f.publisher.validate(input());
  const publication = await f.publisher.publish(secret, draft, f.send);
  f.group.budget_in_micro_currency = 200000000;
  await rejectsCode(
    f.publisher.control(secret, draft, publication, "resume", null, f.send),
    "RESOURCE_NOT_VERIFIED"
  );
  assert.equal(f.writes(), 3);
});

test("Pinterest analytics preserves integer micros and reports UTC with unconfirmed finality", async () => {
  const f = fixture(),
    draft = f.publisher.validate(input()),
    publication = await f.publisher.publish(secret, draft, f.send);
  const to = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  assert.deepEqual(
    await f.publisher.metrics(secret, draft, publication, to, to),
    {
      impressions: "9007199254740993",
      clicks: "23",
      costMicros: "1000001",
      currency: "BRL",
      timeZone: "UTC",
      complete: false,
    }
  );
  for (const metrics of [
    [],
    [{ CAMPAIGN_ID: campaignId }],
    [
      {
        CAMPAIGN_ID: "1",
        TOTAL_IMPRESSION: 1,
        TOTAL_CLICKTHROUGH: 1,
        SPEND_IN_MICRO_DOLLAR: 1,
      },
    ],
    [
      {
        CAMPAIGN_ID: campaignId,
        TOTAL_IMPRESSION: 1,
        TOTAL_CLICKTHROUGH: 1,
        SPEND_IN_MICRO_DOLLAR: 0.1,
      },
    ],
  ]) {
    const invalid = fixture({ metrics }),
      d = invalid.publisher.validate(input()),
      p = await invalid.publisher.publish(secret, d, invalid.send);
    await rejectsCode(
      invalid.publisher.metrics(secret, d, p, to, to),
      "PROVIDER_UNAVAILABLE"
    );
  }
  await rejectsCode(
    f.publisher.metrics(secret, draft, publication, "2026-02-30", to),
    "INVALID_INPUT"
  );
});
