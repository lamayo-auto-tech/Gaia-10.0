import type { ProviderSecret } from "./gateway.js";
import { ProviderGateway } from "./gateway.js";
import { PlatformResources, accountId, record, string } from "./resources.js";
import { ApplicationError } from "../../domain/errors.js";
export type InventoryProvider = "meta" | "google_ads" | "pinterest_ads";
export interface InventoryCampaign {
  externalId: string;
  name: string;
  configuration: "active" | "paused" | "completed" | "removed" | "unknown";
  nativeStatus: string;
}
export function isInventoryProvider(value: string): value is InventoryProvider {
  return ["meta", "google_ads", "pinterest_ads"].includes(value);
}
const invalid = (): never => {
  throw new ApplicationError("PROVIDER_UNAVAILABLE");
};
const numeric = (value: unknown): string => {
  if (typeof value !== "string" || !/^[1-9]\d{0,19}$/.test(value))
    return invalid();
  return value;
};
export function inventoryAccountId(provider: string, value: string) {
  if (!isInventoryProvider(provider))
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  if (provider === "pinterest_ads") {
    if (!/^[1-9]\d{0,19}$/.test(value))
      throw new ApplicationError("INVALID_INPUT");
    return value;
  }
  return accountId(provider, value);
}
const configured = (status: string): InventoryCampaign["configuration"] =>
  (
    ({
      ACTIVE: "active",
      ENABLED: "active",
      PAUSED: "paused",
      ARCHIVED: "completed",
      DELETED: "removed",
      REMOVED: "removed",
    }) as const
  )[status as "ACTIVE"] ?? "unknown";
function campaign(
  externalId: string,
  row: Record<string, unknown>
): InventoryCampaign {
  if (
    typeof row.name !== "string" ||
    !row.name.trim() ||
    row.name.length > 300 ||
    typeof row.status !== "string" ||
    !/^[A-Z_]{1,80}$/.test(row.status)
  )
    invalid();
  return {
    externalId,
    name: row.name as string,
    configuration: configured(row.status as string),
    nativeStatus: row.status as string,
  };
}
export class InventoryAdapter {
  readonly resources: PlatformResources;
  constructor(private readonly gateway: ProviderGateway) {
    this.resources = new PlatformResources(gateway);
  }
  private pinterest(secret: ProviderSecret, path: string) {
    if (secret.provider !== "pinterest_ads")
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return this.gateway.request("https://api.pinterest.com/v5/" + path, {
      headers: { Authorization: "Bearer " + secret.accessToken },
    });
  }
  async account(secret: ProviderSecret, id: string) {
    const account = inventoryAccountId(secret.provider, id);
    if (secret.provider === "pinterest_ads") {
      const r = await this.pinterest(secret, "ad_accounts/" + account);
      if (numeric(r.id) !== account)
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      if (typeof r.name !== "string" || !r.name.trim()) invalid();
      return {
        name: string(r.name),
        currency:
          typeof r.currency === "string" && /^[A-Z]{3}$/.test(r.currency)
            ? r.currency
            : null,
        timeZone:
          typeof r.time_zone === "string" ? string(r.time_zone, 100) : null,
      };
    }
    const result = await this.resources.query(
      secret,
      account,
      "account",
      "",
      "BR"
    );
    const r = result.items[0];
    if (result.hasMore || result.items.length !== 1 || r?.id !== account)
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return {
      name: r.label || "Conta " + account,
      currency: r.currency,
      timeZone: r.timeZone,
    };
  }
  async page(
    secret: ProviderSecret,
    account: string,
    cursor: string | null
  ): Promise<{ items: InventoryCampaign[]; nextCursor: string | null }> {
    const id = inventoryAccountId(secret.provider, account);
    if (cursor !== null && (!cursor || cursor.length > 4096))
      throw new ApplicationError("INVALID_INPUT");
    if (secret.provider === "google_ads") {
      if (cursor !== null && !/^[1-9]\d{0,19}$/.test(cursor))
        throw new ApplicationError("INVALID_INPUT");
      const result = await this.resources.search(
        secret,
        id,
        "SELECT campaign.id, campaign.resource_name, campaign.name, campaign.status FROM campaign WHERE campaign.status != 'REMOVED'" +
          (cursor ? " AND campaign.id > " + cursor : "") +
          " ORDER BY campaign.id LIMIT 101"
      );
      if (
        !Array.isArray(result.results) ||
        result.results.length > 101 ||
        result.nextPageToken
      )
        invalid();
      const rows = result.results as unknown[];
      let previous = BigInt(cursor ?? "0");
      const items = rows.map(row => {
        const r = record(record(row).campaign),
          key = numeric(r.id);
        if (
          BigInt(key) <= previous ||
          r.resourceName !== "customers/" + id + "/campaigns/" + key
        )
          invalid();
        previous = BigInt(key);
        return campaign(r.resourceName as string, r);
      });
      return {
        items: items.slice(0, 100),
        nextCursor:
          items.length > 100
            ? numeric(record(record(rows[99]).campaign).id)
            : null,
      };
    }
    const result =
      secret.provider === "meta"
        ? await this.resources.meta(secret, id + "/campaigns", {
            fields: "id,account_id,name,status",
            limit: "100",
            ...(cursor ? { after: cursor } : {}),
          })
        : await this.pinterest(
            secret,
            "ad_accounts/" +
              id +
              "/campaigns?page_size=100" +
              (cursor ? "&bookmark=" + encodeURIComponent(cursor) : "")
          );
    const rows = secret.provider === "meta" ? result.data : result.items;
    if (!Array.isArray(rows) || rows.length > 100) invalid();
    const seen = new Set<string>();
    const items = (rows as unknown[]).map(row => {
      const r = record(row),
        key = numeric(r.id);
      const owner = numeric(
        secret.provider === "meta" ? r.account_id : r.ad_account_id
      );
      if (
        owner !== (secret.provider === "meta" ? id.replace(/^act_/, "") : id) ||
        seen.has(key)
      )
        invalid();
      seen.add(key);
      return campaign(key, r);
    });
    const paging = record(result.paging);
    if (
      secret.provider === "meta" &&
      paging.next != null &&
      typeof paging.next !== "string"
    )
      invalid();
    const next =
      secret.provider === "meta"
        ? paging.next
          ? record(paging.cursors).after
          : null
        : (result.bookmark ?? null);
    if (
      next !== null &&
      (typeof next !== "string" ||
        !next ||
        next.length > 4096 ||
        next === cursor)
    )
      invalid();
    return { items, nextCursor: next as string | null };
  }
}
