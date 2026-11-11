import { ProviderGateway, type ProviderSecret } from "./gateway.js";
import type { Resource } from "../../modules/marketing/domain.js";
import { ApplicationError } from "../../domain/errors.js";
import {
  requireCampaignAccess,
  requireCampaignProvider,
} from "./capabilities.js";
export const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
export const string = (v: unknown, max = 300) =>
  typeof v === "string" ? v.slice(0, max) : "";
export function accountId(provider: string, value: string) {
  requireCampaignProvider(provider);
  const clean =
    provider === "meta"
      ? value.replace(/^act_/, "")
      : value.replaceAll("-", "");
  if (!/^\d{1,20}$/.test(clean)) throw new ApplicationError("INVALID_INPUT");
  return provider === "meta" ? "act_" + clean : clean;
}
export class PlatformResources {
  constructor(readonly gateway: ProviderGateway) {}
  async meta(
    s: ProviderSecret,
    path: string,
    params: Record<string, string> = {}
  ) {
    requireCampaignAccess(s, "meta", "resources");
    const url = new URL("https://graph.facebook.com/v26.0/" + path);
    for (const [key, value] of Object.entries(params))
      url.searchParams.set(key, value);
    return this.gateway.request(url.href, {
      headers: { Authorization: "Bearer " + s.accessToken },
    });
  }
  async search(
    s: ProviderSecret,
    id: string,
    query: string,
    pageToken?: string
  ) {
    requireCampaignAccess(s, "google_ads", "resources");
    return this.gateway.request(
      "https://googleads.googleapis.com/v26/customers/" +
        accountId("google_ads", id) +
        "/googleAds:search",
      {
        method: "POST",
        headers: {
          ...(await this.gateway.googleHeaders(s)),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query, ...(pageToken ? { pageToken } : {}) }),
      }
    );
  }
  async query(
    s: ProviderSecret,
    account: string,
    kind: Resource["kind"],
    query: string,
    countryCode: string
  ): Promise<{ items: Resource[]; hasMore: boolean }> {
    requireCampaignAccess(s, s.provider, "resources");
    const id = accountId(s.provider, account);
    if (s.provider === "meta") {
      if (kind === "account") {
        const result = await this.meta(s, id, {
          fields: "id,name,currency,timezone_name,account_status",
        });
        if (string(result.id) !== id)
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        return {
          items: [
            {
              id,
              label: string(result.name),
              kind,
              currency: string(result.currency) || null,
              timeZone: string(result.timezone_name, 100) || null,
              countryCode: null,
              resourceType: null,
              usable: result.account_status === 1,
            },
          ],
          hasMore: false,
        };
      }
      let result: Record<string, unknown>;
      if (kind === "location") {
        if (!query.trim() || !/^[A-Z]{2}$/.test(countryCode))
          throw new ApplicationError("INVALID_INPUT");
        result = await this.meta(s, "search", {
          type: "adgeolocation",
          q: query,
          country_code: countryCode,
          location_types: JSON.stringify(["country", "region", "city"]),
          limit: "100",
        });
      } else if (kind === "page")
        result = await this.meta(s, "me/accounts", {
          fields: "id,name",
          limit: "100",
        });
      else if (kind === "pixel")
        result = await this.meta(s, id + "/adspixels", {
          fields: "id,name",
          limit: "100",
        });
      else
        result = await this.meta(s, id + "/customaudiences", {
          fields: "id,name",
          limit: "100",
        });
      if (!Array.isArray(result.data))
        throw new ApplicationError("PROVIDER_UNAVAILABLE");
      return {
        items: result.data
          .map(record)
          .map(r => ({
            id: kind === "location" ? string(r.key) : string(r.id),
            label: string(r.name),
            kind,
            currency: null,
            timeZone: null,
            countryCode:
              kind === "location"
                ? string(r.country_code, 2) || countryCode
                : null,
            resourceType:
              kind === "location" ? string(r.type, 80) || null : null,
            usable: true,
          }))
          .filter(r => r.id.length > 0),
        hasMore: Boolean(record(result.paging).next),
      };
    }
    if (s.provider !== "google_ads")
      throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    if (kind === "account") {
      const result = await this.search(
        s,
        id,
        "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.manager, customer.status FROM customer LIMIT 1"
      );
      const rows = Array.isArray(result.results) ? result.results : [];
      const c = record(record(rows[0]).customer);
      if (string(c.id) !== id)
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      return {
        items: [
          {
            id,
            label: string(c.descriptiveName) || "Conta " + id,
            kind,
            currency: string(c.currencyCode) || null,
            timeZone: string(c.timeZone, 100) || null,
            countryCode: null,
            resourceType: null,
            usable: c.manager !== true && c.status === "ENABLED",
          },
        ],
        hasMore: false,
      };
    }
    if (kind !== "location")
      throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    if (!query.trim() || !/^[A-Z]{2}$/.test(countryCode))
      throw new ApplicationError("INVALID_INPUT");
    const result = await this.gateway.request(
      "https://googleads.googleapis.com/v26/geoTargetConstants:suggest",
      {
        method: "POST",
        headers: {
          ...(await this.gateway.googleHeaders(s)),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          locale: "pt",
          countryCode,
          locationNames: { names: [query] },
        }),
      }
    );
    if (!Array.isArray(result.geoTargetConstantSuggestions))
      throw new ApplicationError("PROVIDER_UNAVAILABLE");
    return {
      items: result.geoTargetConstantSuggestions
        .map(record)
        .map(r => record(r.geoTargetConstant))
        .filter(r => r.status === "ENABLED")
        .slice(0, 100)
        .map(r => ({
          id: string(r.resourceName),
          label: string(r.canonicalName) || string(r.name),
          kind,
          currency: null,
          timeZone: null,
          countryCode: string(r.countryCode, 2) || null,
          resourceType: string(r.targetType, 80) || null,
          usable: true,
        })),
      hasMore: result.geoTargetConstantSuggestions.length > 100,
    };
  }
}
