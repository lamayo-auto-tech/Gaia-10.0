import { createHash } from "node:crypto";
import { ApplicationError } from "../../domain/errors.js";
import { ProviderGateway, type ProviderSecret } from "./gateway.js";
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
  pinterestAdRequest,
  pinterestCampaignRequest,
  pinterestGroupRequest,
  pinterestPausedReceipt,
  type PinterestConsiderationSpec,
} from "./pinterest-native.js";

// Official Pinterest OpenAPI 5.28.0, pinned in PINTEREST-5.28.0.md.
// No provider idempotency header exists in that contract. Intent keys are local.
const origin = "https://api.pinterest.com";
const currencies = new Set([
  "USD",
  "GBP",
  "CAD",
  "EUR",
  "AUD",
  "NZD",
  "SEK",
  "ILS",
  "CHF",
  "HKD",
  "SGD",
  "NOK",
  "DKK",
  "PLN",
  "RON",
  "HUF",
  "CZK",
  "BRL",
  "MXN",
  "ARS",
  "COP",
  "INR",
  "TRY",
]);
const envelope = [
  "provider",
  "format",
  "accountId",
  "name",
  "currency",
  "configuration",
];
const configurationKeys = [
  "groupName",
  "adName",
  "pinId",
  "locationCodes",
  "dailyBudgetMicros",
  "bidMicros",
  "startTime",
  "endTime",
];
function fail(
  code:
    | "INVALID_INPUT"
    | "RESOURCE_NOT_VERIFIED"
    | "PROVIDER_UNAVAILABLE"
    | "REMOTE_OUTCOME_UNKNOWN" = "INVALID_INPUT"
): never {
  throw new ApplicationError(code);
}
function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  const result = record(value);
  if (
    !result ||
    Object.keys(result).length !== keys.length ||
    keys.some(key => !Object.hasOwn(result, key))
  )
    fail();
  return result;
}
function id(value: unknown, max = 18): string {
  if (
    typeof value !== "string" ||
    !new RegExp(`^[1-9]\\d{0,${max - 1}}$`).test(value)
  )
    fail();
  return value;
}
function title(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 255) fail();
  return value;
}
function positiveMicros(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d{0,15}$/.test(value) ||
    BigInt(value) > BigInt(Number.MAX_SAFE_INTEGER)
  )
    fail();
  return value;
}
function minorFromMicros(value: unknown): string {
  const micros = BigInt(positiveMicros(value));
  if (micros % 10_000n !== 0n) fail();
  return (micros / 10_000n).toString();
}
function microsFromMinor(value: unknown): number {
  if (typeof value !== "string" || !/^[1-9]\d{0,11}$/.test(value)) fail();
  return Number(positiveMicros((BigInt(value) * 10_000n).toString()));
}
function timeZone(value: unknown): string {
  if (typeof value !== "string" || value.length > 100)
    fail("RESOURCE_NOT_VERIFIED");
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format();
  } catch {
    fail("RESOURCE_NOT_VERIFIED");
  }
  return value;
}
function configuration(draft: NativeDraft): PinterestConsiderationSpec {
  const c = draft.configuration;
  return {
    accountId: draft.accountId,
    campaignName: draft.name,
    groupName: c.groupName as string,
    adName: c.adName as string,
    pinId: c.pinId as string,
    locationCodes: c.locationCodes as string[],
    dailyBudgetMicros: c.dailyBudgetMicros as string,
    bidMicros: c.bidMicros as string,
    startTime: c.startTime as number,
    endTime: c.endTime as number,
  };
}
function publicationIds(publication: NativePublication) {
  const campaignId = id(publication.campaignId);
  if (
    !Array.isArray(publication.resources) ||
    publication.resources.length !== 3
  )
    fail();
  const one = (kind: string) => {
    const found = publication.resources.filter(
      resource => resource.kind === kind
    );
    if (found.length !== 1) fail();
    id(found[0]!.externalId);
    return found[0]!;
  };
  const campaign = one("campaign"),
    group = one("ad_group"),
    ad = one("ad");
  if (
    campaign.externalId !== campaignId ||
    campaign.parentId !== undefined ||
    group.parentId !== campaignId ||
    ad.parentId !== group.externalId ||
    new Set([campaignId, group.externalId, ad.externalId]).size !== 3
  )
    fail();
  return { campaignId, groupId: group.externalId, adId: ad.externalId };
}
function owned(value: unknown, expected: Record<string, string>) {
  const result = record(value);
  if (
    !result ||
    Object.entries(expected).some(
      ([key, expectedValue]) => result[key] !== expectedValue
    )
  )
    fail("RESOURCE_NOT_VERIFIED");
  return result;
}
function batchReceipt(
  value: unknown,
  expected: Record<string, unknown>,
  kind: string,
  parentId?: string
): NativeReceipt {
  const root = record(value),
    items = root?.items;
  const item =
    Array.isArray(items) && items.length === 1 ? record(items[0]) : undefined;
  const data = record(item?.data);
  if (
    !data ||
    // AdBatchItem.exceptions is an Error object, unlike campaign/group arrays.
    (kind === "ad" && item?.exceptions !== undefined) ||
    (item?.exceptions !== undefined &&
      (!Array.isArray(item.exceptions) || item.exceptions.length !== 0)) ||
    Object.entries(expected).some(
      ([key, expectedValue]) => data[key] !== expectedValue
    ) ||
    typeof data.id !== "string" ||
    !/^[1-9]\d{0,17}$/.test(data.id)
  )
    fail("REMOTE_OUTCOME_UNKNOWN");
  return {
    externalId: data.id,
    kind,
    ...(parentId ? { parentId } : {}),
    configuredState:
      data.status === "PAUSED"
        ? "paused"
        : data.status === "ACTIVE"
          ? "active"
          : "unknown",
  };
}
function metricInteger(value: unknown): string {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
    return String(value);
  if (typeof value === "string" && /^(0|[1-9]\d{0,39})$/.test(value))
    return value;
  fail("PROVIDER_UNAVAILABLE");
}
function date(value: unknown): number {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail();
  const result = Date.parse(value + "T00:00:00Z");
  if (
    !Number.isFinite(result) ||
    new Date(result).toISOString().slice(0, 10) !== value
  )
    fail();
  return result;
}

export class PinterestPublisher implements NativePublisher {
  readonly reportingTimeZone = "UTC";
  readonly provider = "pinterest_ads" as const;
  readonly format = "CONSIDERATION";
  constructor(private readonly gateway: ProviderGateway) {}

  validate(input: unknown): NativeDraft {
    const root = exact(input, envelope);
    if (
      root.provider !== this.provider ||
      root.format !== this.format ||
      typeof root.currency !== "string" ||
      !currencies.has(root.currency)
    )
      fail();
    const c = exact(root.configuration, configurationKeys);
    const normalized: NativeDraft = {
      provider: this.provider,
      format: this.format,
      accountId: id(root.accountId),
      name: title(root.name),
      currency: root.currency,
      dailyBudgetMinor: minorFromMicros(c.dailyBudgetMicros),
      configuration: {
        groupName: title(c.groupName),
        adName: title(c.adName),
        pinId: id(c.pinId, 40),
        locationCodes: Array.isArray(c.locationCodes)
          ? [...c.locationCodes]
          : c.locationCodes,
        dailyBudgetMicros: positiveMicros(c.dailyBudgetMicros),
        bidMicros: positiveMicros(c.bidMicros),
        startTime: c.startTime,
        endTime: c.endTime,
      },
    };
    // Reuse the verified request preparer's schedule/targeting validation.
    pinterestCampaignRequest(configuration(normalized));
    return normalized;
  }
  private checked(draft: NativeDraft): NativeDraft {
    const root = exact(draft, [...envelope, "dailyBudgetMinor"]);
    const input = Object.fromEntries(envelope.map(key => [key, root[key]]));
    const normalized = this.validate(input);
    if (draft.dailyBudgetMinor !== normalized.dailyBudgetMinor) fail();
    return normalized;
  }
  private headers(secret: ProviderSecret, draft: NativeDraft) {
    if (
      secret.provider !== this.provider ||
      secret.accountId !== draft.accountId
    )
      fail("RESOURCE_NOT_VERIFIED");
    if (
      !secret.accessToken ||
      secret.accessToken.length > 8192 ||
      /[\r\n]/.test(secret.accessToken)
    )
      throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
    return {
      Authorization: "Bearer " + secret.accessToken,
      "Content-Type": "application/json",
    };
  }
  private async get(
    secret: ProviderSecret,
    draft: NativeDraft,
    path: string
  ): Promise<unknown> {
    return this.gateway.requestValue(origin + path, {
      headers: this.headers(secret, draft),
    });
  }
  private async account(
    secret: ProviderSecret,
    draft: NativeDraft
  ): Promise<NativeAccount> {
    const account = owned(
      await this.get(secret, draft, `/v5/ad_accounts/${draft.accountId}`),
      { id: draft.accountId, currency: draft.currency }
    );
    return {
      id: draft.accountId,
      currency: draft.currency,
      timeZone: timeZone(account.time_zone),
    };
  }
  async preflight(
    secret: ProviderSecret,
    input: NativeDraft,
    action?: string
  ): Promise<NativeAccount> {
    const draft = this.checked(input),
      spec = configuration(draft);
    const account = await this.account(secret, draft);
    if (action === "pause") return account;
    const pin = owned(
      await this.get(
        secret,
        draft,
        `/v5/pins/${spec.pinId}?ad_account_id=${draft.accountId}`
      ),
      { id: spec.pinId }
    );
    // GET also allows group-board access. Require ownership for this supported format.
    if (
      pin.is_owner !== true ||
      pin.is_standard !== true ||
      pin.creative_type !== "REGULAR"
    )
      fail("RESOURCE_NOT_VERIFIED");
    const options = await this.get(
      secret,
      draft,
      `/v5/resources/targeting/LOCATION?ad_account_id=${draft.accountId}`
    );
    if (
      !Array.isArray(options) ||
      !options.length ||
      options.some(option => !record(option))
    )
      fail("RESOURCE_NOT_VERIFIED");
    for (const code of spec.locationCodes) {
      if (
        !options.some(
          option =>
            Object.hasOwn(option, code) &&
            typeof option[code] === "string" &&
            option[code].trim()
        )
      )
        fail("RESOURCE_NOT_VERIFIED");
    }
    return account;
  }
  private async write(
    secret: ProviderSecret,
    draft: NativeDraft,
    request: {
      method: "POST" | "PATCH";
      path: string;
      body: Record<string, unknown>[];
    },
    stage: string,
    decode: (value: unknown) => NativeReceipt,
    send: NativeSend
  ): Promise<NativeReceipt> {
    const headers = this.headers(secret, draft);
    const intent = {
      method: request.method,
      path: request.path,
      body: request.body,
    };
    const hash = createHash("sha256")
      .update(JSON.stringify(intent))
      .digest("hex");
    return send(
      { key: `pinterest:${stage}:${hash}`, request: intent },
      async () =>
        decode(
          await this.gateway.requestValue(origin + request.path, {
            method: request.method,
            headers,
            body: JSON.stringify(request.body),
          })
        )
    );
  }
  async publish(
    secret: ProviderSecret,
    input: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication> {
    const draft = this.checked(input),
      spec = configuration(draft);
    await this.preflight(secret, draft);
    const campaign = await this.write(
      secret,
      draft,
      pinterestCampaignRequest(spec),
      "create:campaign",
      value => {
        pinterestPausedReceipt(value, { accountId: draft.accountId });
        return batchReceipt(
          value,
          {
            ad_account_id: draft.accountId,
            status: "PAUSED",
            objective_type: this.format,
            is_campaign_budget_optimization: false,
          },
          "campaign"
        );
      },
      send
    );
    const group = await this.write(
      secret,
      draft,
      pinterestGroupRequest(spec, campaign.externalId),
      "create:ad_group",
      value => {
        pinterestPausedReceipt(value, {
          accountId: draft.accountId,
          campaignId: campaign.externalId,
        });
        const receipt = batchReceipt(
          value,
          {
            ad_account_id: draft.accountId,
            campaign_id: campaign.externalId,
            status: "PAUSED",
            budget_type: "DAILY",
            budget_in_micro_currency: Number(spec.dailyBudgetMicros),
            bid_in_micro_currency: Number(spec.bidMicros),
            billable_event: "CLICKTHROUGH",
            bid_strategy_type: "MAX_BID",
          },
          "ad_group",
          campaign.externalId
        );
        if (receipt.externalId === campaign.externalId)
          fail("REMOTE_OUTCOME_UNKNOWN");
        return receipt;
      },
      send
    );
    const ad = await this.write(
      secret,
      draft,
      pinterestAdRequest(spec, group.externalId),
      "create:ad",
      value => {
        pinterestPausedReceipt(value, {
          accountId: draft.accountId,
          campaignId: campaign.externalId,
          groupId: group.externalId,
          pinId: spec.pinId,
        });
        const receipt = batchReceipt(
          value,
          {
            ad_account_id: draft.accountId,
            campaign_id: campaign.externalId,
            ad_group_id: group.externalId,
            pin_id: spec.pinId,
            status: "PAUSED",
            creative_type: "REGULAR",
          },
          "ad",
          group.externalId
        );
        if (
          receipt.externalId === campaign.externalId ||
          receipt.externalId === group.externalId
        )
          fail("REMOTE_OUTCOME_UNKNOWN");
        return receipt;
      },
      send
    );
    return {
      campaignId: campaign.externalId,
      resources: [campaign, group, ad],
    };
  }
  private async hierarchy(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication
  ) {
    const ids = publicationIds(publication),
      base = `/v5/ad_accounts/${draft.accountId}`;
    const campaign = owned(
      await this.get(secret, draft, `${base}/campaigns/${ids.campaignId}`),
      {
        id: ids.campaignId,
        ad_account_id: draft.accountId,
        objective_type: this.format,
      }
    );
    if (campaign.is_campaign_budget_optimization !== false)
      fail("RESOURCE_NOT_VERIFIED");
    const group = owned(
      await this.get(secret, draft, `${base}/ad_groups/${ids.groupId}`),
      {
        id: ids.groupId,
        ad_account_id: draft.accountId,
        campaign_id: ids.campaignId,
      }
    );
    const ad = owned(await this.get(secret, draft, `${base}/ads/${ids.adId}`), {
      id: ids.adId,
      ad_account_id: draft.accountId,
      campaign_id: ids.campaignId,
      ad_group_id: ids.groupId,
      pin_id: configuration(draft).pinId,
      creative_type: "REGULAR",
    });
    return { ...ids, campaign, group, ad };
  }
  async control(
    secret: ProviderSecret,
    input: NativeDraft,
    publication: NativePublication,
    action: "pause" | "resume" | "change_budget",
    budgetMinor: string | null,
    send: NativeSend
  ): Promise<void> {
    const draft = this.checked(input);
    if (
      !["pause", "resume", "change_budget"].includes(action) ||
      (action !== "change_budget" && budgetMinor !== null)
    )
      fail();
    const budget =
      action === "change_budget" ? microsFromMinor(budgetMinor) : undefined;
    await this.account(secret, draft);
    const h = await this.hierarchy(secret, draft, publication),
      base = `/v5/ad_accounts/${draft.accountId}`;
    if (action === "change_budget") {
      if (h.group.budget_type !== "DAILY") fail("RESOURCE_NOT_VERIFIED");
      await this.write(
        secret,
        draft,
        {
          method: "PATCH",
          path: `${base}/ad_groups`,
          body: [{ id: h.groupId, budget_in_micro_currency: budget }],
        },
        `budget:${h.groupId}`,
        value =>
          batchReceipt(
            value,
            {
              id: h.groupId,
              ad_account_id: draft.accountId,
              campaign_id: h.campaignId,
              budget_type: "DAILY",
              budget_in_micro_currency: budget,
            },
            "ad_group",
            h.campaignId
          ),
        send
      );
      return;
    }
    const status = action === "pause" ? "PAUSED" : "ACTIVE";
    if (
      [h.campaign, h.group, h.ad].some(
        resource => resource.status !== "PAUSED" && resource.status !== "ACTIVE"
      )
    )
      throw new ApplicationError("ACTION_NOT_ALLOWED");
    if (action === "resume") {
      if (
        h.group.budget_type !== "DAILY" ||
        h.group.budget_in_micro_currency !==
          Number(configuration(draft).dailyBudgetMicros)
      )
        fail("RESOURCE_NOT_VERIFIED");
      await this.preflight(secret, draft);
    }
    const steps = [
      {
        path: "campaigns",
        kind: "campaign",
        resourceId: h.campaignId,
        expected: { id: h.campaignId, ad_account_id: draft.accountId, status },
      },
      {
        path: "ad_groups",
        kind: "ad_group",
        resourceId: h.groupId,
        parentId: h.campaignId,
        expected: {
          id: h.groupId,
          ad_account_id: draft.accountId,
          campaign_id: h.campaignId,
          status,
        },
      },
      {
        path: "ads",
        kind: "ad",
        resourceId: h.adId,
        parentId: h.groupId,
        expected: {
          id: h.adId,
          ad_account_id: draft.accountId,
          campaign_id: h.campaignId,
          ad_group_id: h.groupId,
          pin_id: configuration(draft).pinId,
          status,
        },
      },
    ];
    // Pausing the parent first stops delivery; activate children before the parent.
    for (const step of action === "resume" ? steps.reverse() : steps) {
      await this.write(
        secret,
        draft,
        {
          method: "PATCH",
          path: `${base}/${step.path}`,
          body: [{ id: step.resourceId, status }],
        },
        `${action}:${step.kind}:${step.resourceId}`,
        value => batchReceipt(value, step.expected, step.kind, step.parentId),
        send
      );
    }
  }
  async observe(
    secret: ProviderSecret,
    input: NativeDraft,
    publication: NativePublication
  ): Promise<NativeObservation> {
    const draft = this.checked(input);
    await this.account(secret, draft);
    const h = await this.hierarchy(secret, draft, publication);
    let dailyBudgetMinor: string | null = null;
    if (h.group.budget_type === "DAILY") {
      const micros = metricInteger(h.group.budget_in_micro_currency);
      if (BigInt(micros) > 0n && BigInt(micros) % 10_000n === 0n)
        dailyBudgetMinor = (BigInt(micros) / 10_000n).toString();
    }
    const states = [h.campaign.status, h.group.status, h.ad.status];
    const known = states.every(
      status => status === "ACTIVE" || status === "PAUSED"
    );
    return {
      configuration: !known
        ? "unknown"
        : h.campaign.summary_status === "COMPLETED"
          ? "completed"
          : states.includes("PAUSED")
            ? "paused"
            : "active",
      dailyBudgetMinor,
    };
  }
  async metrics(
    secret: ProviderSecret,
    input: NativeDraft,
    publication: NativePublication,
    from: string,
    to: string
  ): Promise<NativeMetrics> {
    const draft = this.checked(input),
      { campaignId } = publicationIds(publication);
    const start = date(from),
      end = date(to),
      today = date(new Date().toISOString().slice(0, 10));
    if (
      start > end ||
      end > today ||
      start < today - 90 * 86_400_000 ||
      end - start > 90 * 86_400_000
    )
      fail();
    await this.account(secret, draft);
    await this.hierarchy(secret, draft, publication);
    const query = new URLSearchParams({
      start_date: from,
      end_date: to,
      campaign_ids: campaignId,
      columns:
        "CAMPAIGN_ID,TOTAL_IMPRESSION,TOTAL_CLICKTHROUGH,SPEND_IN_MICRO_DOLLAR",
      granularity: "TOTAL",
    });
    const rows = await this.get(
      secret,
      draft,
      `/v5/ad_accounts/${draft.accountId}/campaigns/analytics?${query}`
    );
    if (!Array.isArray(rows) || rows.length !== 1) fail("PROVIDER_UNAVAILABLE");
    const row = record(rows[0]);
    if (!row || row.CAMPAIGN_ID !== campaignId) fail("PROVIDER_UNAVAILABLE");
    return {
      impressions: metricInteger(row.TOTAL_IMPRESSION),
      clicks: metricInteger(row.TOTAL_CLICKTHROUGH),
      costMicros: metricInteger(row.SPEND_IN_MICRO_DOLLAR),
      currency: draft.currency,
      // The non-beta default report timezone is documented as UTC. No watermark
      // or finality guarantee exists in this response, even for past date ranges.
      timeZone: "UTC",
      complete: false,
    };
  }
}
