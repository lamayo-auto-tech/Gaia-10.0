import type { ProviderGateway, ProviderSecret } from "./gateway.js";
import type {
  NativeAccount,
  NativeDraft,
  NativeMetrics,
  NativeObservation,
  NativePublication,
  NativePublisher,
  NativeReceipt,
  NativeSend,
} from "./native-types.js";
import {
  nativeEnvelope,
  nativeExact,
  nativeFail,
  nativeId,
  nativeInteger,
  nativeIntent,
  nativeObject,
  nativeSchedule,
  nativeText,
  nativeTree,
  nativeZone,
} from "./native-support.js";
import { reportInteger, reportMicros, reportWindow } from "./report-formats.js";
const origin = "https://business-api.tiktok.com/open_api/v1.3/";
const ages = new Set([
  "AGE_18_24",
  "AGE_25_34",
  "AGE_35_44",
  "AGE_45_54",
  "AGE_55_100",
]);
const same = (a: unknown, b: unknown) => {
  if (a !== b) nativeFail("RESOURCE_NOT_VERIFIED");
};
const decimal = (minor: string) => {
  const n = BigInt(nativeInteger(minor));
  return String(n / 100n) + "." + String(n % 100n).padStart(2, "0");
};
function bodyWithMoney(
  body: Record<string, unknown>,
  money: Record<string, string> = {}
) {
  const plain = JSON.stringify(body);
  return (
    plain.slice(0, -1) +
    Object.entries(money)
      .map(([k, v]) => "," + JSON.stringify(k) + ":" + decimal(v))
      .join("") +
    "}"
  );
}
function localDate(value: unknown, zone: unknown) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: nativeZone(zone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(String(value)));
  const get = (key: string) => p.find(x => x.type === key)!.value;
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}
export class TikTokTrafficPublisher implements NativePublisher {
  readonly provider = "tiktok_ads" as const;
  readonly format = "traffic_video_existing_assets";
  readonly validateReportWindow = reportWindow;
  constructor(private readonly gateway: ProviderGateway) {}
  validate(input: unknown): NativeDraft {
    const d = nativeEnvelope(input, this.provider, this.format),
      c = nativeExact(d.configuration, [
        "groupName",
        "adName",
        "dailyBudgetMinor",
        "bidMinor",
        "videoId",
        "imageId",
        "identityId",
        "locationIds",
        "ageGroups",
        "timeZone",
        "startTime",
        "endTime",
        "adText",
        "landingPageUrl",
        "specialIndustries",
      ]);
    nativeId(d.accountId);
    nativeText(c.groupName, 512);
    nativeText(c.adName, 512);
    nativeText(c.videoId, 256);
    nativeText(c.imageId, 256);
    nativeText(c.identityId, 256);
    nativeInteger(c.dailyBudgetMinor);
    nativeInteger(c.bidMinor);
    if (
      !["USD", "BRL"].includes(String(d.currency)) ||
      BigInt(c.dailyBudgetMinor as string) < 5000n ||
      BigInt(c.dailyBudgetMinor as string) >= 1000000000n
    )
      nativeFail();
    if (
      !Array.isArray(c.locationIds) ||
      c.locationIds.length < 1 ||
      c.locationIds.length > 20 ||
      new Set(c.locationIds).size !== c.locationIds.length
    )
      nativeFail();
    c.locationIds.forEach(v => nativeId(v));
    if (
      !Array.isArray(c.ageGroups) ||
      c.ageGroups.length < 1 ||
      c.ageGroups.length > 5 ||
      new Set(c.ageGroups).size !== c.ageGroups.length ||
      c.ageGroups.some(v => !ages.has(String(v)))
    )
      nativeFail();
    if (
      !Array.isArray(c.specialIndustries) ||
      c.specialIndustries.length > 3 ||
      new Set(c.specialIndustries).size !== c.specialIndustries.length ||
      c.specialIndustries.some(
        v => !["HOUSING", "CREDIT", "EMPLOYMENT"].includes(String(v))
      )
    )
      nativeFail();
    nativeZone(c.timeZone);
    nativeSchedule(c.startTime, c.endTime);
    nativeText(c.adText, 100);
    let u: URL;
    try {
      u = new URL(nativeText(c.landingPageUrl, 2000));
    } catch {
      return nativeFail();
    }
    if (u.protocol !== "https:" || u.username || u.password || u.hash)
      nativeFail();
    return {
      provider: this.provider,
      format: this.format,
      accountId: d.accountId as string,
      name: d.name as string,
      currency: d.currency as string,
      dailyBudgetMinor: c.dailyBudgetMinor as string,
      configuration: structuredClone(c),
    };
  }
  private headers(s: ProviderSecret) {
    if (s.provider !== this.provider || !s.accessToken)
      return nativeFail("PROVIDER_CREDENTIAL_INVALID");
    return {
      "Access-Token": s.accessToken,
      "Content-Type": "application/json",
    };
  }
  private async response(
    s: ProviderSecret,
    d: NativeDraft,
    path: string,
    query: Record<string, unknown> = {},
    body?: string
  ) {
    same(s.accountId, d.accountId);
    const q = new URLSearchParams(
      Object.entries({ advertiser_id: d.accountId, ...query }).map(([k, v]) => [
        k,
        typeof v === "string" ? v : JSON.stringify(v),
      ])
    );
    const r = await this.gateway.requestExact(
      origin + path + "/" + (body === undefined ? "?" + q : ""),
      {
        headers: this.headers(s),
        method: body === undefined ? "GET" : "POST",
        ...(body === undefined ? {} : { body }),
      }
    );
    if (r.code !== "0") {
      const code = String(r.code);
      if (["40001", "40104", "40105", "40106"].includes(code))
        nativeFail("PROVIDER_CREDENTIAL_INVALID");
      if (["40002", "40100"].includes(code))
        nativeFail("PROVIDER_PERMISSION_MISSING");
      if (code === "40102") nativeFail("RATE_LIMITED");
      nativeFail(
        body === undefined ? "PROVIDER_UNAVAILABLE" : "REMOTE_OUTCOME_UNKNOWN"
      );
    }
    return nativeObject(r.data);
  }
  async preflight(
    secret: ProviderSecret,
    d: NativeDraft,
    action = "publish"
  ): Promise<NativeAccount> {
    const verified = await this.gateway.verify(secret);
    if (verified.hasMore || verified.accounts.length !== 1)
      nativeFail("RESOURCE_NOT_VERIFIED");
    const a = verified.accounts[0]!;
    same(a.id, d.accountId);
    same(a.currency, d.currency);
    same(a.timeZone, d.configuration.timeZone);
    const timeZone = nativeZone(a.timeZone);
    if (action !== "pause" && action !== "sync_metrics") {
      if (Date.parse(String(d.configuration.endTime)) <= Date.now())
        nativeFail("RESOURCE_NOT_VERIFIED");
      const c = d.configuration,
        v = await this.response(secret, d, "file/video/ad/info", {
          video_ids: [c.videoId],
        }),
        i = await this.response(secret, d, "file/image/ad/info", {
          image_ids: [c.imageId],
        });
      if (
        !Array.isArray(v.list) ||
        v.list.length !== 1 ||
        !Array.isArray(i.list) ||
        i.list.length !== 1
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
      const video = nativeObject(v.list[0]),
        image = nativeObject(i.list[0]);
      same(video.video_id, c.videoId);
      same(image.image_id, c.imageId);
      same(video.displayable, true);
      if (
        !Array.isArray(video.allowed_placements) ||
        !video.allowed_placements.includes("PLACEMENT_TIKTOK")
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
      const w = BigInt(nativeInteger(String(video.width))),
        h = BigInt(nativeInteger(String(video.height))),
        iw = BigInt(nativeInteger(String(image.width))),
        ih = BigInt(nativeInteger(String(image.height)));
      if (w * ih !== h * iw) nativeFail("RESOURCE_NOT_VERIFIED");
      const identity = await this.response(secret, d, "identity/get", {
        identity_type: "CUSTOMIZED_USER",
        page_size: 100,
      });
      if (
        !Array.isArray(identity.identity_list) ||
        !identity.identity_list.some(v => {
          const row = nativeObject(v);
          return (
            row.identity_id === c.identityId &&
            row.identity_type === "CUSTOMIZED_USER"
          );
        })
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
      const regions = await this.response(secret, d, "search/region");
      const regionList = regions.region_list;
      if (
        !Array.isArray(regionList) ||
        (c.locationIds as string[]).some(
          id => !regionList.some(v => nativeObject(v).region_id === id)
        )
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
    }
    return { id: d.accountId, currency: d.currency, timeZone };
  }
  private async resource(
    s: ProviderSecret,
    d: NativeDraft,
    kind: string,
    id: string,
    parentId?: string,
    campaignId?: string
  ) {
    const field = kind + "_id",
      r = await this.response(s, d, kind + "/get", {
        filtering: { [kind + "_ids"]: [id] },
        page_size: 100,
      });
    if (!Array.isArray(r.list) || r.list.length !== 1)
      nativeFail("RESOURCE_NOT_VERIFIED");
    const row = nativeObject(r.list[0]);
    same(row[field], id);
    same(row.advertiser_id, d.accountId);
    if (parentId)
      same(row[kind === "ad" ? "adgroup_id" : "campaign_id"], parentId);
    if (campaignId && kind === "ad") same(row.campaign_id, campaignId);
    return row;
  }
  private async write(
    s: ProviderSecret,
    d: NativeDraft,
    send: NativeSend,
    path: string,
    body: Record<string, unknown>,
    money: Record<string, string>,
    kind: string,
    parentId?: string,
    id?: string,
    campaignId?: string
  ) {
    const serialized = bodyWithMoney(
      { advertiser_id: d.accountId, ...body },
      money
    );
    return send(
      nativeIntent(d, "POST", "/open_api/v1.3/" + path + "/", serialized),
      async acknowledge => {
        const r = await this.response(s, d, path, {}, serialized),
          field = kind + "_id";
        let externalId = id;
        if (path.endsWith("status/update")) {
          const list = r[kind + "_ids"];
          if (
            !Array.isArray(list) ||
            list.length !== 1 ||
            list[0] !== id ||
            r.status !== body.operation_status ||
            (r.error_list !== undefined &&
              (!Array.isArray(r.error_list) || r.error_list.length))
          )
            nativeFail("REMOTE_OUTCOME_UNKNOWN");
        } else if (kind === "ad") {
          if (!Array.isArray(r.ad_ids) || r.ad_ids.length !== 1)
            nativeFail("REMOTE_OUTCOME_UNKNOWN");
          externalId = nativeId(r.ad_ids[0]);
        } else {
          externalId = nativeId(r[field]);
          if (id) same(externalId, id);
        }
        const receipt: NativeReceipt = {
          externalId: nativeId(externalId),
          kind: kind === "adgroup" ? "ad_group" : kind,
          ...(parentId ? { parentId } : {}),
          configuredState: "unknown",
        };
        await acknowledge?.(receipt);
        const actual = await this.resource(
          s,
          d,
          kind,
          receipt.externalId,
          parentId,
          campaignId
        );
        const status =
          body.operation_status ??
          (kind === "ad"
            ? nativeObject((body.creatives as unknown[])[0]).operation_status
            : undefined);
        if (status !== undefined) same(actual.operation_status, status);
        if (money.budget) {
          const n = reportMicros(String(actual.budget));
          same(String(n), String(BigInt(money.budget) * 10000n));
        }
        return {
          ...receipt,
          configuredState:
            actual.operation_status === "DISABLE"
              ? ("paused" as const)
              : actual.operation_status === "ENABLE"
                ? ("active" as const)
                : ("unknown" as const),
        };
      }
    );
  }
  async publish(
    s: ProviderSecret,
    d: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication> {
    const c = d.configuration,
      campaign = await this.write(
        s,
        d,
        send,
        "campaign/create",
        {
          campaign_name: d.name,
          objective_type: "TRAFFIC",
          budget_mode: "BUDGET_MODE_DAY",
          operation_status: "DISABLE",
          special_industries: c.specialIndustries,
        },
        { budget: d.dailyBudgetMinor },
        "campaign"
      );
    const group = await this.write(
      s,
      d,
      send,
      "adgroup/create",
      {
        campaign_id: campaign.externalId,
        adgroup_name: c.groupName,
        promotion_type: "WEBSITE",
        placement_type: "PLACEMENT_TYPE_NORMAL",
        placements: ["PLACEMENT_TIKTOK"],
        location_ids: c.locationIds,
        age_groups: c.ageGroups,
        gender: "GENDER_UNLIMITED",
        budget_mode: "BUDGET_MODE_DAY",
        schedule_type: "SCHEDULE_START_END",
        schedule_start_time: localDate(c.startTime, c.timeZone),
        schedule_end_time: localDate(c.endTime, c.timeZone),
        optimization_goal: "CLICK",
        billing_event: "CPC",
        bid_type: "BID_TYPE_CUSTOM",
        pacing: "PACING_MODE_SMOOTH",
        operation_status: "DISABLE",
      },
      { budget: d.dailyBudgetMinor, bid_price: c.bidMinor as string },
      "adgroup",
      campaign.externalId
    );
    const ad = await this.write(
      s,
      d,
      send,
      "ad/create",
      {
        adgroup_id: group.externalId,
        creatives: [
          {
            ad_name: c.adName,
            ad_format: "SINGLE_VIDEO",
            identity_type: "CUSTOMIZED_USER",
            identity_id: c.identityId,
            video_id: c.videoId,
            image_ids: [c.imageId],
            ad_text: c.adText,
            landing_page_url: c.landingPageUrl,
            call_to_action: "LEARN_MORE",
            operation_status: "DISABLE",
          },
        ],
      },
      {},
      "ad",
      group.externalId,
      undefined,
      campaign.externalId
    );
    return {
      campaignId: campaign.externalId,
      resources: [campaign, group, ad],
    };
  }
  private async rows(s: ProviderSecret, d: NativeDraft, p: NativePublication) {
    const ids = nativeTree(p, nativeId),
      campaign = await this.resource(s, d, "campaign", ids.campaign.externalId),
      group = await this.resource(
        s,
        d,
        "adgroup",
        ids.group.externalId,
        ids.campaign.externalId
      ),
      ad = await this.resource(
        s,
        d,
        "ad",
        ids.ad.externalId,
        ids.group.externalId,
        ids.campaign.externalId
      );
    same(ad.video_id, d.configuration.videoId);
    same(ad.identity_id, d.configuration.identityId);
    return { ids, campaign, group, ad };
  }
  async control(
    s: ProviderSecret,
    d: NativeDraft,
    p: NativePublication,
    action: "pause" | "resume" | "change_budget",
    budgetMinor: string | null,
    send: NativeSend
  ): Promise<void> {
    const { ids } = await this.rows(s, d, p);
    if (action === "change_budget") {
      const budget = nativeInteger(budgetMinor);
      await this.write(
        s,
        d,
        send,
        "campaign/update",
        { campaign_id: ids.campaign.externalId },
        { budget },
        "campaign",
        undefined,
        ids.campaign.externalId
      );
      await this.write(
        s,
        d,
        send,
        "adgroup/update",
        { adgroup_id: ids.group.externalId },
        { budget },
        "adgroup",
        ids.campaign.externalId,
        ids.group.externalId
      );
      return;
    }
    const status = action === "pause" ? "DISABLE" : "ENABLE",
      parent = () =>
        this.write(
          s,
          d,
          send,
          "campaign/status/update",
          { campaign_ids: [ids.campaign.externalId], operation_status: status },
          {},
          "campaign",
          undefined,
          ids.campaign.externalId
        );
    if (action === "pause") await parent();
    await this.write(
      s,
      d,
      send,
      "ad/status/update",
      { ad_ids: [ids.ad.externalId], operation_status: status },
      {},
      "ad",
      ids.group.externalId,
      ids.ad.externalId,
      ids.campaign.externalId
    );
    await this.write(
      s,
      d,
      send,
      "adgroup/status/update",
      { adgroup_ids: [ids.group.externalId], operation_status: status },
      {},
      "adgroup",
      ids.campaign.externalId,
      ids.group.externalId
    );
    if (action === "resume") await parent();
  }
  async observe(
    s: ProviderSecret,
    d: NativeDraft,
    p: NativePublication
  ): Promise<NativeObservation> {
    const { campaign, group, ad } = await this.rows(s, d, p),
      budget = reportMicros(String(group.budget));
    if (
      budget % 10000n ||
      budget <= 0n ||
      budget !== reportMicros(String(campaign.budget))
    )
      return { configuration: "unknown", dailyBudgetMinor: null };
    return {
      configuration: [campaign, group, ad].every(
        v => v.operation_status === "DISABLE"
      )
        ? "paused"
        : [campaign, group, ad].every(v => v.operation_status === "ENABLE")
          ? "active"
          : "unknown",
      dailyBudgetMinor: String(budget / 10000n),
    };
  }
  async metrics(
    s: ProviderSecret,
    d: NativeDraft,
    p: NativePublication,
    from: string,
    to: string
  ): Promise<NativeMetrics> {
    reportWindow(from, to);
    await this.rows(s, d, p);
    const r = await this.response(s, d, "report/integrated/get", {
      service_type: "AUCTION",
      report_type: "BASIC",
      data_level: "AUCTION_CAMPAIGN",
      dimensions: ["campaign_id"],
      metrics: ["impressions", "clicks", "spend", "currency"],
      start_date: from,
      end_date: to,
      filtering: [
        {
          field_name: "campaign_ids",
          filter_type: "IN",
          filter_value: JSON.stringify([p.campaignId]),
        },
      ],
      page: 1,
      page_size: 1000,
    });
    const page = nativeObject(r.page_info);
    if (
      !Array.isArray(r.list) ||
      r.list.length !== 1 ||
      String(page.total_number) !== "1" ||
      String(page.total_page) !== "1"
    )
      nativeFail("PROVIDER_UNAVAILABLE");
    const row = nativeObject(r.list[0]);
    same(nativeObject(row.dimensions).campaign_id, p.campaignId);
    const m = nativeObject(row.metrics);
    same(m.currency, d.currency);
    return {
      impressions: String(reportInteger(nativeText(m.impressions))),
      clicks: String(reportInteger(nativeText(m.clicks))),
      costMicros: String(reportMicros(nativeText(m.spend))),
      currency: d.currency,
      timeZone: nativeZone(d.configuration.timeZone),
      complete: false,
    };
  }
}
