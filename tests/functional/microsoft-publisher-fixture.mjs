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
  return {
    publisher,
    calls,
    intents,
    stores,
    send,
    transport: gateway.transport,
  };
}

export { fixture, accountId, customerId, secret, input, response, clone };
