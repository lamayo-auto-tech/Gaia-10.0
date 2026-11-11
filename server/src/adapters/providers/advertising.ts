import { ApplicationError } from "../../domain/errors.js";
import { requireCampaignAccess } from "./capabilities.js";
import {
  ProviderFailure,
  ProviderGateway,
  type ProviderSecret,
} from "./gateway.js";
import { PlatformResources, accountId, record, string } from "./resources.js";
import {
  micros,
  decimalUnits,
  dateRange,
  dayInZone,
  type Blueprint,
  type DeliveryTarget,
  type Resource,
} from "../../modules/marketing/domain.js";
export interface Entity {
  provider: "meta" | "google_ads";
  key: string;
  id: string;
  details: Record<string, unknown>;
}
export interface StepResult {
  id: string;
  entities: Entity[];
}
export interface StepExecutor {
  execute(
    key: string,
    label: string,
    request: unknown,
    send: () => Promise<StepResult>
  ): Promise<StepResult>;
}
export interface AdvertisingContext {
  planId: string;
  blueprint: Blueprint;
  target: DeliveryTarget;
  secret: ProviderSecret;
  account: Resource;
  locations: Record<number, Resource[]>;
  images: Record<string, { bytes: Buffer; type: string }>;
}
export interface RemoteStatus {
  state: "paused" | "active" | "completed" | "unknown";
  dailyBudgetMinor: string;
}
export interface InsightRow {
  date: string;
  impressions: string;
  clicks: string;
  costMicros: string;
  conversions: string | null;
  revenueMicros: string | null;
  reach: string | null;
  frequency: string | null;
}
function digits(value: unknown): string {
  const v = string(value);
  if (!/^\d{1,30}$/.test(v))
    throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
  return v;
}
function resourceName(value: unknown): string {
  const v = string(value);
  if (
    !/^customers\/\d+\/(?:campaigns|campaignBudgets|adGroups|adGroupAds|adGroupCriteria|campaignCriteria)\/[0-9~]+$/.test(
      v
    )
  )
    throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
  return v;
}
function configuredState(value: unknown): RemoteStatus["state"] {
  return value === "PAUSED"
    ? "paused"
    : ["ACTIVE", "ENABLED"].includes(String(value))
      ? "active"
      : ["ARCHIVED", "DELETED", "REMOVED"].includes(String(value))
        ? "completed"
        : "unknown";
}
function localTime(day: string, time: string, zone: string) {
  const target = Date.parse(day + "T" + time + "Z");
  let stamp = target;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(stamp);
    const get = (k: string) => parts.find(p => p.type === k)!.value;
    const observed = Date.parse(
      get("year") +
        "-" +
        get("month") +
        "-" +
        get("day") +
        "T" +
        get("hour") +
        ":" +
        get("minute") +
        ":" +
        get("second") +
        "Z"
    );
    stamp += target - observed;
  }
  return new Date(stamp).toISOString();
}
export class Advertising {
  readonly resources: PlatformResources;
  constructor(readonly gateway: ProviderGateway) {
    this.resources = new PlatformResources(gateway);
  }
  private async metaPost(
    secret: ProviderSecret,
    path: string,
    body: Record<string, unknown>
  ) {
    const form = new URLSearchParams();
    for (const [key, value] of Object.entries(body))
      form.set(key, typeof value === "string" ? value : JSON.stringify(value));
    return this.gateway.request("https://graph.facebook.com/v26.0/" + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + secret.accessToken,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
  }
  private async googleMutate(
    secret: ProviderSecret,
    account: string,
    operations: Record<string, unknown>[],
    validateOnly = false
  ) {
    return this.gateway.request(
      "https://googleads.googleapis.com/v26/customers/" +
        accountId("google_ads", account) +
        "/googleAds:mutate",
      {
        method: "POST",
        headers: {
          ...(await this.gateway.googleHeaders(secret)),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mutateOperations: operations,
          partialFailure: false,
          validateOnly,
          responseContentType: "RESOURCE_NAME_ONLY",
        }),
      }
    );
  }
  async publish(
    context: AdvertisingContext,
    steps: StepExecutor
  ): Promise<string> {
    requireCampaignAccess(
      context.secret,
      context.target.provider,
      "create_paused"
    );
    return context.target.provider === "meta"
      ? this.publishMeta(context, steps)
      : this.publishGoogle(context, steps);
  }
  private async publishMeta(c: AdvertisingContext, steps: StepExecutor) {
    const platform = c.blueprint.platforms.find(p => p.provider === "meta")!;
    const account = accountId("meta", c.target.accountId),
      marker = " [GAIA-" + c.planId + "]",
      zone = c.account.timeZone!;
    const create = async (
      key: string,
      label: string,
      path: string,
      body: Record<string, unknown>
    ) =>
      steps.execute("meta:" + key, label, { path, body }, async () => {
        const r = await this.metaPost(c.secret, path, body),
          id = digits(r.id);
        return {
          id,
          entities: [
            { provider: "meta", key, id, details: { name: body.name ?? null } },
          ],
        };
      });
    const campaign = await create(
      "campaign",
      "Criando campanha Meta pausada",
      account + "/campaigns",
      {
        name: c.blueprint.name + marker,
        objective: {
          awareness: "OUTCOME_AWARENESS",
          traffic: "OUTCOME_TRAFFIC",
          leads: "OUTCOME_LEADS",
          sales: "OUTCOME_SALES",
        }[c.blueprint.goal],
        status: "PAUSED",
        special_ad_categories: [],
        daily_budget: platform.dailyBudgetMinor,
        bid_strategy: "LOWEST_COST_WITHOUT_CAP",
        spend_cap: (
          BigInt(platform.dailyBudgetMinor) *
          BigInt(dateRange(c.blueprint.startsOn, c.blueprint.endsOn, 366))
        ).toString(),
      }
    );
    for (const [gi, group] of platform.groups.entries()) {
      const locations = c.locations[gi] ?? [],
        countries = locations
          .filter(v => v.resourceType === "country")
          .map(v => v.id),
        cities = locations
          .filter(v => v.resourceType === "city")
          .map(v => ({ key: v.id })),
        regions = locations
          .filter(v => v.resourceType === "region")
          .map(v => ({ key: v.id }));
      const geo = locations.length
        ? {
            ...(countries.length ? { countries } : {}),
            ...(cities.length ? { cities } : {}),
            ...(regions.length ? { regions } : {}),
          }
        : { countries: group.countryCodes };
      const binding = c.target.groups.find(g => g.groupIndex === gi)!;
      const body: Record<string, unknown> = {
        name: group.name + marker,
        campaign_id: campaign.id,
        billing_event: "IMPRESSIONS",
        optimization_goal:
          c.blueprint.goal === "awareness"
            ? "REACH"
            : ["leads", "sales"].includes(c.blueprint.goal)
              ? "OFFSITE_CONVERSIONS"
              : "LINK_CLICKS",
        status: "PAUSED",
        destination_type: "WEBSITE",
        ...(c.blueprint.startsOn > dayInZone(zone)
          ? { start_time: localTime(c.blueprint.startsOn, "00:00:00", zone) }
          : {}),
        end_time: localTime(c.blueprint.endsOn, "23:59:59", zone),
        targeting: {
          targeting_automation: { advantage_audience: 0 },
          age_min: group.ageMin,
          age_max: group.ageMax,
          geo_locations: geo,
          ...(binding.customAudienceIds.length
            ? {
                custom_audiences: binding.customAudienceIds.map(id => ({ id })),
              }
            : {}),
        },
      };
      if (["leads", "sales"].includes(c.blueprint.goal))
        body.promoted_object = {
          pixel_id: c.target.pixelId,
          custom_event_type: c.blueprint.goal === "sales" ? "PURCHASE" : "LEAD",
        };
      const set = await create(
        "group:" + gi,
        "Criando conjunto " + group.name,
        account + "/adsets",
        body
      );
      for (const [ai, ad] of group.ads.entries()) {
        const assetId = ad.imageAssetId!;
        const image = c.images[assetId];
        if (!image) throw new ApplicationError("MEDIA_INVALID");
        const uploaded = await steps.execute(
          "meta:image:" + assetId,
          "Enviando imagem do anúncio",
          { assetId },
          async () => {
            const r = await this.metaPost(c.secret, account + "/adimages", {
              name: assetId,
              bytes: image.bytes.toString("base64"),
            });
            const imageRows = Object.values(record(r.images)).map(record),
              hash = string(imageRows[0]?.hash, 100);
            if (!/^[a-f0-9]{16,100}$/i.test(hash))
              throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
            return {
              id: hash,
              entities: [
                {
                  provider: "meta",
                  key: "image:" + assetId,
                  id: hash,
                  details: { assetId },
                },
              ],
            };
          }
        );
        const creative = await create(
          "creative:" + gi + ":" + ai,
          "Criando criativo " + ad.name,
          account + "/adcreatives",
          {
            name: ad.name + marker,
            object_story_spec: {
              page_id: c.target.pageId,
              link_data: {
                link: c.blueprint.landingUrl,
                message: ad.primaryText,
                name: ad.headlines[0],
                description: ad.descriptions[0],
                image_hash: uploaded.id,
                call_to_action: {
                  type: ad.callToAction,
                  value: { link: c.blueprint.landingUrl },
                },
              },
            },
          }
        );
        await create(
          "ad:" + gi + ":" + ai,
          "Criando anúncio pausado " + ad.name,
          account + "/ads",
          {
            name: ad.name + marker,
            adset_id: set.id,
            creative: { creative_id: creative.id },
            status: "PAUSED",
          }
        );
      }
    }
    return campaign.id;
  }
  private googleOperations(c: AdvertisingContext) {
    const id = accountId("google_ads", c.target.accountId),
      platform = c.blueprint.platforms.find(p => p.provider === "google_ads")!,
      marker = " [GAIA-" + c.planId + "]";
    const operations: Record<string, unknown>[] = [];
    const keys: { key: string; result: string }[] = [];
    let temporary = -1;
    const temp = (kind: string) =>
      "customers/" + id + "/" + kind + "/" + temporary--;
    const add = (
      operation: string,
      result: string,
      key: string,
      create: Record<string, unknown>
    ) => {
      operations.push({ [operation]: { create } });
      keys.push({ key, result });
    };
    const budget = temp("campaignBudgets"),
      campaign = temp("campaigns");
    add("campaignBudgetOperation", "campaignBudgetResult", "budget", {
      resourceName: budget,
      name: c.blueprint.name + " orçamento" + marker,
      amountMicros: micros(platform.dailyBudgetMinor),
      deliveryMethod: "STANDARD",
      explicitlyShared: false,
    });
    add("campaignOperation", "campaignResult", "campaign", {
      resourceName: campaign,
      name: c.blueprint.name + marker,
      advertisingChannelType: "SEARCH",
      status: "PAUSED",
      campaignBudget: budget,
      manualCpc: {},
      networkSettings: {
        targetGoogleSearch: true,
        targetSearchNetwork: false,
        targetPartnerSearchNetwork: false,
        targetContentNetwork: false,
      },
      containsEuPoliticalAdvertising:
        "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING",
      startDateTime: c.blueprint.startsOn + " 00:00:00",
      endDateTime: c.blueprint.endsOn + " 23:59:59",
    });
    const locations = Array.from(
      new Set(Object.values(c.locations).flatMap(v => v.map(item => item.id)))
    );
    for (const [index, location] of locations.entries())
      add(
        "campaignCriterionOperation",
        "campaignCriterionResult",
        "location:" + index,
        { campaign, location: { geoTargetConstant: location } }
      );
    for (const [gi, group] of platform.groups.entries()) {
      const adGroup = temp("adGroups");
      add("adGroupOperation", "adGroupResult", "group:" + gi, {
        resourceName: adGroup,
        name: group.name + marker,
        campaign,
        status: "PAUSED",
        type: "SEARCH_STANDARD",
        cpcBidMicros: micros(group.maxCpcMinor),
      });
      for (const [ki, keyword] of group.keywords.entries())
        add(
          "adGroupCriterionOperation",
          "adGroupCriterionResult",
          "keyword:" + gi + ":" + ki,
          {
            adGroup,
            status: "ENABLED",
            keyword: { text: keyword.text, matchType: keyword.match },
          }
        );
      for (const [ki, keyword] of group.negativeKeywords.entries())
        add(
          "adGroupCriterionOperation",
          "adGroupCriterionResult",
          "negative:" + gi + ":" + ki,
          {
            adGroup,
            negative: true,
            keyword: { text: keyword, matchType: "PHRASE" },
          }
        );
      for (const [ai, ad] of group.ads.entries())
        add("adGroupAdOperation", "adGroupAdResult", "ad:" + gi + ":" + ai, {
          adGroup,
          status: "PAUSED",
          ad: {
            finalUrls: [c.blueprint.landingUrl],
            responsiveSearchAd: {
              headlines: ad.headlines.map(text => ({ text })),
              descriptions: ad.descriptions.map(text => ({ text })),
            },
          },
        });
    }
    return { operations, keys };
  }
  async validate(c: AdvertisingContext) {
    requireCampaignAccess(c.secret, c.target.provider, "local_validation");
    if (c.target.provider === "google_ads")
      await this.googleMutate(
        c.secret,
        c.target.accountId,
        this.googleOperations(c).operations,
        true
      );
  }
  private async publishGoogle(c: AdvertisingContext, steps: StepExecutor) {
    const { operations, keys } = this.googleOperations(c);
    const result = await steps.execute(
      "google_ads:campaign-tree",
      "Criando campanha Google com grupos e anúncios pausados",
      { operations },
      async () => {
        const r = await this.googleMutate(
            c.secret,
            c.target.accountId,
            operations
          ),
          results = r.mutateOperationResponses;
        if (
          !Array.isArray(results) ||
          results.length !== keys.length ||
          record(r.partialFailureError).code
        )
          throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
        const entities = keys.map((key, index) => ({
          provider: "google_ads" as const,
          key: key.key,
          id: this.accountResource(
            record(record(results[index])[key.result]).resourceName,
            c.target.accountId
          ),
          details: {},
        }));
        const campaign = entities.find(e => e.key === "campaign")!;
        return { id: campaign.id, entities };
      }
    );
    return result.id;
  }
  private accountResource(value: unknown, account: string) {
    const name = resourceName(value);
    if (!name.startsWith("customers/" + accountId("google_ads", account) + "/"))
      throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
    return name;
  }
  async status(
    secret: ProviderSecret,
    provider: "meta" | "google_ads",
    account: string,
    id: string
  ): Promise<RemoteStatus> {
    requireCampaignAccess(secret, provider, "status");
    if (provider === "meta") {
      digits(id);
      const r = await this.resources.meta(secret, id, {
        fields: "id,account_id,status,effective_status,daily_budget",
      });
      if (
        digits(r.account_id) !==
        accountId("google_ads", account.replace(/^act_/, ""))
      )
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      return {
        state: configuredState(r.status),
        dailyBudgetMinor: digits(r.daily_budget),
      };
    }
    resourceName(id);
    const campaignId = id.split("/").at(-1)!;
    digits(campaignId);
    const r = await this.resources.search(
      secret,
      account,
      "SELECT campaign.resource_name, campaign.status, campaign_budget.amount_micros FROM campaign WHERE campaign.id = " +
        campaignId +
        " LIMIT 1"
    );
    const rows = Array.isArray(r.results) ? r.results : [],
      row = record(rows[0]),
      campaign = record(row.campaign);
    if (campaign.resourceName !== id)
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    const budget = BigInt(digits(record(row.campaignBudget).amountMicros));
    return {
      state: configuredState(campaign.status),
      dailyBudgetMinor: ((budget + 9999n) / 10000n).toString(),
    };
  }
  async setStatus(
    secret: ProviderSecret,
    provider: "meta" | "google_ads",
    account: string,
    id: string,
    active: boolean,
    entities: Entity[],
    steps: StepExecutor
  ) {
    requireCampaignAccess(secret, provider, active ? "activate" : "pause");
    if (entities.some(entity => entity.provider !== provider))
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    const status = active
      ? provider === "meta"
        ? "ACTIVE"
        : "ENABLED"
      : "PAUSED";
    const apply = async (entity: Entity, label: string) =>
      steps.execute(
        provider + ":status:" + entity.key,
        label,
        { id: entity.id, status },
        async () => {
          if (provider === "meta") {
            const r = await this.metaPost(secret, digits(entity.id), {
              status,
            });
            if (r.success !== true)
              throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
          } else {
            const name = resourceName(entity.id),
              operation =
                entity.key === "campaign"
                  ? "campaignOperation"
                  : entity.key.startsWith("group:")
                    ? "adGroupOperation"
                    : "adGroupAdOperation";
            await this.googleMutate(secret, account, [
              {
                [operation]: {
                  update: { resourceName: name, status },
                  updateMask: "status",
                },
              },
            ]);
          }
          return { id: entity.id, entities: [] };
        }
      );
    if (active)
      for (const entity of entities.filter(
        v => v.key.startsWith("group:") || v.key.startsWith("ad:")
      ))
        await apply(
          entity,
          "Preparando " +
            (entity.key.startsWith("group:") ? "grupo" : "anúncio")
        );
    await apply(
      { provider, key: "campaign", id, details: {} },
      active ? "Ativando campanha" : "Pausando campanha"
    );
  }
  async setBudget(
    secret: ProviderSecret,
    provider: "meta" | "google_ads",
    account: string,
    id: string,
    amount: string,
    entities: Entity[],
    steps: StepExecutor
  ) {
    requireCampaignAccess(secret, provider, "change_budget");
    if (entities.some(entity => entity.provider !== provider))
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    await steps.execute(
      provider + ":budget",
      "Atualizando orçamento diário",
      { amount },
      async () => {
        if (provider === "meta") {
          const r = await this.metaPost(secret, digits(id), {
            daily_budget: amount,
          });
          if (r.success !== true)
            throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
        } else {
          const budget = entities.find(v => v.key === "budget");
          if (!budget) throw new ApplicationError("RESOURCE_NOT_VERIFIED");
          await this.googleMutate(secret, account, [
            {
              campaignBudgetOperation: {
                update: {
                  resourceName: resourceName(budget.id),
                  amountMicros: micros(amount),
                },
                updateMask: "amount_micros",
              },
            },
          ]);
        }
        return { id, entities: [] };
      }
    );
  }
  async insights(
    secret: ProviderSecret,
    provider: "meta" | "google_ads",
    account: string,
    id: string,
    from: string,
    to: string,
    goal: Blueprint["goal"] = "sales"
  ): Promise<InsightRow[]> {
    requireCampaignAccess(secret, provider, "insights");
    dateRange(from, to, 90);
    const rows: InsightRow[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 20; page++) {
      if (provider === "meta") {
        digits(id);
        const r = await this.resources.meta(secret, id + "/insights", {
          fields:
            "date_start,impressions,clicks,spend,actions,action_values,reach,frequency",
          level: "campaign",
          time_increment: "1",
          time_range: JSON.stringify({ since: from, until: to }),
          limit: "100",
          ...(cursor ? { after: cursor } : {}),
        });
        if (!Array.isArray(r.data))
          throw new ApplicationError("PROVIDER_UNAVAILABLE");
        for (const item of r.data.map(record)) {
          const actions = Array.isArray(item.actions)
              ? item.actions.map(record)
              : [],
            values = Array.isArray(item.action_values)
              ? item.action_values.map(record)
              : [];
          const kind = goal === "leads" ? "lead" : "purchase",
            fallback = "offsite_conversion.fb_pixel_" + kind;
          const conversion =
            actions.find(v => v.action_type === kind) ??
            actions.find(v => v.action_type === fallback);
          const revenue =
            values.find(v => v.action_type === kind) ??
            values.find(v => v.action_type === fallback);
          rows.push({
            date: string(item.date_start, 10),
            impressions: digits(item.impressions),
            clicks: digits(item.clicks),
            costMicros: decimalUnits(item.spend),
            conversions: conversion ? string(conversion.value, 40) : null,
            revenueMicros: revenue ? decimalUnits(revenue.value) : null,
            reach: item.reach === undefined ? null : digits(item.reach),
            frequency:
              item.frequency === undefined ? null : string(item.frequency, 40),
          });
        }
        cursor = record(r.paging).next
          ? string(record(record(r.paging).cursors).after, 4096)
          : undefined;
        if (record(r.paging).next && !cursor)
          throw new ApplicationError("PROVIDER_UNAVAILABLE");
      } else {
        const campaign = resourceName(id).split("/").at(-1)!;
        digits(campaign);
        const r = await this.resources.search(
          secret,
          account,
          "SELECT segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value FROM campaign WHERE campaign.id = " +
            campaign +
            " AND segments.date BETWEEN '" +
            from +
            "' AND '" +
            to +
            "' ORDER BY segments.date",
          cursor
        );
        if (!Array.isArray(r.results) && r.results !== undefined)
          throw new ApplicationError("PROVIDER_UNAVAILABLE");
        for (const item of (Array.isArray(r.results) ? r.results : []).map(
          record
        )) {
          if (!item.metrics || typeof item.metrics !== "object")
            throw new ApplicationError("PROVIDER_UNAVAILABLE");
          const m = record(item.metrics),
            segments = record(item.segments);
          rows.push({
            date: string(segments.date, 10),
            impressions: digits(m.impressions ?? "0"),
            clicks: digits(m.clicks ?? "0"),
            costMicros: digits(m.costMicros ?? "0"),
            conversions:
              m.conversions === undefined ? null : String(m.conversions),
            revenueMicros:
              m.conversionsValue === undefined
                ? null
                : decimalUnits(m.conversionsValue),
            reach: null,
            frequency: null,
          });
        }
        cursor =
          typeof r.nextPageToken === "string" ? r.nextPageToken : undefined;
      }
      if (!cursor) return rows;
    }
    throw new ApplicationError("PROVIDER_UNAVAILABLE");
  }
}
