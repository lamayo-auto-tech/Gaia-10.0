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
} from "./native-support.js";
import { reportInteger, reportMicros, reportWindow } from "./report-formats.js";
const origin = "https://api.linkedin.com/rest";
const accountUrn = (id: string) => "urn:li:sponsoredAccount:" + id;
const groupUrn = (id: string) => "urn:li:sponsoredCampaignGroup:" + id;
const campaignUrn = (id: string) => "urn:li:sponsoredCampaign:" + id;
const creativeId = (v: unknown) =>
  nativeId(v, /^urn:li:sponsoredCreative:[1-9]\d{0,29}$/);
const amount = (minor: string) => {
  const n = BigInt(nativeInteger(minor));
  return String(n / 100n) + "." + String(n % 100n).padStart(2, "0");
};
const same = (a: unknown, b: unknown) => {
  if (a !== b) nativeFail("RESOURCE_NOT_VERIFIED");
};
export class LinkedInPublisher implements NativePublisher {
  readonly provider = "linkedin_ads" as const;
  readonly format = "sponsored_existing_post";
  readonly reportingTimeZone = "UTC";
  readonly validateReportWindow = reportWindow;
  constructor(private readonly gateway: ProviderGateway) {}
  validate(input: unknown): NativeDraft {
    const d = nativeEnvelope(input, this.provider, this.format),
      c = nativeExact(d.configuration, [
        "campaignGroupName",
        "organizationUrn",
        "postUrn",
        "locationUrn",
        "localeCountry",
        "localeLanguage",
        "dailyBudgetMinor",
        "bidMinor",
        "startTime",
        "endTime",
      ]);
    nativeId(d.accountId);
    nativeText(c.campaignGroupName);
    nativeId(c.organizationUrn, /^urn:li:organization:[1-9]\d{0,29}$/);
    nativeId(c.postUrn, /^urn:li:(?:share|ugcPost):[1-9]\d{0,29}$/);
    nativeId(c.locationUrn, /^urn:li:geo:[1-9]\d{0,29}$/);
    if (
      typeof c.localeCountry !== "string" ||
      !/^[A-Z]{2}$/.test(c.localeCountry) ||
      typeof c.localeLanguage !== "string" ||
      !/^[a-z]{2}$/.test(c.localeLanguage)
    )
      nativeFail();
    nativeInteger(c.dailyBudgetMinor);
    nativeInteger(c.bidMinor);
    nativeSchedule(c.startTime, c.endTime);
    return {
      provider: this.provider,
      format: this.format,
      accountId: d.accountId as string,
      name: d.name as string,
      currency: d.currency as string,
      dailyBudgetMinor: c.dailyBudgetMinor as string,
      reservedBudgetMinor: String(
        (BigInt(c.dailyBudgetMinor as string) * 3n + 1n) / 2n
      ),
      configuration: structuredClone(c),
    };
  }
  private headers(secret: ProviderSecret) {
    if (secret.provider !== this.provider || !secret.accessToken)
      return nativeFail("PROVIDER_CREDENTIAL_INVALID");
    return {
      Authorization: "Bearer " + secret.accessToken,
      "LinkedIn-Version": "202610",
      "X-Restli-Protocol-Version": "2.0.0",
      "Content-Type": "application/json",
    };
  }
  private base(d: NativeDraft) {
    return "/adAccounts/" + nativeId(d.accountId);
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
    const account = await this.read(secret, this.base(d));
    same(String(account.id), d.accountId);
    same(account.currency, d.currency);
    same(account.status, "ACTIVE");
    if (action !== "pause" && action !== "sync_metrics") {
      if (Date.parse(String(d.configuration.endTime)) <= Date.now())
        nativeFail("RESOURCE_NOT_VERIFIED");
      const post = await this.read(
        secret,
        "/posts/" + encodeURIComponent(String(d.configuration.postUrn))
      );
      same(post.id, d.configuration.postUrn);
      same(post.author, d.configuration.organizationUrn);
      same(post.lifecycleState, "PUBLISHED");
      same(post.visibility, "PUBLIC");
      if (
        post.adContext !== undefined &&
        nativeObject(post.adContext).dscAdAccount !== undefined
      )
        same(
          nativeObject(post.adContext).dscAdAccount,
          accountUrn(d.accountId)
        );
      const urns = [
        d.configuration.locationUrn,
        "urn:li:locale:" +
          d.configuration.localeLanguage +
          "_" +
          d.configuration.localeCountry,
      ];
      const q = new URLSearchParams({
          q: "urns",
          urns: "List(" + urns.join(",") + ")",
        }),
        target = await this.read(secret, "/adTargetingEntities?" + q);
      const elements = target.elements;
      if (
        !Array.isArray(elements) ||
        urns.some(urn => !elements.some(v => nativeObject(v).urn === urn))
      )
        nativeFail("RESOURCE_NOT_VERIFIED");
    }
    return { id: d.accountId, currency: d.currency, timeZone: "UTC" };
  }
  private async create(
    secret: ProviderSecret,
    d: NativeDraft,
    send: NativeSend,
    collection: string,
    body: Record<string, unknown>,
    kind: string,
    parentId?: string
  ) {
    const path = this.base(d) + "/" + collection,
      payload = { elements: [body] };
    return send(nativeIntent(d, "POST", path, payload), async acknowledge => {
      const r = await this.gateway.request(origin + path, {
        method: "POST",
        headers: { ...this.headers(secret), "X-RestLi-Method": "BATCH_CREATE" },
        body: JSON.stringify(payload),
      });
      if (!Array.isArray(r.elements) || r.elements.length !== 1)
        nativeFail("REMOTE_OUTCOME_UNKNOWN");
      const item = nativeObject(r.elements[0]);
      if (item.status !== 201 || item.error !== undefined)
        nativeFail("REMOTE_OUTCOME_UNKNOWN");
      const id =
        kind === "ad"
          ? creativeId(item.id)
          : nativeId(
              typeof item.id === "number" && Number.isSafeInteger(item.id)
                ? String(item.id)
                : item.id
            );
      const receipt: NativeReceipt = {
        externalId: id,
        kind,
        ...(parentId ? { parentId } : {}),
        configuredState: "unknown",
      };
      await acknowledge?.(receipt);
      const row = await this.read(secret, path + "/" + encodeURIComponent(id));
      this.matchRow(d, kind, row, id, parentId);
      same(row[kind === "ad" ? "intendedStatus" : "status"], "PAUSED");
      return { ...receipt, configuredState: "paused" };
    });
  }
  private matchRow(
    d: NativeDraft,
    kind: string,
    row: Record<string, unknown>,
    id: string,
    parentId?: string
  ) {
    same(String(row.id), id);
    same(row.account, accountUrn(d.accountId));
    if (kind === "campaign") same(row.campaignGroup, groupUrn(parentId!));
    if (kind === "ad") {
      same(row.campaign, campaignUrn(parentId!));
      same(nativeObject(row.content).reference, d.configuration.postUrn);
    }
  }
  async publish(
    secret: ProviderSecret,
    d: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication> {
    const c = d.configuration,
      schedule = {
        start: Date.parse(String(c.startTime)),
        end: Date.parse(String(c.endTime)),
      };
    const group = await this.create(
      secret,
      d,
      send,
      "adCampaignGroups",
      {
        account: accountUrn(d.accountId),
        name: c.campaignGroupName,
        status: "PAUSED",
        runSchedule: schedule,
      },
      "campaign_group"
    );
    const campaign = await this.create(
      secret,
      d,
      send,
      "adCampaigns",
      {
        account: accountUrn(d.accountId),
        campaignGroup: groupUrn(group.externalId),
        associatedEntity: c.organizationUrn,
        name: d.name,
        status: "PAUSED",
        type: "SPONSORED_UPDATES",
        objectiveType: "WEBSITE_VISIT",
        costType: "CPC",
        creativeSelection: "OPTIMIZED",
        dailyBudget: {
          amount: amount(d.dailyBudgetMinor),
          currencyCode: d.currency,
        },
        unitCost: {
          amount: amount(c.bidMinor as string),
          currencyCode: d.currency,
        },
        runSchedule: schedule,
        locale: { country: c.localeCountry, language: c.localeLanguage },
        offsiteDeliveryEnabled: false,
        audienceExpansionEnabled: false,
        targetingCriteria: {
          include: {
            and: [
              { or: { "urn:li:adTargetingFacet:locations": [c.locationUrn] } },
              {
                or: {
                  "urn:li:adTargetingFacet:interfaceLocales": [
                    "urn:li:locale:" + c.localeLanguage + "_" + c.localeCountry,
                  ],
                },
              },
            ],
          },
        },
      },
      "campaign",
      group.externalId
    );
    const ad = await this.create(
      secret,
      d,
      send,
      "creatives",
      {
        campaign: campaignUrn(campaign.externalId),
        content: { reference: c.postUrn },
        intendedStatus: "PAUSED",
      },
      "ad",
      campaign.externalId
    );
    return {
      campaignId: campaign.externalId,
      resources: [group, campaign, ad],
    };
  }
  private ids(p: NativePublication) {
    nativeId(p.campaignId);
    if (!Array.isArray(p.resources) || p.resources.length !== 3)
      return nativeFail("RESOURCE_NOT_VERIFIED");
    const get = (kind: string) => {
      const values = p.resources.filter(r => r.kind === kind);
      if (values.length !== 1) return nativeFail("RESOURCE_NOT_VERIFIED");
      return values[0]!;
    };
    const group = get("campaign_group"),
      campaign = get("campaign"),
      ad = get("ad");
    nativeId(group.externalId);
    nativeId(campaign.externalId);
    creativeId(ad.externalId);
    if (
      group.parentId !== undefined ||
      campaign.externalId !== p.campaignId ||
      campaign.parentId !== group.externalId ||
      ad.parentId !== campaign.externalId ||
      group.externalId === campaign.externalId
    )
      nativeFail("RESOURCE_NOT_VERIFIED");
    return { group, campaign, ad };
  }
  private async rows(
    secret: ProviderSecret,
    d: NativeDraft,
    p: NativePublication
  ) {
    const ids = this.ids(p),
      b = this.base(d),
      group = await this.read(
        secret,
        b + "/adCampaignGroups/" + ids.group.externalId
      ),
      campaign = await this.read(
        secret,
        b + "/adCampaigns/" + ids.campaign.externalId
      ),
      ad = await this.read(
        secret,
        b + "/creatives/" + encodeURIComponent(ids.ad.externalId)
      );
    this.matchRow(d, "campaign_group", group, ids.group.externalId);
    this.matchRow(
      d,
      "campaign",
      campaign,
      ids.campaign.externalId,
      ids.group.externalId
    );
    this.matchRow(d, "ad", ad, ids.ad.externalId, ids.campaign.externalId);
    return { ids, group, campaign, ad };
  }
  private async patch(
    secret: ProviderSecret,
    d: NativeDraft,
    send: NativeSend,
    collection: string,
    id: string,
    body: Record<string, unknown>,
    kind: string,
    parentId?: string
  ) {
    const path = this.base(d) + "/" + collection + "/" + encodeURIComponent(id),
      payload = { patch: { $set: body } };
    await send(nativeIntent(d, "POST", path, payload), async acknowledge => {
      await this.gateway.requestNoContent(origin + path, {
        method: "POST",
        headers: {
          ...this.headers(secret),
          "X-RestLi-Method": "PARTIAL_UPDATE",
        },
        body: JSON.stringify(payload),
      });
      const receipt: NativeReceipt = {
        externalId: id,
        kind,
        ...(parentId ? { parentId } : {}),
        configuredState: "unknown",
      };
      await acknowledge?.(receipt);
      const row = await this.read(secret, path);
      this.matchRow(d, kind, row, id, parentId);
      if (body.status !== undefined) same(row.status, body.status);
      if (body.intendedStatus !== undefined)
        same(row.intendedStatus, body.intendedStatus);
      if (body.dailyBudget) {
        const actual = nativeObject(row.dailyBudget),
          expected = nativeObject(body.dailyBudget);
        same(actual.currencyCode, expected.currencyCode);
        same(
          String(reportMicros(String(actual.amount))),
          String(reportMicros(String(expected.amount)))
        );
      }
      return receipt;
    });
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
      await this.patch(
        secret,
        d,
        send,
        "adCampaigns",
        ids.campaign.externalId,
        {
          dailyBudget: {
            amount: amount(nativeInteger(budgetMinor)),
            currencyCode: d.currency,
          },
        },
        "campaign",
        ids.group.externalId
      );
      return;
    }
    const status = action === "pause" ? "PAUSED" : "ACTIVE",
      root = () =>
        this.patch(
          secret,
          d,
          send,
          "adCampaignGroups",
          ids.group.externalId,
          { status },
          "campaign_group"
        );
    if (action === "pause") await root();
    await this.patch(
      secret,
      d,
      send,
      "creatives",
      ids.ad.externalId,
      { intendedStatus: status },
      "ad",
      ids.campaign.externalId
    );
    await this.patch(
      secret,
      d,
      send,
      "adCampaigns",
      ids.campaign.externalId,
      { status },
      "campaign",
      ids.group.externalId
    );
    if (action === "resume") await root();
  }
  async observe(
    secret: ProviderSecret,
    d: NativeDraft,
    p: NativePublication
  ): Promise<NativeObservation> {
    const { group, campaign, ad } = await this.rows(secret, d, p),
      budget = nativeObject(campaign.dailyBudget);
    same(budget.currencyCode, d.currency);
    const micros = reportMicros(String(budget.amount));
    if (micros <= 0n || micros % 10000n) nativeFail("PROVIDER_UNAVAILABLE");
    return {
      configuration:
        group.status === "PAUSED" &&
        campaign.status === "PAUSED" &&
        ad.intendedStatus === "PAUSED"
          ? "paused"
          : group.status === "ACTIVE" &&
              campaign.status === "ACTIVE" &&
              ad.intendedStatus === "ACTIVE"
            ? "active"
            : "unknown",
      dailyBudgetMinor: String(micros / 10000n),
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
    const date = (s: string) => {
      const [y, m, day] = s.split("-").map(Number);
      return `(year:${y},month:${m},day:${day})`;
    };
    const q = new URLSearchParams({
      q: "analytics",
      pivot: "CAMPAIGN",
      timeGranularity: "ALL",
      dateRange: `(start:${date(from)},end:${date(to)})`,
      campaigns: "List(" + campaignUrn(p.campaignId) + ")",
      fields: "impressions,clicks,costInLocalCurrency,pivotValues",
    });
    const r = await this.gateway.request(origin + "/adAnalytics?" + q, {
      headers: this.headers(secret),
    });
    if (!Array.isArray(r.elements) || r.elements.length !== 1)
      nativeFail("PROVIDER_UNAVAILABLE");
    const row = nativeObject(r.elements[0]);
    if (
      !Array.isArray(row.pivotValues) ||
      row.pivotValues.length !== 1 ||
      row.pivotValues[0] !== campaignUrn(p.campaignId)
    )
      nativeFail("RESOURCE_NOT_VERIFIED");
    const counter = (v: unknown) =>
      reportInteger(
        typeof v === "number" && Number.isSafeInteger(v)
          ? String(v)
          : nativeInteger(v, false)
      );
    return {
      impressions: String(counter(row.impressions)),
      clicks: String(counter(row.clicks)),
      costMicros: String(reportMicros(nativeText(row.costInLocalCurrency))),
      currency: d.currency,
      timeZone: "UTC",
      complete: false,
    };
  }
}
