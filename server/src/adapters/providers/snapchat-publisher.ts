import type { ProviderGateway, ProviderSecret } from "./gateway.js";
import type {
  NativeAccount,
  NativeDraft,
  NativeMetrics,
  NativeObservation,
  NativePublication,
  NativePublisher,
  NativeSend,
} from "./native-types.js";
import {
  nativeEnvelope,
  nativeExact,
  nativeFail,
  nativeInteger,
  nativeIntent,
  nativeMinor,
  nativeObject,
  nativeSafe,
  nativeSchedule,
  nativeText,
  nativeTree,
  nativeUuid,
  nativeZone,
} from "./native-support.js";
import { reportInteger, reportWindow } from "./report-formats.js";
const origin = "https://adsapi.snapchat.com/v1";
const success = (v: unknown) =>
  typeof v === "string" && v.toUpperCase() === "SUCCESS";
function entity(value: unknown, plural: string, singular: string) {
  const r = nativeObject(value);
  if (
    !success(r.request_status) ||
    !Array.isArray(r[plural]) ||
    r[plural].length !== 1
  )
    return nativeFail("PROVIDER_UNAVAILABLE");
  const entry = nativeObject(r[plural][0]);
  if (!success(entry.sub_request_status))
    return nativeFail("PROVIDER_REJECTED");
  return nativeObject(entry[singular]);
}
function same(actual: unknown, expected: unknown) {
  if (actual !== expected) nativeFail("RESOURCE_NOT_VERIFIED");
}
function integer(v: unknown) {
  if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0)
    return String(v);
  if (typeof v === "string") return nativeInteger(v, false);
  return nativeFail("PROVIDER_UNAVAILABLE");
}
export class SnapchatPublisher implements NativePublisher {
  readonly provider = "snapchat_ads" as const;
  readonly format = "web_view_existing_creative";
  readonly reportingTimeZone = "UTC";
  readonly validateReportWindow = reportWindow;
  constructor(private readonly gateway: ProviderGateway) {}
  validate(input: unknown): NativeDraft {
    const d = nativeEnvelope(input, this.provider, this.format),
      c = nativeExact(d.configuration, [
        "adSquadName",
        "adName",
        "creativeId",
        "countryCode",
        "minAge",
        "dailyBudgetMicros",
        "bidMicros",
        "startTime",
        "endTime",
      ]);
    nativeUuid(d.accountId);
    nativeText(c.adSquadName, 375);
    nativeText(c.adName, 375);
    nativeUuid(c.creativeId);
    if (
      typeof c.countryCode !== "string" ||
      !/^[a-z]{2}$/.test(c.countryCode) ||
      !Number.isInteger(c.minAge) ||
      Number(c.minAge) < 18 ||
      Number(c.minAge) > 65
    )
      nativeFail();
    nativeSafe(c.dailyBudgetMicros);
    if (BigInt(c.dailyBudgetMicros as string) < 5000000n) nativeFail();
    nativeSafe(c.bidMicros);
    nativeSchedule(c.startTime, c.endTime);
    return {
      provider: this.provider,
      format: this.format,
      accountId: d.accountId as string,
      name: d.name as string,
      currency: d.currency as string,
      dailyBudgetMinor: nativeMinor(c.dailyBudgetMicros as string),
      configuration: structuredClone(c),
    };
  }
  private headers(secret: ProviderSecret) {
    if (secret.provider !== this.provider || !secret.accessToken)
      return nativeFail("PROVIDER_CREDENTIAL_INVALID");
    return {
      Authorization: "Bearer " + secret.accessToken,
      "Content-Type": "application/json",
    };
  }
  private async read(
    secret: ProviderSecret,
    path: string,
    plural: string,
    singular: string
  ) {
    return entity(
      await this.gateway.request(origin + path, {
        headers: this.headers(secret),
      }),
      plural,
      singular
    );
  }
  async preflight(
    secret: ProviderSecret,
    d: NativeDraft,
    action = "publish"
  ): Promise<NativeAccount> {
    if (secret.accountId !== d.accountId) nativeFail("RESOURCE_NOT_VERIFIED");
    const account = await this.read(
      secret,
      "/adaccounts/" + nativeUuid(d.accountId),
      "adaccounts",
      "adaccount"
    );
    same(account.id, d.accountId);
    same(account.currency, d.currency);
    if (account.status !== "ACTIVE") nativeFail("RESOURCE_NOT_VERIFIED");
    const timeZone = nativeZone(account.timezone);
    if (action !== "pause" && action !== "sync_metrics") {
      if (Date.parse(String(d.configuration.endTime)) <= Date.now())
        nativeFail("RESOURCE_NOT_VERIFIED");
      const creative = await this.read(
        secret,
        "/creatives/" + nativeUuid(d.configuration.creativeId),
        "creatives",
        "creative"
      );
      same(creative.id, d.configuration.creativeId);
      same(creative.ad_account_id, d.accountId);
      same(creative.type, "WEB_VIEW");
      const media = await this.read(
        secret,
        "/media/" + nativeUuid(creative.top_snap_media_id),
        "media",
        "media"
      );
      same(media.id, creative.top_snap_media_id);
      same(media.ad_account_id, d.accountId);
      same(media.media_status, "READY");
      if (
        !["IMAGE", "VIDEO"].includes(String(media.type)) ||
        !Array.isArray(media.media_usages) ||
        !media.media_usages.includes("TOP_SNAP")
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
      const countries = await this.gateway.request(
        origin + "/targeting/geo/country",
        { headers: this.headers(secret) }
      );
      if (
        !success(countries.status) ||
        !Array.isArray(countries.targeting_dimensions) ||
        !countries.targeting_dimensions.some(v => {
          const r = nativeObject(v);
          return (
            success(r.sub_request_status) &&
            nativeObject(nativeObject(r.country).country).code2 ===
              d.configuration.countryCode
          );
        })
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
    }
    return { id: d.accountId, currency: d.currency, timeZone };
  }
  private async write(
    secret: ProviderSecret,
    d: NativeDraft,
    send: NativeSend,
    path: string,
    plural: string,
    singular: string,
    body: Record<string, unknown>,
    kind: string,
    parentId?: string,
    method = "POST"
  ) {
    const payload = { [plural]: [body] };
    return send(nativeIntent(d, method, path, payload), async acknowledge => {
      const row = entity(
        await this.gateway.request(origin + path, {
          method,
          headers: this.headers(secret),
          body: JSON.stringify(payload),
        }),
        plural,
        singular
      );
      const receipt = {
        externalId: nativeUuid(row.id),
        kind,
        ...(parentId ? { parentId } : {}),
        configuredState: "unknown" as const,
      };
      if (body.id !== undefined) same(row.id, body.id);
      await acknowledge?.(receipt);
      for (const field of [
        "ad_account_id",
        "campaign_id",
        "ad_squad_id",
        "creative_id",
        "status",
        "daily_budget_micro",
      ])
        if (body[field] !== undefined)
          same(
            typeof body[field] === "number" ? integer(row[field]) : row[field],
            typeof body[field] === "number" ? String(body[field]) : body[field]
          );
      return {
        ...receipt,
        configuredState:
          row.status === "PAUSED"
            ? ("paused" as const)
            : row.status === "ACTIVE"
              ? ("active" as const)
              : ("unknown" as const),
      };
    });
  }
  async publish(
    secret: ProviderSecret,
    d: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication> {
    const c = d.configuration;
    const campaign = await this.write(
      secret,
      d,
      send,
      "/adaccounts/" + d.accountId + "/campaigns",
      "campaigns",
      "campaign",
      {
        ad_account_id: d.accountId,
        name: d.name,
        status: "PAUSED",
        objective: "BRAND_AWARENESS",
        buy_model: "AUCTION",
        daily_budget_micro: nativeSafe(c.dailyBudgetMicros),
        start_time: c.startTime,
        end_time: c.endTime,
      },
      "campaign"
    );
    const group = await this.write(
      secret,
      d,
      send,
      "/campaigns/" + campaign.externalId + "/adsquads",
      "adsquads",
      "adsquad",
      {
        campaign_id: campaign.externalId,
        name: c.adSquadName,
        status: "PAUSED",
        type: "SNAP_ADS",
        targeting: {
          regulated_content: false,
          demographics: [{ min_age: String(c.minAge) }],
          geos: [{ country_code: c.countryCode }],
        },
        placement_v2: { config: "AUTOMATIC" },
        billing_event: "IMPRESSION",
        bid_strategy: "LOWEST_COST_WITH_MAX_BID",
        bid_micro: nativeSafe(c.bidMicros),
        daily_budget_micro: nativeSafe(c.dailyBudgetMicros),
        start_time: c.startTime,
        end_time: c.endTime,
        optimization_goal: "IMPRESSIONS",
      },
      "ad_group",
      campaign.externalId
    );
    const ad = await this.write(
      secret,
      d,
      send,
      "/adsquads/" + group.externalId + "/ads",
      "ads",
      "ad",
      {
        ad_squad_id: group.externalId,
        creative_id: c.creativeId,
        name: c.adName,
        type: "REMOTE_WEBPAGE",
        status: "PAUSED",
      },
      "ad",
      group.externalId
    );
    return {
      campaignId: campaign.externalId,
      resources: [campaign, group, ad],
    };
  }
  private async rows(
    secret: ProviderSecret,
    d: NativeDraft,
    p: NativePublication
  ) {
    const ids = nativeTree(p, nativeUuid);
    const campaign = await this.read(
      secret,
      "/campaigns/" + ids.campaign.externalId,
      "campaigns",
      "campaign"
    );
    const group = await this.read(
      secret,
      "/adsquads/" + ids.group.externalId,
      "adsquads",
      "adsquad"
    );
    const ad = await this.read(
      secret,
      "/ads/" + ids.ad.externalId,
      "ads",
      "ad"
    );
    same(campaign.id, ids.campaign.externalId);
    same(campaign.ad_account_id, d.accountId);
    same(group.id, ids.group.externalId);
    same(group.campaign_id, campaign.id);
    same(ad.id, ids.ad.externalId);
    same(ad.ad_squad_id, group.id);
    same(ad.creative_id, d.configuration.creativeId);
    return { ids, campaign, group, ad };
  }
  async control(
    secret: ProviderSecret,
    d: NativeDraft,
    p: NativePublication,
    action: "pause" | "resume" | "change_budget",
    budgetMinor: string | null,
    send: NativeSend
  ): Promise<void> {
    const { ids } = await this.rows(secret, d, p);
    if (action === "change_budget") {
      const micros = nativeSafe(
        String(BigInt(nativeInteger(budgetMinor)) * 10000n)
      );
      await this.write(
        secret,
        d,
        send,
        "/adaccounts/" + d.accountId + "/campaigns",
        "campaigns",
        "campaign",
        { id: ids.campaign.externalId, daily_budget_micro: micros },
        "campaign",
        undefined,
        "PUT"
      );
      await this.write(
        secret,
        d,
        send,
        "/campaigns/" + ids.campaign.externalId + "/adsquads",
        "adsquads",
        "adsquad",
        {
          id: ids.group.externalId,
          campaign_id: ids.campaign.externalId,
          daily_budget_micro: micros,
        },
        "ad_group",
        ids.campaign.externalId,
        "PUT"
      );
      return;
    }
    const status = action === "pause" ? "PAUSED" : "ACTIVE";
    const parent = () =>
      this.write(
        secret,
        d,
        send,
        "/adaccounts/" + d.accountId + "/campaigns",
        "campaigns",
        "campaign",
        { id: ids.campaign.externalId, status },
        "campaign",
        undefined,
        "PUT"
      );
    if (action === "pause") await parent();
    await this.write(
      secret,
      d,
      send,
      "/adsquads/" + ids.group.externalId + "/ads",
      "ads",
      "ad",
      {
        id: ids.ad.externalId,
        ad_squad_id: ids.group.externalId,
        creative_id: d.configuration.creativeId,
        status,
      },
      "ad",
      ids.group.externalId,
      "PUT"
    );
    await this.write(
      secret,
      d,
      send,
      "/campaigns/" + ids.campaign.externalId + "/adsquads",
      "adsquads",
      "adsquad",
      {
        id: ids.group.externalId,
        campaign_id: ids.campaign.externalId,
        status,
      },
      "ad_group",
      ids.campaign.externalId,
      "PUT"
    );
    if (action === "resume") await parent();
  }
  async observe(
    secret: ProviderSecret,
    d: NativeDraft,
    p: NativePublication
  ): Promise<NativeObservation> {
    const { campaign, group, ad } = await this.rows(secret, d, p);
    const paused = [campaign, group, ad].every(r => r.status === "PAUSED"),
      active = [campaign, group, ad].every(r => r.status === "ACTIVE");
    const budget = nativeMinor(integer(group.daily_budget_micro));
    if (
      integer(campaign.daily_budget_micro) !== integer(group.daily_budget_micro)
    )
      return { configuration: "unknown", dailyBudgetMinor: null };
    return {
      configuration: paused ? "paused" : active ? "active" : "unknown",
      dailyBudgetMinor: budget,
    };
  }
  async metrics(
    secret: ProviderSecret,
    d: NativeDraft,
    p: NativePublication,
    from: string,
    to: string
  ): Promise<NativeMetrics> {
    reportWindow(from, to);
    await this.rows(secret, d, p);
    const end = new Date(
      Date.parse(to + "T00:00:00Z") + 86400000
    ).toISOString();
    const query = new URLSearchParams({
      granularity: "TOTAL",
      fields: "impressions,swipes,spend",
      start_time: from + "T00:00:00Z",
      end_time: end,
    });
    const row = entity(
      await this.gateway.request(
        origin + "/campaigns/" + p.campaignId + "/stats?" + query,
        { headers: this.headers(secret) }
      ),
      "total_stats",
      "total_stat"
    );
    same(row.id, p.campaignId);
    same(row.type, "CAMPAIGN");
    same(row.granularity, "TOTAL");
    const stats = nativeObject(row.stats);
    return {
      impressions: String(reportInteger(integer(stats.impressions))),
      clicks: String(reportInteger(integer(stats.swipes))),
      costMicros: String(reportInteger(integer(stats.spend))),
      currency: d.currency,
      timeZone: "UTC",
      complete: false,
    };
  }
}
