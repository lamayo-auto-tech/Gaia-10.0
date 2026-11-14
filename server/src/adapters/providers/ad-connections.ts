import { ApplicationError } from "../../domain/errors.js";
import type { ProviderSecret, RemoteAccount, Verification } from "./gateway.js";

export const adConnectionNames = {
  tiktok_ads: "TikTok Ads",
  spotify_ads: "Spotify Ads",
  pinterest_ads: "Pinterest Ads",
  microsoft_ads: "Microsoft Advertising",
  linkedin_ads: "LinkedIn Ads",
  snapchat_ads: "Snapchat Ads",
  amazon_ads: "Amazon Ads",
} as const;
export type AdConnectionProvider = keyof typeof adConnectionNames;
export function isAdConnection(value: string): value is AdConnectionProvider {
  return Object.hasOwn(adConnectionNames, value);
}
type Request = (url: string, init: RequestInit) => Promise<unknown>;
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
function invalid(): never {
  throw new ApplicationError("PROVIDER_UNAVAILABLE");
}
const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : invalid();
const text = (value: unknown) => (typeof value === "string" ? value : "");
function identifier(value: unknown) {
  const id =
    typeof value === "number" && Number.isSafeInteger(value)
      ? String(value)
      : text(value);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) invalid();
  return id;
}
function account(
  value: unknown,
  idKey: string,
  nameKey: string,
  currencyKey: string,
  zoneKey: string
): RemoteAccount {
  const row = record(value),
    id = identifier(row[idKey]);
  return {
    id,
    name: text(row[nameKey]).slice(0, 200) || "Conta " + id,
    currency: /^[A-Z]{3}$/.test(text(row[currencyKey]))
      ? text(row[currencyKey])
      : null,
    timeZone: text(row[zoneKey]).slice(0, 200) || null,
  };
}
function result(accounts: RemoteAccount[], more = false): Verification {
  const unique = [...new Map(accounts.map(row => [row.id, row])).values()];
  return {
    accounts: unique.slice(0, 100),
    models: [],
    hasMore: more || unique.length > 100,
  };
}

/** Read-only provider calls. Credentials belong to the current workspace's vault. */
export async function verifyAdConnection(
  request: Request,
  secret: ProviderSecret
): Promise<Verification | undefined> {
  if (!isAdConnection(secret.provider)) return undefined;
  if (
    !secret.accessToken ||
    [0, 10, 13].some(code =>
      secret.accessToken!.includes(String.fromCharCode(code))
    )
  )
    throw new ApplicationError("INVALID_INPUT");
  const headers: Record<string, string> = {
    Authorization: "Bearer " + secret.accessToken,
  };
  if (secret.provider === "tiktok_ads") {
    if (!/^\d{1,30}$/.test(secret.accountId ?? ""))
      throw new ApplicationError("INVALID_INPUT");
    const query = new URLSearchParams({
      advertiser_ids: JSON.stringify([secret.accountId]),
    });
    const response = record(
      await request(
        "https://business-api.tiktok.com/open_api/v1.3/advertiser/info/?" +
          query,
        {
          headers: { "Access-Token": secret.accessToken },
        }
      )
    );
    if (response.code !== 0) {
      const code = Number(response.code);
      throw new ApplicationError(
        [40001, 40104, 40105, 40106].includes(code)
          ? "PROVIDER_CREDENTIAL_INVALID"
          : [40002, 40100].includes(code)
            ? "PROVIDER_PERMISSION_MISSING"
            : code === 40102
              ? "RATE_LIMITED"
              : "PROVIDER_REJECTED"
      );
    }
    const accounts = list(record(response.data).list).map(row =>
      account(row, "advertiser_id", "name", "currency", "timezone")
    );
    if (accounts.some(row => row.id !== secret.accountId)) invalid();
    return result(accounts);
  }
  if (secret.provider === "spotify_ads") {
    if (!/^[0-9a-f-]{36}$/i.test(secret.accountId ?? ""))
      throw new ApplicationError("INVALID_INPUT");
    const response = await request(
      "https://api-partner.spotify.com/ads/v3/ad_accounts/" + secret.accountId,
      { headers }
    );
    const row = account(response, "id", "name", "currency_code", "timezone");
    // Spotify's current account schema has currency_code and no account timezone.
    // Its schedules and reporting windows use UTC.
    row.timeZone = "UTC";
    if (row.id !== secret.accountId) invalid();
    return result([row]);
  }
  if (secret.provider === "pinterest_ads") {
    const response = record(
      await request("https://api.pinterest.com/v5/ad_accounts?page_size=100", {
        headers,
      })
    );
    return result(
      list(response.items).map(row =>
        account(row, "id", "name", "currency", "time_zone")
      ),
      Boolean(response.bookmark)
    );
  }
  if (secret.provider === "linkedin_ads") {
    const response = record(
      await request(
        "https://api.linkedin.com/rest/adAccounts?q=search&count=100",
        {
          headers: {
            ...headers,
            "LinkedIn-Version": "202610",
            "X-Restli-Protocol-Version": "2.0.0",
          },
        }
      )
    );
    const rows = list(response.elements);
    return result(
      rows.map(row => ({
        ...account(row, "id", "name", "currency", "timeZone"),
        timeZone: "UTC",
      })),
      rows.length === 100
    );
  }
  if (secret.provider === "snapchat_ads") {
    if (!/^[0-9a-f-]{36}$/i.test(secret.accountId ?? ""))
      throw new ApplicationError("INVALID_INPUT");
    const response = record(
      await request(
        "https://adsapi.snapchat.com/v1/adaccounts/" + secret.accountId,
        { headers }
      )
    );
    if (response.request_status !== "SUCCESS") invalid();
    const rows = list(response.adaccounts).map(item => {
      const entry = record(item);
      if (entry.sub_request_status !== "SUCCESS") invalid();
      return account(entry.adaccount, "id", "name", "currency", "timezone");
    });
    if (rows.some(row => row.id !== secret.accountId)) invalid();
    return result(rows);
  }
  if (secret.provider === "amazon_ads") {
    const origins = {
      na: "advertising-api.amazon.com",
      eu: "advertising-api-eu.amazon.com",
      fe: "advertising-api-fe.amazon.com",
    };
    if (
      !secret.clientId ||
      !secret.region ||
      !Object.hasOwn(origins, secret.region)
    )
      throw new ApplicationError("INVALID_INPUT");
    const rows = list(
      await request("https://" + origins[secret.region] + "/v2/profiles", {
        headers: {
          ...headers,
          "Amazon-Advertising-API-ClientId": secret.clientId,
        },
      })
    );
    return result(
      rows.map(item => {
        const row = record(item);
        return account(
          { ...row, name: record(row.accountInfo).name },
          "profileId",
          "name",
          "currencyCode",
          "timezone"
        );
      })
    );
  }
  if (!secret.developerToken) throw new ApplicationError("INVALID_INPUT");
  const msHeaders = {
    ...headers,
    DeveloperToken: secret.developerToken,
    "Content-Type": "application/json",
  };
  const origin =
    "https://clientcenter.api.bingads.microsoft.com/CustomerManagement/v13/";
  const user = record(
    record(
      await request(origin + "CurrentUser/Query", {
        method: "POST",
        headers: msHeaders,
        body: "{}",
      })
    ).User
  );
  const id = identifier(user.Id);
  const response = record(
    await request(origin + "Accounts/Search", {
      method: "POST",
      headers: msHeaders,
      body: JSON.stringify({
        Predicates: [{ Field: "UserId", Operator: "Equals", Value: id }],
        PageInfo: { Index: 0, Size: 100 },
      }),
    })
  );
  const rows = list(response.Accounts);
  return result(
    rows.map(row => account(row, "Id", "Name", "CurrencyCode", "TimeZone")),
    rows.length === 100
  );
}
