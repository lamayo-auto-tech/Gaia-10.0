import test from "node:test";
import assert from "node:assert/strict";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import {
  TikTokPublisher,
  tiktokPublisherContract,
} from "../../server/dist/adapters/providers/tiktok-publisher.js";

const secret = {
  provider: "tiktok_ads",
  accountId: "9223372036854775807",
  accessToken: "test-token-not-for-intent",
};
const input = () => ({
  provider: "tiktok_ads",
  format: "smart_plus_web_conversions",
  accountId: secret.accountId,
  name: "Website conversions",
  currency: "USD",
  configuration: {
    campaignRequestId: "9223372036854775806",
    groupRequestId: "9223372036854775805",
    budgetPeriod: "lifetime",
    nativeBudgetDecimal: "123456789012.123456",
    timeZone: "America/New_York",
    groupName: "Website group",
    adName: "Website video",
    scheduleStartTime: "2026-12-01 00:00:00",
    scheduleEndTime: "2026-12-31 23:59:59",
    pixelId: "123",
    locationIds: ["456"],
    identityId: "identity-from-account",
    identityType: "CUSTOMIZED_USER",
    videoId: "v09044-real-provider-asset",
    adText: "Browse our collection",
    landingPageUrl: "https://example.com/collection",
    callToAction: "SHOP_NOW",
    specialIndustries: [],
  },
});
const publication = () => ({
  campaignId: "101",
  resources: [
    { kind: "campaign", externalId: "101", configuredState: "paused" },
    {
      kind: "adgroup",
      externalId: "102",
      parentId: "101",
      configuredState: "paused",
    },
    {
      kind: "ad",
      externalId: "103",
      parentId: "102",
      configuredState: "paused",
    },
  ],
});
const reply = data =>
  new Response(JSON.stringify({ code: 0, data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
function harness(responder) {
  const calls = [];
  const publisher = new TikTokPublisher(
    new ProviderGateway(async (url, init) => {
      const parsed = new URL(url);
      assert.equal(parsed.hostname, "business-api.tiktok.com");
      assert.equal(init.headers["Access-Token"], secret.accessToken);
      assert.equal(parsed.searchParams.has("Access-Token"), false);
      calls.push({ url: parsed, init });
      return responder(parsed, init, calls.length);
    })
  );
  return { publisher, calls };
}
function hierarchyResponder(initialState = "DISABLE") {
  const states = {
    campaign: initialState,
    adgroup: initialState,
    ad: initialState,
  };
  return (url, init) => {
    const kind = url.pathname.split("/")[4];
    const idField = kind === "ad" ? "smart_plus_ad_id" : `${kind}_id`;
    const id = { campaign: "101", adgroup: "102", ad: "103" }[kind];
    const row = {
      advertiser_id: secret.accountId,
      [idField]: id,
      operation_status: states[kind],
      ...(kind !== "campaign" ? { campaign_id: "101" } : {}),
      ...(kind === "ad" ? { adgroup_id: "102" } : {}),
      budget: "123456789012.123456",
      budget_mode: "BUDGET_MODE_TOTAL",
    };
    if (init.method === "GET") {
      assert.deepEqual(JSON.parse(url.searchParams.get("filtering")), {
        [`${idField}s`]: [id],
      });
      return reply({ list: [row] });
    }
    const body = JSON.parse(init.body);
    assert.equal(body.advertiser_id, secret.accountId);
    assert.equal(body.operation_status, "DISABLE");
    assert.deepEqual(body[`${idField}s`], [id]);
    states[kind] = body.operation_status;
    return kind === "ad"
      ? reply({ smart_plus_ad_ids: [id], status: "DISABLE" })
      : reply({
          [`${kind}_list`]: [{ [idField]: id, status: "DISABLE" }],
          error_list: [],
        });
  };
}

test("TikTok derives an exact conservative reservation for the whole lifetime budget", () => {
  const { publisher, calls } = harness(() =>
    assert.fail("validation cannot call transport")
  );
  const original = input();
  const draft = publisher.validate(original);
  assert.equal(draft.dailyBudgetMinor, "12345678901213");
  assert.equal(draft.configuration.budgetPeriod, "lifetime");
  assert.equal(
    original.configuration.nativeBudgetDecimal,
    "123456789012.123456"
  );
  draft.configuration.locationIds.push("999");
  assert.deepEqual(original.configuration.locationIds, ["456"]);
  for (const [currency, amount, expected] of [
    ["JPY", "123.000001", "124"],
    ["USD", "0.000001", "1"],
    ["BRL", "123.45", "12345"],
  ]) {
    const value = input();
    value.currency = currency;
    value.configuration.nativeBudgetDecimal = amount;
    assert.equal(publisher.validate(value).dailyBudgetMinor, expected);
  }
  assert.equal(calls.length, 0);
});

test("TikTok rejects unknown/inherited fields, numeric IDs, UUID request IDs, unsupported objectives and nonnative assets", () => {
  const { publisher } = harness(() =>
    assert.fail("invalid input cannot call transport")
  );
  for (const mutate of [
    value => {
      value.dailyBudgetMinor = "1";
    },
    value => {
      value.configuration.accessToken = "secret";
    },
    value => {
      value.configuration.objective = "TRAFFIC";
    },
    value => {
      value.accountId = Number("9223372036854775807");
    },
    value => {
      value.configuration.campaignRequestId =
        "4e2c2d79-e09e-4b64-9337-e466f5ade14e";
    },
    value => {
      value.configuration.groupRequestId =
        value.configuration.campaignRequestId;
    },
    value => {
      value.configuration.groupRequestId = "9223372036854775808";
    },
    value => {
      value.configuration.groupRequestId = "00123";
    },
    value => {
      value.configuration.nativeBudgetDecimal = "1e6";
    },
    value => {
      value.configuration.nativeBudgetDecimal = "0";
    },
    value => {
      value.configuration.budgetPeriod = "daily";
    },
    value => {
      value.configuration.scheduleEndTime = "2026-02-30 12:00:00";
    },
    value => {
      value.configuration.scheduleEndTime =
        value.configuration.scheduleStartTime;
    },
    value => {
      value.configuration.locationIds = ["456", "456"];
    },
    value => {
      value.configuration.locationIds.length = 2;
    },
    value => {
      value.configuration.pixelId = 123;
    },
    value => {
      value.configuration.identityType = "BC_SELF_TT";
    },
    value => {
      value.configuration.videoId = { png: "pretend-video" };
    },
    value => {
      value.configuration.landingPageUrl = "https://user:password@example.com";
    },
    value => {
      value.configuration.specialIndustries = ["CREDIT", "CREDIT"];
    },
    value => {
      value.configuration.specialIndustries = [{ toString: () => "CREDIT" }];
    },
    value => {
      value.configuration.timeZone = "not/a/timezone";
    },
    value => {
      Object.setPrototypeOf(value.configuration, { unexpected: true });
    },
    value => {
      value[Symbol("unexpected")] = true;
    },
  ]) {
    const value = input();
    mutate(value);
    assert.throws(() => publisher.validate(value), { code: "INVALID_INPUT" });
  }
  const unsupportedFormat = input();
  unsupportedFormat.format = "traffic";
  assert.throws(() => publisher.validate(unsupportedFormat), {
    code: "CAPABILITY_NOT_SUPPORTED",
  });
});

test("TikTok verifies the real account but refuses publication without verified official asset/readiness contracts", async () => {
  const { publisher, calls } = harness(url => {
    assert.equal(url.pathname, "/open_api/v1.3/advertiser/info/");
    assert.deepEqual(JSON.parse(url.searchParams.get("advertiser_ids")), [
      secret.accountId,
    ]);
    return reply({
      list: [
        {
          advertiser_id: secret.accountId,
          name: "Account",
          currency: "USD",
          timezone: "America/New_York",
        },
      ],
    });
  });
  const draft = publisher.validate(input());
  let sends = 0;
  await assert.rejects(
    publisher.publish(secret, draft, async () => {
      sends++;
      assert.fail("no write before assets verified");
    }),
    { code: "CAPABILITY_NOT_SUPPORTED" }
  );
  assert.equal(sends, 0);
  assert.equal(calls.length, 1);
  assert.equal(tiktokPublisherContract.publicationSupported, false);
  for (const override of [{ provider: "meta" }, { accountId: "1" }])
    await assert.rejects(
      publisher.preflight({ ...secret, ...override }, draft),
      { code: "INTEGRATION_NOT_CONFIGURED" }
    );
  const mismatch = harness(() =>
    reply({
      list: [
        {
          advertiser_id: secret.accountId,
          currency: "EUR",
          timezone: "America/New_York",
        },
      ],
    })
  );
  await assert.rejects(mismatch.publisher.preflight(secret, draft), {
    code: "RESOURCE_NOT_VERIFIED",
  });
  const forged = { ...draft, dailyBudgetMinor: "1" };
  await assert.rejects(publisher.preflight(secret, forged), {
    code: "INVALID_INPUT",
  });
});

test("TikTok observes every hierarchy level, ownership and full lifetime reservation", async () => {
  const { publisher, calls } = harness(hierarchyResponder());
  const draft = publisher.validate(input());
  assert.deepEqual(await publisher.observe(secret, draft, publication()), {
    configuration: "paused",
    dailyBudgetMinor: "12345678901213",
  });
  assert.equal(calls.length, 3);
  const mismatched = harness((url, init) => {
    const response = hierarchyResponder()(url, init);
    return response.json().then(body => {
      body.data.list[0].advertiser_id = "999";
      return new Response(JSON.stringify(body));
    });
  });
  await assert.rejects(
    mismatched.publisher.observe(secret, draft, publication()),
    { code: "RESOURCE_NOT_VERIFIED" }
  );
  const invalidPublication = publication();
  invalidPublication.resources[2].parentId = "999";
  await assert.rejects(publisher.observe(secret, draft, invalidPublication), {
    code: "INVALID_INPUT",
  });
  const mixed = harness(async (url, init) => {
    const response = await hierarchyResponder()(url, init);
    const body = await response.json();
    if (url.pathname.includes("/adgroup/"))
      body.data.list[0].operation_status = "ENABLE";
    body.data.list[0].budget = 10.25;
    return new Response(JSON.stringify(body));
  });
  assert.deepEqual(
    await mixed.publisher.observe(secret, draft, publication()),
    { configuration: "unknown", dailyBudgetMinor: null }
  );
});

test("TikTok pauses all levels through durable credential-free intents, confirms each result and does not retry", async () => {
  const { publisher, calls } = harness(hierarchyResponder("ENABLE"));
  const draft = publisher.validate(input()),
    intents = [];
  await publisher.control(
    secret,
    draft,
    publication(),
    "pause",
    null,
    async (intent, send) => {
      intents.push(intent);
      return send();
    }
  );
  assert.equal(intents.length, 3);
  assert.deepEqual(
    intents.map(intent => intent.request.path),
    [
      "/open_api/v1.3/smart_plus/campaign/status/update/",
      "/open_api/v1.3/smart_plus/adgroup/status/update/",
      "/open_api/v1.3/smart_plus/ad/status/update/",
    ]
  );
  assert.equal(JSON.stringify(intents).includes(secret.accessToken), false);
  assert.equal(JSON.stringify(intents).includes("Access-Token"), false);
  assert.ok(
    intents.every(
      intent =>
        !intent.request.headers &&
        intent.key.startsWith(`tiktok:${secret.accountId}:`)
    )
  );
  assert.equal(calls.filter(call => call.init.method === "POST").length, 3);
  const failing = harness((url, init) =>
    init.method === "POST"
      ? new Response(
          JSON.stringify({
            code: 50001,
            message: "untrusted provider secret body",
          }),
          { status: 200 }
        )
      : hierarchyResponder()(url, init)
  );
  await assert.rejects(
    failing.publisher.control(
      secret,
      draft,
      publication(),
      "pause",
      null,
      async (_intent, send) => send()
    ),
    { code: "REMOTE_OUTCOME_UNKNOWN", certainty: "unknown" }
  );
  assert.equal(
    failing.calls.filter(call => call.init.method === "POST").length,
    1
  );
});

test("TikTok rejects HTTP-200 partial/native errors and uncertain HTTP writes without retry", async () => {
  for (const payload of [
    {
      code: 0,
      data: {
        campaign_list: [{ campaign_id: "101" }],
        error_list: [{ campaign_id: "101" }],
      },
    },
    {
      code: 0,
      data: { campaign_list: [{ campaign_id: "999" }], error_list: [] },
    },
    { code: 0, data: {} },
    { data: {} },
    { code: "0", data: {} },
  ]) {
    const { publisher, calls } = harness((url, init) =>
      init.method === "POST"
        ? new Response(JSON.stringify(payload))
        : hierarchyResponder()(url, init)
    );
    await assert.rejects(
      publisher.control(
        secret,
        publisher.validate(input()),
        publication(),
        "pause",
        null,
        async (_intent, send) => send()
      ),
      { code: "REMOTE_OUTCOME_UNKNOWN" }
    );
    assert.equal(calls.filter(call => call.init.method === "POST").length, 1);
  }
  const { publisher, calls } = harness((url, init) =>
    init.method === "POST"
      ? new Response("{}", { status: 422 })
      : hierarchyResponder()(url, init)
  );
  await assert.rejects(
    publisher.control(
      secret,
      publisher.validate(input()),
      publication(),
      "pause",
      null,
      async (_intent, send) => send()
    ),
    { code: "REMOTE_OUTCOME_UNKNOWN", certainty: "unknown" }
  );
  assert.equal(calls.filter(call => call.init.method === "POST").length, 1);
});

test("TikTok never substitutes zero metrics for a missing official report contract", async () => {
  const { publisher, calls } = harness(() =>
    assert.fail("unsupported report cannot call transport")
  );
  const draft = publisher.validate(input());
  await assert.rejects(
    publisher.metrics(secret, draft, publication(), "2026-11-01", "2026-11-12"),
    { code: "CAPABILITY_NOT_SUPPORTED" }
  );
  await assert.rejects(
    publisher.metrics(secret, draft, publication(), "2026-02-30", "2026-11-12"),
    { code: "INVALID_INPUT" }
  );
  assert.equal(calls.length, 0);
});
