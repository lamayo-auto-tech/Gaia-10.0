import assert from "node:assert/strict";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { LinkedInPublisher } from "../../server/dist/adapters/providers/linkedin-publisher.js";
export function linkedinFixture() {
  const accountId = "9007199254740993",
    org = "urn:li:organization:1234567",
    post = "urn:li:share:1234567890123456789",
    geo = "urn:li:geo:103644278";
  const secret = {
    provider: "linkedin_ads",
    accessToken: "controlled-linkedin-test-secret",
  };
  const input = {
    provider: "linkedin_ads",
    format: "sponsored_existing_post",
    accountId,
    name: "Native sponsored post",
    currency: "USD",
    configuration: {
      campaignGroupName: "Managed native group",
      organizationUrn: org,
      postUrn: post,
      locationUrn: geo,
      localeCountry: "US",
      localeLanguage: "en",
      dailyBudgetMinor: "2501",
      bidMinor: "101",
      startTime: new Date(Date.now() + 86400000).toISOString(),
      endTime: new Date(Date.now() + 86400000 * 8).toISOString(),
    },
  };
  const stores = {
      adCampaignGroups: new Map(),
      adCampaigns: new Map(),
      creatives: new Map(),
    },
    calls = [],
    intents = [],
    acks = [];
  let sequence = 100000,
    mode = "normal";
  const transport = async (url, init = {}) => {
    const u = new URL(url),
      method = init.method ?? "GET",
      body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method, path: u.pathname, query: u.search, body });
    const h = new Headers(init.headers);
    assert.equal(h.get("Authorization"), "Bearer " + secret.accessToken);
    assert.equal(h.get("LinkedIn-Version"), "202610");
    assert.equal(h.get("X-Restli-Protocol-Version"), "2.0.0");
    const prefix = "/rest/adAccounts/" + accountId;
    if (u.pathname === prefix)
      return Response.json({
        id: accountId,
        currency: "USD",
        status: "ACTIVE",
      });
    if (u.pathname === "/rest/posts")
      return Response.json({
        elements: [
          {
            id: post,
            author: org,
            commentary: "Owned public sponsored post",
            lifecycleState: "PUBLISHED",
            visibility: "PUBLIC",
          },
        ],
        paging: { links: [] },
      });
    if (u.pathname.startsWith("/rest/posts/"))
      return Response.json({
        id: post,
        author: mode === "foreign_post" ? "urn:li:organization:99999" : org,
        lifecycleState: mode === "draft_post" ? "DRAFT" : "PUBLISHED",
        visibility: "PUBLIC",
      });
    if (u.pathname === "/rest/adTargetingEntities")
      return Response.json({
        elements:
          mode === "foreign_target"
            ? []
            : [{ urn: geo }, { urn: "urn:li:locale:en_US" }],
      });
    if (u.pathname === "/rest/adAnalytics") {
      assert.equal(
        u.searchParams.get("campaigns"),
        "List(urn:li:sponsoredCampaign:" +
          Array.from(stores.adCampaigns.keys())[0] +
          ")"
      );
      return Response.json({
        elements:
          mode === "empty_report"
            ? []
            : [
                {
                  pivotValues: [
                    "urn:li:sponsoredCampaign:" +
                      Array.from(stores.adCampaigns.keys())[0],
                  ],
                  impressions: "9007199254740993",
                  clicks: 7,
                  costInLocalCurrency: "17.482913",
                },
              ],
      });
    }
    assert(u.pathname.startsWith(prefix + "/"));
    const [collection, encoded] = u.pathname
        .slice(prefix.length + 1)
        .split("/"),
      id = encoded ? decodeURIComponent(encoded) : undefined;
    assert(stores[collection]);
    if (method === "GET") {
      if (mode === "lookup_failure")
        return Response.json(
          { error: "controlled lookup failure" },
          { status: 503 }
        );
      const row = structuredClone(stores[collection].get(id));
      assert(row, "unknown LinkedIn fixture read");
      if (mode === "foreign_hierarchy" && collection === "adCampaigns")
        row.campaignGroup = "urn:li:sponsoredCampaignGroup:99999";
      return Response.json(row);
    }
    if (h.get("X-RestLi-Method") === "BATCH_CREATE") {
      assert.equal(body.elements.length, 1);
      const row = structuredClone(body.elements[0]);
      const id =
        collection === "creatives"
          ? "urn:li:sponsoredCreative:" + ++sequence
          : String(++sequence);
      assert.equal(
        row[collection === "creatives" ? "intendedStatus" : "status"],
        "PAUSED"
      );
      row.id = id;
      row.account = "urn:li:sponsoredAccount:" + accountId;
      stores[collection].set(id, row);
      if (mode === "lost_write") throw new Error("controlled lost response");
      return Response.json({
        elements: [{ id, status: mode === "item_failure" ? 400 : 201 }],
      });
    }
    assert.equal(h.get("X-RestLi-Method"), "PARTIAL_UPDATE");
    Object.assign(stores[collection].get(id), body.patch.$set);
    return mode === "wrong_ack"
      ? Response.json({ acknowledged: true })
      : new Response(null, { status: 204 });
  };
  const publisher = new LinkedInPublisher(new ProviderGateway(transport)),
    send = async (intent, dispatch) => {
      intents.push(intent);
      return dispatch(async r => acks.push(r));
    };
  return {
    accountId,
    input,
    secret,
    stores,
    calls,
    intents,
    acks,
    publisher,
    send,
    transport,
    setMode(value) {
      mode = value;
    },
  };
}
