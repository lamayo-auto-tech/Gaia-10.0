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
  return {
    publisher,
    draft,
    calls,
    intents,
    saved,
    store,
    send,
    transport: gateway.transport,
  };
}

export { fixture, profileId, secret, input };
