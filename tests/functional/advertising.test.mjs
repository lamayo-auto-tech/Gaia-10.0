import test from "node:test";
import assert from "node:assert/strict";
import { Advertising } from "../../server/dist/adapters/providers/advertising.js";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import {
  validateBlueprint,
  policyReasons,
  dateRange,
  decimalUnits,
  publicLandingUrl,
} from "../../server/dist/modules/marketing/domain.js";
const blueprint = {
  name: "Pesquisa de contrato",
  goal: "traffic",
  currency: "BRL",
  startsOn: "2026-12-01",
  endsOn: "2026-12-10",
  landingUrl: "https://www.amazon.com.br/",
  summary: "Contrato de anúncios",
  specialCategory: "NONE",
  platforms: [
    {
      provider: "google_ads",
      dailyBudgetMinor: "5000",
      groups: [
        {
          name: "Grupo A",
          audience: "Visitantes",
          audienceMode: "broad",
          ageMin: 18,
          ageMax: 65,
          countryCodes: ["BR"],
          locationQueries: [],
          maxCpcMinor: "100",
          keywords: [{ text: "produto", match: "PHRASE" }],
          negativeKeywords: ["grátis"],
          ads: [
            {
              name: "Ad A",
              headlines: [
                "Produto selecionado",
                "Conheça nossa oferta",
                "Visite nosso site",
              ],
              descriptions: [
                "Conheça os produtos em nosso site.",
                "Acesse e compare as opções.",
              ],
              primaryText: "",
              callToAction: "LEARN_MORE",
              imageAssetId: null,
            },
          ],
        },
      ],
    },
  ],
};
const secret = {
  provider: "google_ads",
  clientId: "c",
  clientSecret: "s",
  refreshToken: "r",
  developerToken: "d",
};
const context = {
  planId: "3323587e-130c-45ab-a743-3125f1ab7817",
  blueprint,
  target: {
    provider: "google_ads",
    integrationId: "ca5b6723-9d04-463b-9719-05107a89277f",
    accountId: "123",
    pageId: null,
    pixelId: null,
    groups: [
      {
        groupIndex: 0,
        locationIds: ["geoTargetConstants/2076"],
        customAudienceIds: [],
      },
    ],
  },
  secret,
  account: {
    id: "123",
    kind: "account",
    label: "Conta",
    currency: "BRL",
    timeZone: "America/Sao_Paulo",
    usable: true,
    countryCode: null,
    resourceType: null,
  },
  locations: {
    0: [
      {
        id: "geoTargetConstants/2076",
        kind: "location",
        label: "Brasil",
        currency: null,
        timeZone: null,
        usable: true,
        countryCode: "BR",
        resourceType: "Country",
      },
    ],
  },
  images: {},
};
test("Google validates then creates atomic paused search tree, without partial failure or text masquerading as success", async () => {
  const requests = [];
  const driver = new Advertising(
    new ProviderGateway(async (url, init) => {
      if (url.includes("oauth2"))
        return Response.json({ access_token: "fixture" });
      const body = JSON.parse(init.body);
      requests.push(body);
      assert.equal(body.partialFailure, false);
      assert.equal(body.responseContentType, "RESOURCE_NAME_ONLY");
      const kinds = {
        campaignBudgetOperation: ["campaignBudgetResult", "campaignBudgets"],
        campaignOperation: ["campaignResult", "campaigns"],
        adGroupOperation: ["adGroupResult", "adGroups"],
        adGroupAdOperation: ["adGroupAdResult", "adGroupAds"],
        adGroupCriterionOperation: [
          "adGroupCriterionResult",
          "adGroupCriteria",
        ],
        campaignCriterionOperation: [
          "campaignCriterionResult",
          "campaignCriteria",
        ],
      };
      if (body.validateOnly) return Response.json({});
      return Response.json({
        mutateOperationResponses: body.mutateOperations.map((op, i) => {
          const [result, kind] = kinds[Object.keys(op)[0]];
          return {
            [result]: {
              resourceName: "customers/123/" + kind + "/" + (i + 100),
            },
          };
        }),
      });
    })
  );
  await driver.validate(context);
  let observed;
  const id = await driver.publish(context, {
    async execute(_key, _label, _request, send) {
      observed = await send();
      return observed;
    },
  });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].validateOnly, true);
  assert.equal(requests[1].validateOnly, false);
  assert.equal(id, "customers/123/campaigns/101");
  assert.equal(observed.entities.length, 7);
  const ops = requests[1].mutateOperations;
  for (const name of [
    "campaignOperation",
    "adGroupOperation",
    "adGroupAdOperation",
  ])
    assert.equal(ops.find(o => o[name])[name].create.status, "PAUSED");
  assert.equal(
    ops.find(o => o.campaignOperation).campaignOperation.create.startDateTime,
    "2026-12-01 00:00:00"
  );
});
test("Google rejects cross-account mutation acknowledgements and missing metric objects", async () => {
  const driver = new Advertising(
    new ProviderGateway(async (url, init) => {
      if (url.includes("oauth2"))
        return Response.json({ access_token: "fixture" });
      if (url.includes(":search"))
        return Response.json({
          results: [{ segments: { date: "2026-12-01" } }],
        });
      const body = JSON.parse(init.body);
      return Response.json({
        mutateOperationResponses: body.mutateOperations.map(op => ({
          [Object.keys(op)[0].replace("Operation", "Result")]: {
            resourceName: "customers/999/campaigns/1",
          },
        })),
      });
    })
  );
  await assert.rejects(
    driver.publish(context, { execute: (_k, _l, _r, send) => send() }),
    { code: "PROVIDER_UNAVAILABLE" }
  );
  await assert.rejects(
    driver.insights(
      secret,
      "google_ads",
      "123",
      "customers/123/campaigns/1",
      "2026-12-01",
      "2026-12-01"
    ),
    { code: "PROVIDER_UNAVAILABLE" }
  );
});
test("domain rejects malformed money, date normalization, untrusted destinations and unsafe plan budgets", () => {
  for (const v of [
    "http://www.amazon.com.br",
    "https://127.0.0.1",
    "https://[::1]",
    "https://localhost",
    "https://user:pw@www.amazon.com.br",
    "https://host.internal",
    "https://www.amazon.com.br:9999",
  ])
    assert.throws(() => publicLandingUrl(v));
  assert.equal(
    publicLandingUrl("https://www.amazon.com.br"),
    "https://www.amazon.com.br/"
  );
  for (const [from, to] of [
    ["2026-02-30", "2026-03-01"],
    ["2026-12-01", "2026-11-01"],
    ["2026-01-01", "2026-12-31"],
  ])
    assert.throws(() => dateRange(from, to));
  assert.equal(decimalUnits("12.34"), "12340000");
  for (const v of ["-1", "1e3", "NaN", {}, "1.1234567"])
    assert.throws(() => decimalUnits(v));
  validateBlueprint(blueprint);
  for (const b of [
    {
      ...blueprint,
      platforms: [...blueprint.platforms, ...blueprint.platforms],
    },
    {
      ...blueprint,
      platforms: [{ ...blueprint.platforms[0], dailyBudgetMinor: "-100" }],
    },
  ])
    assert.throws(() => validateBlueprint(b));
  const policy = {
    autonomy: "L1",
    killSwitch: false,
    globalKillSwitch: false,
    currency: "BRL",
    workspaceDailyCapMinor: "10000",
    campaignDailyCapMinor: "10000",
    maxBudgetChangePercent: 20,
    cooldownHours: 24,
  };
  assert.deepEqual(policyReasons(policy, blueprint, "resume", 5000n), []);
  assert(
    policyReasons({ ...policy, killSwitch: true }, blueprint, "resume", 5000n)
      .length
  );
  assert.deepEqual(
    policyReasons(
      { ...policy, killSwitch: true, globalKillSwitch: true, autonomy: "L0" },
      blueprint,
      "pause",
      1000000n
    ),
    []
  );
  assert(policyReasons(policy, blueprint, "resume", 10001n).length);
  assert(
    policyReasons(policy, blueprint, "change_budget", 5000n, 1000n).length
  );
  assert(
    policyReasons(policy, blueprint, "change_budget", 5000n, 5000n, new Date())
      .length
  );
});
test("Google control updates verified resource names, enables children before the parent and preserves exact budget units", async () => {
  const states = new Map(),
    requests = [];
  let amount = "50000000";
  const driver = new Advertising(
    new ProviderGateway(async (url, init) => {
      if (url.includes("oauth2"))
        return Response.json({ access_token: "fixture" });
      const body = JSON.parse(init.body);
      if (url.endsWith("googleAds:search"))
        return Response.json({
          results: [
            {
              campaign: {
                resourceName: "customers/123/campaigns/1",
                status: states.get("customers/123/campaigns/1") ?? "PAUSED",
              },
              campaignBudget: { amountMicros: amount },
            },
          ],
        });
      requests.push(body);
      for (const operation of body.mutateOperations) {
        const [type, value] = Object.entries(operation)[0];
        if (type === "campaignBudgetOperation") {
          assert.equal(value.updateMask, "amount_micros");
          amount = value.update.amountMicros;
        } else {
          assert.equal(value.updateMask, "status");
          states.set(value.update.resourceName, value.update.status);
        }
      }
      return Response.json({ mutateOperationResponses: [] });
    })
  );
  const entities = [
      {
        provider: "google_ads",
        key: "group:0",
        id: "customers/123/adGroups/2",
        details: {},
      },
      {
        provider: "google_ads",
        key: "ad:0:0",
        id: "customers/123/adGroupAds/2~3",
        details: {},
      },
      {
        provider: "google_ads",
        key: "budget",
        id: "customers/123/campaignBudgets/4",
        details: {},
      },
    ],
    steps = { execute: (_key, _label, _request, send) => send() };
  await driver.setStatus(
    secret,
    "google_ads",
    "123",
    "customers/123/campaigns/1",
    true,
    entities,
    steps
  );
  assert.deepEqual(
    [...states.keys()],
    [
      "customers/123/adGroups/2",
      "customers/123/adGroupAds/2~3",
      "customers/123/campaigns/1",
    ]
  );
  assert.equal(
    (
      await driver.status(
        secret,
        "google_ads",
        "123",
        "customers/123/campaigns/1"
      )
    ).state,
    "active"
  );
  await driver.setBudget(
    secret,
    "google_ads",
    "123",
    "customers/123/campaigns/1",
    "5500",
    entities,
    steps
  );
  assert.equal(amount, "55000000");
  assert.equal(
    (
      await driver.status(
        secret,
        "google_ads",
        "123",
        "customers/123/campaigns/1"
      )
    ).dailyBudgetMinor,
    "5500"
  );
  await driver.setStatus(
    secret,
    "google_ads",
    "123",
    "customers/123/campaigns/1",
    false,
    entities,
    steps
  );
  assert.equal(
    (
      await driver.status(
        secret,
        "google_ads",
        "123",
        "customers/123/campaigns/1"
      )
    ).state,
    "paused"
  );
  assert.equal(requests.length, 5);
  await assert.rejects(
    driver.setBudget(
      secret,
      "google_ads",
      "123",
      "customers/123/campaigns/1",
      "5000",
      [],
      steps
    ),
    { code: "RESOURCE_NOT_VERIFIED" }
  );
});
test("complex Meta campaigns preserve groups, custom audiences, pixels and ad variations while reusing a shared image", async () => {
  const b = globalThis.structuredClone(blueprint);
  b.goal = "sales";
  const platform = b.platforms[0];
  platform.provider = "meta";
  const group = platform.groups[0];
  group.ads[0].primaryText = "Texto do anúncio";
  group.ads[0].imageAssetId = "206d3c3d-896a-4a49-8763-8a6400546370";
  group.ads = Array.from({ length: 3 }, (_, i) => ({
    ...group.ads[0],
    name: "Variação " + i,
  }));
  platform.groups.push({
    ...globalThis.structuredClone(group),
    name: "Remarketing",
    audienceMode: "custom",
  });
  const payloads = [],
    cache = new Map();
  let counter = 100;
  const driver = new Advertising(
    new ProviderGateway(async (_url, init) => {
      const form = new URLSearchParams(init.body);
      payloads.push(form);
      if (form.has("bytes"))
        return Response.json({
          images: { fixture: { hash: "abcdefabcdefabcdefabcdefabcdefab" } },
        });
      return Response.json({ id: String(counter++) });
    })
  );
  const c = {
    ...context,
    blueprint: b,
    target: {
      ...context.target,
      provider: "meta",
      accountId: "act_123",
      pageId: "456",
      pixelId: "789",
      groups: [
        { groupIndex: 0, locationIds: [], customAudienceIds: [] },
        { groupIndex: 1, locationIds: ["314"], customAudienceIds: ["987"] },
      ],
    },
    secret: { provider: "meta", accessToken: "fixture" },
    locations: {
      0: [],
      1: [
        {
          id: "314",
          label: "City",
          kind: "location",
          countryCode: "BR",
          resourceType: "city",
          usable: true,
          currency: null,
          timeZone: null,
        },
      ],
    },
    images: {
      "206d3c3d-896a-4a49-8763-8a6400546370": {
        bytes: Buffer.from("fixture-image"),
        type: "image/png",
      },
    },
  };
  await driver.publish(c, {
    async execute(key, _label, _request, send) {
      if (cache.has(key)) return cache.get(key);
      const result = await send();
      cache.set(key, result);
      return result;
    },
  });
  assert.equal(payloads.filter(p => p.has("bytes")).length, 1);
  assert.equal(payloads.filter(p => p.has("adset_id")).length, 6);
  const sets = payloads.filter(p => p.has("campaign_id"));
  assert.equal(sets.length, 2);
  assert(sets.every(p => p.get("status") === "PAUSED"));
  assert(
    sets.every(
      p => JSON.parse(p.get("promoted_object")).custom_event_type === "PURCHASE"
    )
  );
  assert.equal(
    JSON.parse(sets[1].get("targeting")).custom_audiences[0].id,
    "987"
  );
  assert.equal(
    JSON.parse(sets[1].get("targeting")).targeting_automation
      .advantage_audience,
    0
  );
  assert.equal(
    JSON.parse(sets[1].get("targeting")).geo_locations.cities[0].key,
    "314"
  );
  assert.equal(payloads[0].get("spend_cap"), "50000");
});
