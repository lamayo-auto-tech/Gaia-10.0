import assert from "node:assert/strict";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { TikTokTrafficPublisher } from "../../server/dist/adapters/providers/tiktok-traffic-publisher.js";
export function tiktokTrafficFixture() {
  const accountId = "9007199254740993",
    secret = {
      provider: "tiktok_ads",
      accountId,
      accessToken: "controlled-tiktok-test-secret",
    };
  const input = {
    provider: "tiktok_ads",
    format: "traffic_video_existing_assets",
    accountId,
    name: "Native video traffic",
    currency: "USD",
    configuration: {
      groupName: "Native video group",
      adName: "Native video ad",
      dailyBudgetMinor: "5000",
      bidMinor: "101",
      videoId: "owned-video-id",
      imageId: "owned-image-id",
      identityId: "owned-identity",
      locationIds: ["6252001"],
      ageGroups: ["AGE_18_24", "AGE_25_34"],
      timeZone: "America/Sao_Paulo",
      startTime: new Date(Date.now() + 86400000).toISOString(),
      endTime: new Date(Date.now() + 8 * 86400000).toISOString(),
      adText: "Our video advertisement",
      landingPageUrl: "https://example.com/advertised-page",
      specialIndustries: [],
    },
  };
  const stores = { campaign: new Map(), adgroup: new Map(), ad: new Map() },
    calls = [],
    intents = [],
    acks = [];
  let mode = "normal",
    sequence = 100000;
  const json = data => Response.json({ code: 0, message: "OK", data });
  const transport = async (url, init = {}) => {
    const u = new URL(url),
      path = u.pathname.replace("/open_api/v1.3/", "").replace(/\/$/, ""),
      body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, method: init.method ?? "GET", body, query: u.search });
    assert.equal(
      new Headers(init.headers).get("Access-Token"),
      secret.accessToken
    );
    assert(!u.searchParams.has("access_token"));
    if (path === "advertiser/info")
      return json({
        list: [
          {
            advertiser_id: accountId,
            name: "Owned account",
            currency: "USD",
            timezone: "America/Sao_Paulo",
          },
        ],
      });
    if (path === "file/video/ad/search")
      return json({
        list: [{ video_id: "owned-video-id", file_name: "Owned native video" }],
        page_info: { total_number: 1 },
      });
    if (path === "file/image/ad/search")
      return json({
        list: [{ image_id: "owned-image-id", file_name: "Owned native image" }],
        page_info: { total_number: 1 },
      });
    if (path === "file/video/ad/info")
      return json({
        list: [
          {
            video_id: "owned-video-id",
            displayable: mode !== "unready_video",
            allowed_placements:
              mode === "wrong_placement"
                ? ["PLACEMENT_PANGLE"]
                : ["PLACEMENT_TIKTOK"],
            width: 1080,
            height: 1920,
          },
        ],
      });
    if (path === "file/image/ad/info")
      return json({
        list: [
          {
            image_id:
              mode === "foreign_image" ? "other-image" : "owned-image-id",
            width: mode === "wrong_ratio" ? 1920 : 1080,
            height: 1920,
          },
        ],
      });
    if (path === "identity/get")
      return json({
        identity_list:
          mode === "foreign_identity"
            ? []
            : [
                {
                  identity_id: "owned-identity",
                  identity_type: "CUSTOMIZED_USER",
                },
              ],
      });
    if (path === "search/region")
      return json({
        region_list: [
          { region_id: mode === "foreign_region" ? "999" : "6252001" },
        ],
      });
    if (path === "report/integrated/get") {
      assert.deepEqual(JSON.parse(u.searchParams.get("filtering")), [
        {
          field_name: "campaign_ids",
          filter_type: "IN",
          filter_value: JSON.stringify([...stores.campaign.keys()]),
        },
      ]);
      return json({
        list: [
          {
            dimensions: { campaign_id: [...stores.campaign.keys()][0] },
            metrics: {
              impressions: "9007199254740993",
              clicks: "13",
              spend: "17.482913",
              currency: "USD",
            },
          },
        ],
        page_info: { total_number: 1, total_page: 1 },
      });
    }
    const [kind, operation] = path.split("/");
    assert(stores[kind]);
    if (operation === "get") {
      if (mode === "lookup_failure")
        return Response.json(
          { error: "controlled read failure" },
          { status: 503 }
        );
      const id = JSON.parse(u.searchParams.get("filtering"))[kind + "_ids"][0],
        row = structuredClone(stores[kind].get(id));
      assert(row, "unknown TikTok fixture GET");
      if (mode === "foreign_hierarchy" && kind === "adgroup")
        row.campaign_id = "9999";
      return json({ list: [row] });
    }
    assert.equal(body.advertiser_id, accountId);
    if (operation === "status") {
      const ids = body[kind + "_ids"];
      for (const id of ids)
        stores[kind].get(id).operation_status = body.operation_status;
      return json({
        [kind + "_ids"]: ids,
        status: body.operation_status,
        ...(mode === "partial_error"
          ? { error_list: [{ adgroup_id: ids[0] }] }
          : {}),
      });
    }
    let id;
    if (operation === "create") {
      id = String(++sequence);
      const row =
        kind === "ad"
          ? {
              ...body.creatives[0],
              adgroup_id: body.adgroup_id,
              campaign_id: stores.adgroup.get(body.adgroup_id).campaign_id,
            }
          : structuredClone(body);
      assert.equal(row.operation_status, "DISABLE");
      if (kind === "adgroup") assert(stores.campaign.has(row.campaign_id));
      row[kind + "_id"] = id;
      row.advertiser_id = accountId;
      stores[kind].set(id, row);
    } else {
      id = body[kind + "_id"];
      Object.assign(stores[kind].get(id), body);
    }
    if (mode === "lost_write") throw new Error("controlled lost response");
    return json(kind === "ad" ? { ad_ids: [id] } : { [kind + "_id"]: id });
  };
  const publisher = new TikTokTrafficPublisher(new ProviderGateway(transport)),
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
