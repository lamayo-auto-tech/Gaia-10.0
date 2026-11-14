import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { SnapchatPublisher } from "../../server/dist/adapters/providers/snapchat-publisher.js";
import { SpotifyPublisher } from "../../server/dist/adapters/providers/spotify-publisher.js";
export function additionalFixture(provider) {
  const snap = provider === "snapchat_ads",
    accountId = randomUUID(),
    creativeId = randomUUID(),
    audioId = randomUUID(),
    imageId = randomUUID();
  const start = new Date(Date.now() + 86400000).toISOString(),
    end = new Date(Date.now() + 8 * 86400000).toISOString();
  const input = {
    provider,
    format: snap ? "web_view_existing_creative" : "audio_existing_assets",
    accountId,
    name: "Native campaign",
    currency: "USD",
    configuration: snap
      ? {
          adSquadName: "Native squad",
          adName: "Native ad",
          creativeId,
          countryCode: "us",
          minAge: 18,
          dailyBudgetMicros: "25000000",
          bidMicros: "1000000",
          startTime: start,
          endTime: end,
        }
      : {
          adSetName: "Native ad set",
          adName: "Native audio ad",
          advertiserName: "Fixture brand",
          tagline: "Existing audio and image",
          audioAssetId: audioId,
          companionAssetId: imageId,
          logoAssetId: imageId,
          countryCode: "US",
          minAge: 18,
          maxAge: 65,
          dailyBudgetMicros: "25000000",
          bidMicros: "1000000",
          startTime: start,
          endTime: end,
          language: "ENGLISH",
          landingUrl: "https://example.com/advertised-page",
        },
  };
  const secret = { provider, accountId, accessToken: "controlled-test-secret" };
  const stores = { campaigns: new Map(), groups: new Map(), ads: new Map() };
  const calls = [];
  const intents = [];
  const acks = [];
  let mode = "normal";
  function snapResponse(plural, singular, row) {
    return Response.json({
      request_status: "SUCCESS",
      [plural]: [{ sub_request_status: "SUCCESS", [singular]: row }],
    });
  }
  const transport = async (url, init = {}) => {
    const u = new URL(url),
      method = init.method ?? "GET",
      body = init.body ? JSON.parse(init.body) : null;
    assert.equal(
      new Headers(init.headers).get("Authorization"),
      "Bearer " + secret.accessToken
    );
    calls.push({ path: u.pathname, query: u.search, method, body });
    const base = snap ? "/v1" : "/ads/v3/ad_accounts/" + accountId,
      path = u.pathname.slice(base.length);
    if (
      (snap && path === "/adaccounts/" + accountId) ||
      (!snap && u.pathname === base)
    ) {
      const row = snap
        ? {
            id: accountId,
            name: "Snap fixture",
            currency: "USD",
            timezone: "America/Sao_Paulo",
            status: "ACTIVE",
          }
        : {
            id: accountId,
            name: "Spotify fixture",
            currency_code: "USD",
            status: "ACTIVE",
            ad_account_role: "AD_ACCOUNT_ADMIN",
          };
      if (mode === "foreign_account") row.id = randomUUID();
      return snap
        ? snapResponse("adaccounts", "adaccount", row)
        : Response.json(row);
    }
    if (snap && path === "/targeting/geo/country")
      return Response.json({
        status: "success",
        targeting_dimensions: [
          {
            sub_request_status: "success",
            country: {
              country: { code2: mode === "foreign_geo" ? "gb" : "us" },
            },
          },
        ],
      });
    if (!snap && u.pathname === "/ads/v3/targets/geos")
      return Response.json({
        geos: [
          {
            country_code: mode === "foreign_geo" ? "GB" : "US",
            type: "COUNTRY",
            id: "US",
          },
        ],
      });
    if (snap && path === "/adaccounts/" + accountId + "/creatives")
      return snapResponse("creatives", "creative", {
        id: creativeId,
        name: "Owned native creative",
        ad_account_id: mode === "foreign_asset" ? randomUUID() : accountId,
        type: "WEB_VIEW",
        top_snap_media_id: audioId,
        preview_url: "https://cdn.vendor.com/preview?signed=private",
      });
    if (!snap && path === "/assets")
      return Response.json({
        assets: [
          {
            id: audioId,
            name: "Owned ready audio",
            asset_type: "AUDIO",
            status: "READY",
            url: "https://cdn.vendor.com/asset?signed=private",
          },
          {
            id: imageId,
            name: "Owned ready image",
            asset_type: "IMAGE",
            status: "READY",
          },
        ],
        paging: { total_results: 2 },
      });
    if (snap && path === "/creatives/" + creativeId)
      return snapResponse("creatives", "creative", {
        id: creativeId,
        ad_account_id: mode === "foreign_asset" ? randomUUID() : accountId,
        type: "WEB_VIEW",
        top_snap_media_id: audioId,
      });
    if (snap && path === "/media/" + audioId)
      return snapResponse("media", "media", {
        id: audioId,
        ad_account_id: accountId,
        type: "VIDEO",
        media_status: mode === "processing" ? "PENDING_UPLOAD" : "READY",
        media_usages: ["TOP_SNAP"],
      });
    if (!snap && path.startsWith("/assets/")) {
      const id = path.split("/").at(-1);
      return Response.json({
        id,
        ad_account_id: mode === "foreign_asset" ? randomUUID() : accountId,
        asset_type: id === audioId ? "AUDIO" : "IMAGE",
        duration_ms: 30000,
        status: mode === "processing" ? "PROCESSING" : "READY",
      });
    }
    if (path.endsWith("/stats")) {
      const id = path.split("/")[2];
      return snapResponse("total_stats", "total_stat", {
        id,
        type: "CAMPAIGN",
        granularity: "TOTAL",
        stats: {
          impressions: "9007199254740993",
          swipes: 13,
          spend: "17482913",
        },
      });
    }
    if (path.includes("/aggregate_reports/totals")) {
      assert.deepEqual(u.searchParams.getAll("fields"), [
        "IMPRESSIONS",
        "CLICKS",
        "SPEND",
      ]);
      return new Response(
        '{"granularity":"LIFETIME","rows":[{"stats":[{"field_type":"IMPRESSIONS","field_value":9007199254740993},{"field_type":"CLICKS","field_value":13},{"field_type":"SPEND","field_value":17.482913}]}]}',
        { headers: { "Content-Type": "application/json" } }
      );
    }
    const type =
      path.endsWith("/ads") || path.startsWith("/ads/")
        ? "ads"
        : path.includes("adsquads") || path.includes("ad_sets")
          ? "groups"
          : "campaigns";
    const plural = type === "groups" ? "adsquads" : type,
      singular =
        type === "groups"
          ? "adsquad"
          : type === "campaigns"
            ? "campaign"
            : "ad";
    if (method === "GET") {
      const id = path.split("/").at(-1),
        row = structuredClone(stores[type].get(id));
      assert(row, "unknown native fixture GET " + path);
      if (mode === "foreign_hierarchy" && type === "groups")
        row.campaign_id = randomUUID();
      return snap ? snapResponse(plural, singular, row) : Response.json(row);
    }
    let entry = snap ? body[plural][0] : body;
    const id =
      method === "POST"
        ? randomUUID()
        : snap
          ? entry.id
          : path.split("/").at(-1);
    if (method === "POST") {
      if (snap) assert.equal(entry.status, "PAUSED");
      else if (type !== "campaigns") assert.equal(entry.delivery, "OFF");
      if (type === "groups") assert(stores.campaigns.has(entry.campaign_id));
      if (type === "ads")
        assert(stores.groups.has(entry.ad_squad_id ?? entry.ad_set_id));
    }
    const row = {
      ...(stores[type].get(id) ?? {}),
      ...structuredClone(entry),
      id,
    };
    if (!snap) {
      if (type === "campaigns" && method === "POST") row.status = "ACTIVE";
      if (row.budget) row.budget.currency = "USD";
    }
    stores[type].set(id, row);
    if (mode === "lost_write") throw new Error("controlled lost response");
    if (mode === "partial_error" && snap)
      return Response.json({
        request_status: "SUCCESS",
        [plural]: [{ sub_request_status: "ERROR", [singular]: row }],
      });
    return snap ? snapResponse(plural, singular, row) : Response.json(row);
  };
  const publisher = snap
    ? new SnapchatPublisher(new ProviderGateway(transport))
    : new SpotifyPublisher(new ProviderGateway(transport));
  const send = async (intent, dispatch) => {
    intents.push(intent);
    return dispatch(async r => acks.push(r));
  };
  return {
    provider,
    input,
    secret,
    publisher,
    send,
    stores,
    calls,
    intents,
    acks,
    transport,
    setMode(value) {
      mode = value;
    },
  };
}
