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
} from "./native-support.js";
import { reportInteger, reportMicros, reportWindow } from "./report-formats.js";
const origin = "https://api-partner.spotify.com/ads/v3";
const languages = new Set([
  "ENGLISH",
  "PORTUGUESE",
  "PORTUGUESE_PORTUGAL",
  "SPANISH",
  "SPANISH_MEXICO",
  "SPANISH_LATAM_CARIBBEAN",
  "FRENCH",
  "GERMAN",
  "ITALIAN",
]);
function same(a: unknown, b: unknown) {
  if (a !== b) nativeFail("RESOURCE_NOT_VERIFIED");
}
export class SpotifyPublisher implements NativePublisher {
  readonly provider = "spotify_ads" as const;
  readonly format = "audio_existing_assets";
  readonly reportingTimeZone = "UTC";
  readonly validateReportWindow = reportWindow;
  constructor(private readonly gateway: ProviderGateway) {}
  validate(input: unknown): NativeDraft {
    const d = nativeEnvelope(input, this.provider, this.format),
      c = nativeExact(d.configuration, [
        "adSetName",
        "adName",
        "advertiserName",
        "tagline",
        "audioAssetId",
        "companionAssetId",
        "logoAssetId",
        "countryCode",
        "minAge",
        "maxAge",
        "dailyBudgetMicros",
        "bidMicros",
        "startTime",
        "endTime",
        "language",
        "landingUrl",
      ]);
    nativeUuid(d.accountId);
    for (const k of ["adSetName", "adName"]) {
      if (nativeText(c[k], 200).trim().length < 2) nativeFail();
    }
    if (
      nativeText(c.advertiserName, 30).trim().length < 2 ||
      nativeText(c.tagline, 40).trim().length < 2
    )
      nativeFail();
    for (const k of ["audioAssetId", "companionAssetId", "logoAssetId"])
      nativeUuid(c[k]);
    if (
      typeof c.countryCode !== "string" ||
      !/^[A-Z]{2}$/.test(c.countryCode) ||
      !languages.has(String(c.language)) ||
      !Number.isInteger(c.minAge) ||
      !Number.isInteger(c.maxAge) ||
      Number(c.minAge) < 18 ||
      Number(c.maxAge) > 65 ||
      Number(c.minAge) > Number(c.maxAge)
    )
      nativeFail();
    nativeSafe(c.dailyBudgetMicros);
    nativeSafe(c.bidMicros);
    nativeSchedule(c.startTime, c.endTime);
    let u: URL;
    try {
      u = new URL(nativeText(c.landingUrl, 2000));
    } catch {
      return nativeFail();
    }
    if (u.protocol !== "https:" || u.username || u.password) nativeFail();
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
  private base(d: NativeDraft) {
    return "/ad_accounts/" + nativeUuid(d.accountId);
  }
  private async read(secret: ProviderSecret, path: string) {
    return this.gateway.request(origin + path, {
      headers: this.headers(secret),
    });
  }
  async preflight(
    secret: ProviderSecret,
    d: NativeDraft,
    action = "publish"
  ): Promise<NativeAccount> {
    same(secret.accountId, d.accountId);
    const account = await this.read(secret, this.base(d));
    same(account.id, d.accountId);
    same(account.currency_code, d.currency);
    same(account.status, "ACTIVE");
    if (
      !["AD_ACCOUNT_ADMIN", "AD_ACCOUNT_CONTRIBUTOR"].includes(
        String(account.ad_account_role)
      )
    )
      nativeFail("RESOURCE_NOT_VERIFIED");
    if (action !== "pause" && action !== "sync_metrics") {
      if (Date.parse(String(d.configuration.endTime)) <= Date.now())
        nativeFail("RESOURCE_NOT_VERIFIED");
      for (const [key, type] of [
        ["audioAssetId", "AUDIO"],
        ["companionAssetId", "IMAGE"],
        ["logoAssetId", "IMAGE"],
      ]) {
        const asset = await this.read(
          secret,
          this.base(d) + "/assets/" + nativeUuid(d.configuration[key!])
        );
        same(asset.id, d.configuration[key!]);
        same(asset.asset_type, type);
        same(asset.status, "READY");
        if (asset.ad_account_id !== undefined)
          same(asset.ad_account_id, d.accountId);
        if (
          type === "AUDIO" &&
          (!Number.isSafeInteger(asset.duration_ms) ||
            Number(asset.duration_ms) <= 0 ||
            Number(asset.duration_ms) > 30000)
        )
          nativeFail("RESOURCE_NOT_VERIFIED");
      }
      const geos = await this.read(
        secret,
        "/targets/geos?" +
          new URLSearchParams({
            country_code: String(d.configuration.countryCode),
            limit: "100",
          })
      );
      if (
        !Array.isArray(geos.geos) ||
        !geos.geos.some(
          v => nativeObject(v).country_code === d.configuration.countryCode
        )
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
    }
    return { id: d.accountId, currency: d.currency, timeZone: "UTC" };
  }
  private async write(
    secret: ProviderSecret,
    d: NativeDraft,
    send: NativeSend,
    path: string,
    body: Record<string, unknown>,
    kind: string,
    parentId?: string,
    method = "POST"
  ) {
    return send(nativeIntent(d, method, path, body), async acknowledge => {
      const r = await this.gateway.request(origin + path, {
        method,
        headers: this.headers(secret),
        body: JSON.stringify(body),
      });
      const receipt = {
        externalId: nativeUuid(r.id),
        kind,
        ...(parentId ? { parentId } : {}),
        configuredState: "unknown" as const,
      };
      await acknowledge?.(receipt);
      if (method === "PATCH") same(r.id, path.split("/").at(-1));
      for (const k of ["campaign_id", "ad_set_id", "delivery", "status"])
        if (body[k] !== undefined) same(r[k], body[k]);
      if (body.budget) {
        const actual = nativeObject(r.budget),
          expected = nativeObject(body.budget);
        same(String(actual.micro_amount), String(expected.micro_amount));
        same(actual.type, expected.type);
        same(actual.currency, d.currency);
      }
      return {
        ...receipt,
        configuredState:
          body.delivery === "OFF" || body.status === "PAUSED"
            ? ("paused" as const)
            : body.delivery === "ON" || body.status === "ACTIVE"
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
    const b = this.base(d),
      c = d.configuration;
    // The create-campaign schema has no status field. Pause the empty root before
    // creating any delivery-capable child; the provider ACK is durable first.
    const root = await this.write(
      secret,
      d,
      send,
      b + "/campaigns",
      {
        name: d.name,
        ad_product: "UNSET",
        delivery_goal_group: "AWARENESS",
        objective: "EVEN_IMPRESSION_DELIVERY",
      },
      "campaign"
    );
    const campaign = await this.write(
      secret,
      d,
      send,
      b + "/campaigns/" + root.externalId,
      { status: "PAUSED" },
      "campaign",
      undefined,
      "PATCH"
    );
    const group = await this.write(
      secret,
      d,
      send,
      b + "/ad_sets",
      {
        name: c.adSetName,
        campaign_id: campaign.externalId,
        start_time: c.startTime,
        end_time: c.endTime,
        budget: {
          micro_amount: nativeSafe(c.dailyBudgetMicros),
          type: "DAILY",
        },
        asset_format: "AUDIO",
        targets: {
          age_ranges: [{ min: c.minAge, max: c.maxAge }],
          geo_targets: { country_code: c.countryCode },
        },
        bid_strategy: "MAX_BID",
        bid_micro_amount: nativeSafe(c.bidMicros),
        pacing: "PACING_EVEN",
        delivery: "OFF",
      },
      "ad_group",
      campaign.externalId
    );
    const ad = await this.write(
      secret,
      d,
      send,
      b + "/ads",
      {
        name: c.adName,
        ad_set_id: group.externalId,
        assets: {
          asset_id: c.audioAssetId,
          companion_asset_id: c.companionAssetId,
          logo_asset_id: c.logoAssetId,
        },
        advertiser_name: c.advertiserName,
        tagline: c.tagline,
        call_to_action: {
          key: "LEARN_MORE",
          language: c.language,
          clickthrough_url: c.landingUrl,
        },
        delivery: "OFF",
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
    const ids = nativeTree(p, nativeUuid),
      b = this.base(d),
      campaign = await this.read(
        secret,
        b + "/campaigns/" + ids.campaign.externalId
      ),
      group = await this.read(secret, b + "/ad_sets/" + ids.group.externalId),
      ad = await this.read(secret, b + "/ads/" + ids.ad.externalId);
    same(campaign.id, ids.campaign.externalId);
    same(group.id, ids.group.externalId);
    same(group.campaign_id, campaign.id);
    same(ad.id, ids.ad.externalId);
    same(ad.ad_set_id, group.id);
    same(nativeObject(ad.assets).asset_id, d.configuration.audioAssetId);
    same(
      nativeObject(ad.assets).companion_asset_id,
      d.configuration.companionAssetId
    );
    same(nativeObject(ad.assets).logo_asset_id, d.configuration.logoAssetId);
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
    const { ids } = await this.rows(secret, d, p),
      b = this.base(d);
    if (action === "change_budget") {
      await this.write(
        secret,
        d,
        send,
        b + "/ad_sets/" + ids.group.externalId,
        {
          budget: {
            micro_amount: nativeSafe(
              String(BigInt(nativeInteger(budgetMinor)) * 10000n)
            ),
            type: "DAILY",
          },
        },
        "ad_group",
        ids.campaign.externalId,
        "PATCH"
      );
      return;
    }
    const parent = () =>
      this.write(
        secret,
        d,
        send,
        b + "/campaigns/" + ids.campaign.externalId,
        { status: action === "pause" ? "PAUSED" : "ACTIVE" },
        "campaign",
        undefined,
        "PATCH"
      );
    if (action === "pause") await parent();
    await this.write(
      secret,
      d,
      send,
      b + "/ads/" + ids.ad.externalId,
      { delivery: action === "pause" ? "OFF" : "ON" },
      "ad",
      ids.group.externalId,
      "PATCH"
    );
    await this.write(
      secret,
      d,
      send,
      b + "/ad_sets/" + ids.group.externalId,
      { delivery: action === "pause" ? "OFF" : "ON" },
      "ad_group",
      ids.campaign.externalId,
      "PATCH"
    );
    if (action === "resume") await parent();
  }
  async observe(
    secret: ProviderSecret,
    d: NativeDraft,
    p: NativePublication
  ): Promise<NativeObservation> {
    const { campaign, group, ad } = await this.rows(secret, d, p),
      b = nativeObject(group.budget);
    same(b.currency, d.currency);
    same(b.type, "DAILY");
    const micros =
      typeof b.micro_amount === "number" && Number.isSafeInteger(b.micro_amount)
        ? String(b.micro_amount)
        : b.micro_amount;
    const budget = nativeMinor(nativeInteger(micros));
    return {
      configuration:
        campaign.status === "PAUSED" &&
        group.delivery === "OFF" &&
        ad.delivery === "OFF"
          ? "paused"
          : campaign.status === "ACTIVE" &&
              group.delivery === "ON" &&
              ad.delivery === "ON"
            ? "active"
            : "unknown",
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
    const q = new URLSearchParams({
      entity_type: "CAMPAIGN",
      entity_ids: p.campaignId,
      granularity: "LIFETIME",
      report_start: from + "T00:00:00Z",
      report_end: to + "T00:00:00Z",
    });
    for (const f of ["IMPRESSIONS", "CLICKS", "SPEND"]) q.append("fields", f);
    const r = await this.gateway.requestExact(
      origin + this.base(d) + "/aggregate_reports/totals?" + q,
      { headers: this.headers(secret) }
    );
    if (
      r.granularity !== "LIFETIME" ||
      !Array.isArray(r.rows) ||
      r.rows.length !== 1 ||
      (r.warnings !== undefined &&
        (!Array.isArray(r.warnings) || r.warnings.length))
    )
      nativeFail("PROVIDER_UNAVAILABLE");
    const stats = nativeObject(r.rows[0]).stats;
    if (!Array.isArray(stats) || stats.length !== 3)
      nativeFail("PROVIDER_UNAVAILABLE");
    const get = (key: string) => {
      const rows = stats.filter(v => nativeObject(v).field_type === key);
      if (rows.length !== 1) return nativeFail("PROVIDER_UNAVAILABLE");
      const value = nativeObject(rows[0]).field_value;
      if (typeof value !== "string") return nativeFail("PROVIDER_UNAVAILABLE");
      return value;
    };
    // v3's schema examples express SPEND as decimal account-currency amounts,
    // unlike BudgetRequest.micro_amount and BidMicroAmount, which are integers.
    return {
      impressions: String(reportInteger(get("IMPRESSIONS"))),
      clicks: String(reportInteger(get("CLICKS"))),
      costMicros: String(reportMicros(get("SPEND"))),
      currency: d.currency,
      timeZone: "UTC",
      complete: false,
    };
  }
}
