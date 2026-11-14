import type { ProviderGateway, ProviderSecret } from "./gateway.js";
import {
  nativeFail,
  nativeId,
  nativeObject,
  nativeUuid,
} from "./native-support.js";
export interface NativeResource {
  id: string;
  name: string;
  type: string;
  attributes: Record<string, string>;
}
export interface NativeResourceList {
  items: NativeResource[];
  truncated: boolean;
}
function array(v: unknown) {
  if (!Array.isArray(v)) return nativeFail("PROVIDER_UNAVAILABLE");
  return v;
}
const success = (v: unknown) =>
  typeof v === "string" && v.toUpperCase() === "SUCCESS";
function items(
  rows: unknown[],
  map: (row: Record<string, unknown>) => NativeResource | undefined,
  more = false
): NativeResourceList {
  const values = rows.flatMap(value => {
    const item = map(nativeObject(value));
    return item ? [item] : [];
  });
  if (
    values.some(
      v =>
        !v.id ||
        v.id.length > 512 ||
        !v.name ||
        v.name.length > 255 ||
        v.type.length > 50
    )
  )
    nativeFail("PROVIDER_UNAVAILABLE");
  const unique = [
    ...new Map(values.map(v => [v.type + ":" + v.id, v])).values(),
  ];
  return {
    items: unique.slice(0, 100),
    truncated: more || unique.length > 100 || rows.length >= 100,
  };
}
const text = (v: unknown) =>
  typeof v === "string"
    ? v.slice(0, 255)
    : typeof v === "number" && Number.isSafeInteger(v)
      ? String(v)
      : "";
export async function discoverNativeResources(
  gateway: ProviderGateway,
  secret: ProviderSecret,
  accountId: string,
  kind: string,
  query: string | null
): Promise<NativeResourceList> {
  const authorization = { Authorization: "Bearer " + secret.accessToken },
    q = query?.trim() ?? "";
  if (secret.provider === "spotify_ads") {
    nativeUuid(accountId);
    if (secret.accountId !== accountId) nativeFail("RESOURCE_NOT_VERIFIED");
    const root = "https://api-partner.spotify.com/ads/v3";
    if (kind === "assets") {
      const r = await gateway.request(
        root + "/ad_accounts/" + accountId + "/assets?limit=100",
        { headers: authorization }
      );
      const rows = array(r.assets);
      return items(
        rows,
        row => {
          if (
            row.status !== "READY" ||
            !["AUDIO", "IMAGE"].includes(String(row.asset_type))
          )
            return;
          return {
            id: text(row.id),
            name: text(row.name) || text(row.id),
            type: String(row.asset_type),
            attributes: { status: "READY" },
          };
        },
        Number(nativeObject(r.paging ?? {}).total_results) > rows.length
      );
    }
    if (kind === "locations") {
      if (!/^[A-Z]{2}$/.test(q)) nativeFail();
      const r = await gateway.request(
        root +
          "/targets/geos?" +
          new URLSearchParams({
            country_code: q,
            types: "COUNTRY",
            limit: "100",
          }),
        { headers: authorization }
      );
      return items(array(r.geos), row => {
        if (row.type !== "COUNTRY" || row.country_code !== q) return;
        return {
          id: text(row.id),
          name: text(row.name) || text(row.country_code),
          type: "LOCATION",
          attributes: { countryCode: text(row.country_code) },
        };
      });
    }
  }
  if (secret.provider === "linkedin_ads") {
    nativeId(accountId);
    const headers = {
        ...authorization,
        "LinkedIn-Version": "202610",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      root = "https://api.linkedin.com/rest";
    if (kind === "posts") {
      if (!/^urn:li:organization:[1-9]\d{0,29}$/.test(q)) nativeFail();
      const r = await gateway.request(
        root +
          "/posts?" +
          new URLSearchParams({ q: "author", author: q, count: "100" }),
        { headers }
      );
      return items(
        array(r.elements),
        row => {
          if (
            row.author !== q ||
            row.lifecycleState !== "PUBLISHED" ||
            row.visibility !== "PUBLIC"
          )
            return;
          return {
            id: text(row.id),
            name: text(row.commentary) || text(row.id),
            type: "POST",
            attributes: { organizationUrn: q },
          };
        },
        Array.isArray(nativeObject(r.paging ?? {}).links) &&
          array(nativeObject(r.paging ?? {}).links).some(
            x => nativeObject(x).rel === "next"
          )
      );
    }
    if (kind === "locations") {
      if (!/^urn:li:geo:[1-9]\d{0,29}$/.test(q)) nativeFail();
      const r = await gateway.request(
        root +
          "/adTargetingEntities?" +
          new URLSearchParams({ q: "urns", urns: "List(" + q + ")" }),
        { headers }
      );
      return items(array(r.elements), row => {
        if (row.urn !== q) return;
        return {
          id: q,
          name: text(row.name) || q,
          type: "LOCATION",
          attributes: {},
        };
      });
    }
  }
  if (secret.provider === "snapchat_ads") {
    nativeUuid(accountId);
    if (secret.accountId !== accountId) nativeFail("RESOURCE_NOT_VERIFIED");
    const root = "https://adsapi.snapchat.com/v1";
    if (kind === "creatives") {
      const r = await gateway.request(
        root + "/adaccounts/" + accountId + "/creatives?limit=100",
        { headers: authorization }
      );
      if (!success(r.request_status)) nativeFail("PROVIDER_UNAVAILABLE");
      return items(
        array(r.creatives),
        entry => {
          if (!success(entry.sub_request_status))
            nativeFail("PROVIDER_UNAVAILABLE");
          const row = nativeObject(entry.creative);
          if (row.ad_account_id !== accountId)
            nativeFail("RESOURCE_NOT_VERIFIED");
          if (row.type !== "WEB_VIEW") return;
          return {
            id: text(row.id),
            name: text(row.name),
            type: "CREATIVE",
            attributes: {
              mediaId: text(row.top_snap_media_id),
              format: "WEB_VIEW",
            },
          };
        },
        Boolean(nativeObject(r.paging ?? {}).next_link)
      );
    }
    if (kind === "locations") {
      const r = await gateway.request(root + "/targeting/geo/country", {
        headers: authorization,
      });
      if (!success(r.status)) nativeFail("PROVIDER_UNAVAILABLE");
      return items(array(r.targeting_dimensions), entry => {
        if (!success(entry.sub_request_status))
          nativeFail("PROVIDER_UNAVAILABLE");
        const country = nativeObject(nativeObject(entry.country).country);
        return {
          id: text(country.code2),
          name: text(country.name),
          type: "LOCATION",
          attributes: {},
        };
      });
    }
  }
  if (secret.provider === "tiktok_ads") {
    nativeId(accountId);
    if (secret.accountId !== accountId) nativeFail("RESOURCE_NOT_VERIFIED");
    const definitions: Record<
      string,
      { path: string; list: string; id: string; name: string; type: string }
    > = {
      videos: {
        path: "file/video/ad/search",
        list: "list",
        id: "video_id",
        name: "file_name",
        type: "VIDEO",
      },
      images: {
        path: "file/image/ad/search",
        list: "list",
        id: "image_id",
        name: "file_name",
        type: "IMAGE",
      },
      identities: {
        path: "identity/get",
        list: "identity_list",
        id: "identity_id",
        name: "display_name",
        type: "IDENTITY",
      },
      locations: {
        path: "search/region",
        list: "region_list",
        id: "region_id",
        name: "region_name",
        type: "LOCATION",
      },
    };
    const def = definitions[kind];
    if (def) {
      const parameters: Record<string, string> = { advertiser_id: accountId };
      if (kind !== "locations") parameters.page_size = "100";
      if (kind === "identities") parameters.identity_type = "CUSTOMIZED_USER";
      const r = await gateway.request(
        "https://business-api.tiktok.com/open_api/v1.3/" +
          def.path +
          "/?" +
          new URLSearchParams(parameters),
        { headers: { "Access-Token": secret.accessToken! } }
      );
      if (r.code !== 0) nativeFail("PROVIDER_UNAVAILABLE");
      const data = nativeObject(r.data);
      return items(
        array(data[def.list]),
        row => {
          if (
            q &&
            !text(row[def.name]).toLowerCase().includes(q.toLowerCase()) &&
            !text(row[def.id]).includes(q)
          )
            return;
          return {
            id: text(row[def.id]),
            name: text(row[def.name]) || text(row[def.id]),
            type: def.type,
            attributes: (kind === "locations"
              ? { level: text(row.region_level) }
              : {}) as Record<string, string>,
          };
        },
        Number(nativeObject(data.page_info ?? {}).total_number) > 100
      );
    }
  }
  if (secret.provider === "amazon_ads" && kind === "products") {
    const roots = {
      na: "https://advertising-api.amazon.com",
      eu: "https://advertising-api-eu.amazon.com",
      fe: "https://advertising-api-fe.amazon.com",
    };
    if (!secret.region || !secret.clientId) nativeFail("RESOURCE_NOT_VERIFIED");
    const r = await gateway.request(
      roots[secret.region] + "/sp/productAds/list",
      {
        method: "POST",
        headers: {
          ...authorization,
          "Amazon-Advertising-API-ClientId": secret.clientId,
          "Amazon-Advertising-API-Scope": nativeId(accountId),
          "Content-Type": "application/vnd.spProductAd.v3+json",
          Accept: "application/vnd.spProductAd.v3+json",
        },
        body: JSON.stringify({ maxResults: 100 }),
      }
    );
    return items(
      array(r.productAds),
      row => ({
        id: text(row.adId),
        name: text(row.asin) || text(row.sku) || text(row.adId),
        type: "PRODUCT",
        attributes: { asin: text(row.asin), sku: text(row.sku) },
      }),
      Boolean(r.nextToken)
    );
  }
  if (secret.provider === "pinterest_ads" && kind === "pins") {
    nativeId(q);
    const pin = await gateway.request(
      "https://api.pinterest.com/v5/pins/" +
        q +
        "?" +
        new URLSearchParams({ ad_account_id: nativeId(accountId) }),
      { headers: authorization }
    );
    if (
      pin.id !== q ||
      pin.is_owner !== true ||
      pin.creative_type !== "REGULAR"
    )
      nativeFail("RESOURCE_NOT_VERIFIED");
    return items([pin], row => ({
      id: text(row.id),
      name: text(row.title) || text(row.id),
      type: "PIN",
      attributes: { creativeType: text(row.creative_type) },
    }));
  }
  return nativeFail("CAPABILITY_NOT_SUPPORTED");
}
