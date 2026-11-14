import {
  requestAmazonReport,
  collectAmazonReport,
} from "./amazon-reporting.js";
import { reportWindow } from "./report-formats.js";
import { createHash } from "node:crypto";
import { ApplicationError } from "../../domain/errors.js";
import {
  ProviderFailure,
  type ProviderGateway,
  type ProviderSecret,
} from "./gateway.js";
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

// Official amzn/ads-advanced-tools-docs, d0a0dd97c924712cca6eb3f87a4b2916b7354c7a:
// postman/Amazon_Ads_API.postman_collection.json (SHA256 3e8188e69f603d5dc68bc63038f798ab2f40cbc310fa3ab22d9fd0876c783f37)
// and unified-campaign-management-migration-skills/skills/unified-sp-migration/SKILL.md
// (SHA256 5afe59d294346c9159c51536418c797bce2300702fa2b1f4cc451e27167efcdb).
// These are the SP v3 contracts. Unified API bodies/identity headers are not interchangeable.
export const amazonPublisherContract = {
  sourceCommit: "d0a0dd97c924712cca6eb3f87a4b2916b7354c7a",
  format: "sponsored_products_manual",
  metrics: true,
  normalizedCost: false,
  // No documented eligibility response or safe report-download contract was recovered.
  productSelection: "existing_profile_product_ad",
} as const;

type Region = "na" | "eu" | "fe";
type State = "PAUSED" | "ENABLED";
type Resource = "campaigns" | "adGroups" | "productAds" | "keywords";
interface Configuration {
  region: Region;
  startDate: string;
  endDate?: string;
  dailyBudget: string;
  adGroupName: string;
  defaultBid: string;
  product: { sourceAdId: string; asin: string; sku?: string };
  keywords: {
    text: string;
    matchType: "EXACT" | "PHRASE" | "BROAD";
    bid: string;
  }[];
}
const origins = {
  na: "https://advertising-api.amazon.com",
  eu: "https://advertising-api-eu.amazon.com",
  fe: "https://advertising-api-fe.amazon.com",
} as const;
const resources = {
  campaigns: {
    singular: "campaign",
    id: "campaignId",
    media: "spCampaign",
    kind: "campaign",
  },
  adGroups: {
    singular: "adGroup",
    id: "adGroupId",
    media: "spAdGroup",
    kind: "ad_group",
  },
  productAds: {
    singular: "productAd",
    id: "adId",
    media: "spProductAd",
    kind: "product_ad",
  },
  keywords: {
    singular: "keyword",
    id: "keywordId",
    media: "spKeyword",
    kind: "keyword",
  },
} as const;
const minorDigits: Record<string, number> = {
  USD: 2,
  CAD: 2,
  MXN: 2,
  BRL: 2,
  GBP: 2,
  EUR: 2,
  SEK: 2,
  PLN: 2,
  TRY: 2,
  AED: 2,
  SAR: 2,
  INR: 2,
  AUD: 2,
  SGD: 2,
  JPY: 0,
};
function invalid(): never {
  throw new ApplicationError("INVALID_INPUT");
}
function uncertain(): never {
  throw new ProviderFailure("REMOTE_OUTCOME_UNKNOWN", "unknown");
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function exact(value: unknown, required: string[], optional: string[] = []) {
  const row = record(value);
  if (
    required.some(key => !Object.hasOwn(row, key)) ||
    Object.keys(row).some(key => ![...required, ...optional].includes(key))
  )
    invalid();
  return row;
}
function identifier(value: unknown): string {
  if (typeof value !== "string" || !/^[1-9]\d{0,39}$/.test(value)) invalid();
  return value;
}
function remoteId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,39}$/.test(value);
}
function text(value: unknown, max: number): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    value.length > max ||
    Array.from(value).some(
      char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127
    )
  )
    invalid();
  return value;
}
function date(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^20\d{2}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value + "T00:00:00Z")) ||
    new Date(value + "T00:00:00Z").toISOString().slice(0, 10) !== value
  )
    invalid();
  return value;
}
// Decimal arithmetic is performed before any JSON number conversion. The deliberately
// bounded wire amount must round-trip to exactly the same minor-unit integer.
function money(
  value: unknown,
  currency: string
): { decimal: string; minor: string; wire: number } {
  const digits = minorDigits[currency];
  if (
    digits === undefined ||
    typeof value !== "string" ||
    !/^(0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(value)
  )
    invalid();
  const [whole = "", fraction = ""] = value.split(".");
  if (fraction.length > digits) invalid();
  const amount =
    BigInt(whole) * 10n ** BigInt(digits) +
    BigInt(fraction.padEnd(digits, "0") || "0");
  if (amount <= 0n) invalid();
  const decimal = digits ? `${whole}.${fraction.padEnd(digits, "0")}` : whole;
  const wire = Number(decimal);
  if (
    !Number.isFinite(wire) ||
    BigInt(Math.round(wire * 10 ** digits)) !== amount ||
    wire.toFixed(digits) !== decimal
  )
    invalid();
  return { decimal, minor: amount.toString(), wire };
}
function fromMinor(value: unknown, currency: string) {
  if (typeof value !== "string" || !/^[1-9]\d{0,10}$/.test(value)) invalid();
  const digits = minorDigits[currency];
  if (digits === undefined) invalid();
  const amount = BigInt(value),
    divisor = 10n ** BigInt(digits);
  return money(
    digits
      ? `${amount / divisor}.${(amount % divisor).toString().padStart(digits, "0")}`
      : value,
    currency
  );
}
function remoteMinor(value: unknown, currency: string): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  try {
    return money(String(value), currency).minor;
  } catch {
    return null;
  }
}
function configuration(draft: NativeDraft) {
  return draft.configuration as unknown as Configuration;
}

export class AmazonPublisher implements NativePublisher {
  readonly provider = "amazon_ads" as const;
  readonly format = amazonPublisherContract.format;
  constructor(private readonly gateway: ProviderGateway) {}

  validate(input: unknown): NativeDraft {
    const row = exact(input, [
      "provider",
      "format",
      "accountId",
      "name",
      "currency",
      "configuration",
    ]);
    if (row.provider !== this.provider || row.format !== this.format) invalid();
    const accountId = identifier(row.accountId),
      name = text(row.name, 128);
    if (
      typeof row.currency !== "string" ||
      !Object.hasOwn(minorDigits, row.currency)
    )
      invalid();
    const currency = row.currency;
    const c = exact(
      row.configuration,
      [
        "region",
        "startDate",
        "dailyBudget",
        "adGroupName",
        "defaultBid",
        "product",
        "keywords",
      ],
      ["endDate"]
    );
    if (typeof c.region !== "string" || !Object.hasOwn(origins, c.region))
      invalid();
    const startDate = date(c.startDate),
      endDate = c.endDate === undefined ? undefined : date(c.endDate);
    if (endDate && endDate < startDate) invalid();
    const budget = money(c.dailyBudget, currency),
      defaultBid = money(c.defaultBid, currency);
    const p = exact(c.product, ["sourceAdId", "asin"], ["sku"]);
    if (typeof p.asin !== "string" || !/^[A-Z0-9]{10}$/.test(p.asin)) invalid();
    const product = {
      sourceAdId: identifier(p.sourceAdId),
      asin: p.asin,
      ...(p.sku === undefined ? {} : { sku: text(p.sku, 255) }),
    };
    if (
      !Array.isArray(c.keywords) ||
      c.keywords.length < 1 ||
      c.keywords.length > 20
    )
      invalid();
    const keywords = c.keywords.map(value => {
      const keyword = exact(value, ["text", "matchType", "bid"]);
      if (!["EXACT", "PHRASE", "BROAD"].includes(String(keyword.matchType)))
        invalid();
      return {
        text: text(keyword.text, 80),
        matchType: keyword.matchType as "EXACT" | "PHRASE" | "BROAD",
        bid: money(keyword.bid, currency).decimal,
      };
    });
    if (
      new Set(
        keywords.map(k => `${k.matchType}:${k.text.toLocaleLowerCase("en-US")}`)
      ).size !== keywords.length
    )
      invalid();
    return {
      provider: this.provider,
      format: this.format,
      accountId,
      name,
      currency,
      dailyBudgetMinor: budget.minor,
      configuration: {
        region: c.region,
        startDate,
        ...(endDate ? { endDate } : {}),
        dailyBudget: budget.decimal,
        adGroupName: text(c.adGroupName, 128),
        defaultBid: defaultBid.decimal,
        product,
        keywords,
      },
    };
  }

  private checked(draft: NativeDraft) {
    const validated = this.validate({
      provider: draft.provider,
      format: draft.format,
      accountId: draft.accountId,
      name: draft.name,
      currency: draft.currency,
      configuration: draft.configuration,
    });
    if (validated.dailyBudgetMinor !== draft.dailyBudgetMinor) invalid();
    return validated;
  }

  private binding(secret: ProviderSecret, draft: NativeDraft) {
    const c = configuration(draft);
    if (
      secret.provider !== this.provider ||
      secret.region !== c.region ||
      (secret.accountId !== undefined && secret.accountId !== draft.accountId)
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    if (!secret.clientId || !secret.accessToken)
      throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
    return origins[c.region];
  }

  private headers(
    secret: ProviderSecret,
    draft: NativeDraft,
    resource: Resource
  ) {
    this.binding(secret, draft);
    const media = `application/vnd.${resources[resource].media}.v3+json`;
    return {
      Authorization: `Bearer ${secret.accessToken}`,
      "Amazon-Advertising-API-ClientId": secret.clientId!,
      "Amazon-Advertising-API-Scope": draft.accountId,
      Accept: media,
      "Content-Type": media,
      Prefer: "return=representation",
    };
  }

  private async list(
    secret: ProviderSecret,
    draft: NativeDraft,
    resource: Resource,
    body?: Record<string, unknown>
  ) {
    const result = await this.gateway.request(
      `${this.binding(secret, draft)}/sp/${resource}/list`,
      {
        method: "POST",
        headers: this.headers(secret, draft, resource),
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }
    );
    const rows = result[resource];
    if (
      !Array.isArray(rows) ||
      rows.some(row => Object.keys(record(row)).length === 0)
    )
      throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
    // Only the documented list contract is used. A selected result proves ownership
    // even on an incomplete page; absence never proves deletion or completion.
    return rows.map(record);
  }

  async preflight(
    secret: ProviderSecret,
    input: NativeDraft,
    action?: string
  ): Promise<NativeAccount> {
    const draft = this.checked(input),
      c = configuration(draft);
    const origin = this.binding(secret, draft);
    const profiles = await this.gateway.requestValue(origin + "/v2/profiles", {
      headers: {
        Authorization: `Bearer ${secret.accessToken}`,
        "Amazon-Advertising-API-ClientId": secret.clientId!,
      },
    });
    if (!Array.isArray(profiles))
      throw new ProviderFailure("PROVIDER_UNAVAILABLE", "unknown");
    const matches = profiles
      .map(record)
      .filter(profile => profile.profileId === draft.accountId);
    const profile = matches.length === 1 ? matches[0]! : {};
    if (
      profile.currencyCode !== draft.currency ||
      typeof profile.timezone !== "string" ||
      !["seller", "vendor"].includes(String(record(profile.accountInfo).type))
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    try {
      new Intl.DateTimeFormat("en", { timeZone: profile.timezone });
    } catch {
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    }
    if (action === "sync_metrics" || action === "pause")
      return {
        id: draft.accountId,
        currency: draft.currency,
        timeZone: profile.timezone as string,
      };
    const type = record(profile.accountInfo).type;
    if (
      (type === "seller" && !c.product.sku) ||
      (type === "vendor" && c.product.sku)
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    const ads = await this.list(secret, draft, "productAds");
    const selected = ads.filter(ad => ad.adId === c.product.sourceAdId);
    if (
      selected.length !== 1 ||
      selected[0]!.asin !== c.product.asin ||
      (c.product.sku !== undefined && selected[0]!.sku !== c.product.sku) ||
      !["PAUSED", "ENABLED"].includes(String(selected[0]!.state)) ||
      !remoteId(selected[0]!.campaignId) ||
      !remoteId(selected[0]!.adGroupId)
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return {
      id: draft.accountId,
      currency: draft.currency,
      timeZone: profile.timezone,
    };
  }

  private async write(
    secret: ProviderSecret,
    draft: NativeDraft,
    resource: Resource,
    method: "POST" | "PUT",
    body: Record<string, unknown>,
    expected: Record<string, unknown>,
    send: NativeSend
  ) {
    const path = `/sp/${resource}`,
      definition = resources[resource];
    const request = {
      provider: this.provider,
      format: this.format,
      accountId: draft.accountId,
      region: configuration(draft).region,
      method,
      path,
      body: { [resource]: [body] },
    };
    const key = `${this.provider}:${definition.kind}:${createHash("sha256").update(JSON.stringify(request)).digest("hex")}`;
    const receipt = await send({ key, request }, async acknowledge => {
      const response = await this.gateway.request(
        this.binding(secret, draft) + path,
        {
          method,
          headers: this.headers(secret, draft, resource),
          body: JSON.stringify(request.body),
        }
      );
      const batch = record(response[resource]),
        success = batch.success,
        errors = batch.error;
      // HTTP 207 or 200 alone is never success. There is exactly one submitted index.
      if (
        !Array.isArray(success) ||
        success.length !== 1 ||
        !Array.isArray(errors) ||
        errors.length !== 0
      )
        uncertain();
      const item = record(success[0]),
        externalId = item[definition.id];
      if (item.index !== 0 || !remoteId(externalId)) uncertain();
      await acknowledge?.({
        externalId,
        kind: definition.kind,
        ...(typeof expected.campaignId === "string" && resource === "adGroups"
          ? { parentId: expected.campaignId }
          : {}),
        ...(resource !== "adGroups" && typeof expected.adGroupId === "string"
          ? { parentId: expected.adGroupId }
          : {}),
        configuredState: "unknown",
      });
      let representation = record(item[definition.singular]);
      if (representation[definition.id] !== externalId) uncertain();
      // The official ad-group examples omit ownership/state. Confirm them through
      // the documented ID-filtered read before recording a configured-state receipt.
      if (
        resource === "adGroups" &&
        Object.keys(expected).some(key => representation[key] === undefined)
      ) {
        for (const [key, value] of Object.entries(expected))
          if (
            representation[key] !== undefined &&
            representation[key] !== value
          )
            uncertain();
        let groups: Record<string, unknown>[];
        try {
          groups = await this.list(secret, draft, "adGroups", {
            campaignIdFilter: { include: [expected.campaignId] },
            adGroupIdFilter: { include: [externalId] },
            stateFilter: { include: ["ENABLED", "PAUSED"] },
            maxResults: 10,
          });
        } catch {
          // The write already returned a successful item. A rejected read cannot
          // establish that the preceding write had no effect.
          uncertain();
        }
        const matches = groups.filter(row => row.adGroupId === externalId);
        if (matches.length !== 1) uncertain();
        representation = matches[0]!;
      }
      for (const [field, value] of Object.entries(expected)) {
        if (field === "budgetMinor") {
          const budget = record(representation.budget);
          if (
            budget.budgetType !== "DAILY" ||
            remoteMinor(budget.budget, draft.currency) !== value
          )
            uncertain();
        } else if (representation[field] !== value) uncertain();
      }
      return {
        externalId,
        kind: definition.kind,
        ...(typeof expected.campaignId === "string" && resource === "adGroups"
          ? { parentId: expected.campaignId }
          : {}),
        ...(resource !== "adGroups" && typeof expected.adGroupId === "string"
          ? { parentId: expected.adGroupId }
          : {}),
        configuredState:
          expected.state === "PAUSED"
            ? "paused"
            : expected.state === "ENABLED"
              ? "active"
              : "unknown",
      } satisfies NativeReceipt;
    });
    if (
      !remoteId(receipt.externalId) ||
      receipt.kind !== definition.kind ||
      (typeof expected[definition.id] === "string" &&
        receipt.externalId !== expected[definition.id]) ||
      (expected.state === "PAUSED" && receipt.configuredState !== "paused") ||
      (expected.state === "ENABLED" && receipt.configuredState !== "active") ||
      (resource !== "adGroups" &&
        typeof expected.adGroupId === "string" &&
        receipt.parentId !== expected.adGroupId) ||
      (resource === "adGroups" && receipt.parentId !== expected.campaignId)
    )
      uncertain();
    return receipt;
  }

  async publish(
    secret: ProviderSecret,
    input: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication> {
    const draft = this.checked(input),
      c = configuration(draft);
    await this.preflight(secret, draft);
    const campaign = await this.write(
      secret,
      draft,
      "campaigns",
      "POST",
      {
        name: draft.name,
        targetingType: "MANUAL",
        state: "PAUSED",
        startDate: c.startDate,
        ...(c.endDate ? { endDate: c.endDate } : {}),
        dynamicBidding: { strategy: "LEGACY_FOR_SALES", placementBidding: [] },
        budget: {
          budgetType: "DAILY",
          budget: money(c.dailyBudget, draft.currency).wire,
        },
      },
      {
        name: draft.name,
        targetingType: "MANUAL",
        state: "PAUSED",
        budgetMinor: draft.dailyBudgetMinor,
        startDate: c.startDate,
        ...(c.endDate ? { endDate: c.endDate } : {}),
      },
      send
    );
    const campaignId = campaign.externalId;
    const group = await this.write(
      secret,
      draft,
      "adGroups",
      "POST",
      {
        campaignId,
        name: c.adGroupName,
        defaultBid: money(c.defaultBid, draft.currency).wire,
        state: "PAUSED",
      },
      {
        campaignId,
        name: c.adGroupName,
        state: "PAUSED",
        defaultBid: money(c.defaultBid, draft.currency).wire,
      },
      send
    );
    const adGroupId = group.externalId;
    const ad = await this.write(
      secret,
      draft,
      "productAds",
      "POST",
      {
        campaignId,
        adGroupId,
        state: "PAUSED",
        asin: c.product.asin,
        ...(c.product.sku ? { sku: c.product.sku } : {}),
      },
      {
        campaignId,
        adGroupId,
        state: "PAUSED",
        asin: c.product.asin,
        ...(c.product.sku ? { sku: c.product.sku } : {}),
      },
      send
    );
    const created = [campaign, group, ad];
    for (const keyword of c.keywords)
      created.push(
        await this.write(
          secret,
          draft,
          "keywords",
          "POST",
          {
            campaignId,
            adGroupId,
            state: "PAUSED",
            keywordText: keyword.text,
            matchType: keyword.matchType,
            bid: money(keyword.bid, draft.currency).wire,
          },
          {
            campaignId,
            adGroupId,
            state: "PAUSED",
            keywordText: keyword.text,
            matchType: keyword.matchType,
            bid: money(keyword.bid, draft.currency).wire,
          },
          send
        )
      );
    return { campaignId, resources: created };
  }

  private publication(draft: NativeDraft, publication: NativePublication) {
    if (
      !publication ||
      !remoteId(publication.campaignId) ||
      !Array.isArray(publication.resources)
    )
      invalid();
    const c = configuration(draft),
      rows = publication.resources;
    if (
      rows.length !== c.keywords.length + 3 ||
      rows.some(row => !remoteId(row.externalId)) ||
      new Set(rows.map(row => row.externalId)).size !== rows.length
    )
      invalid();
    const campaign = rows[0]!,
      group = rows[1]!,
      ad = rows[2]!;
    if (
      campaign.externalId !== publication.campaignId ||
      campaign.kind !== "campaign" ||
      group.kind !== "ad_group" ||
      group.parentId !== campaign.externalId ||
      ad.kind !== "product_ad" ||
      ad.parentId !== group.externalId ||
      rows
        .slice(3)
        .some(
          row => row.kind !== "keyword" || row.parentId !== group.externalId
        )
    )
      invalid();
    return { campaign, group, ad, keywords: rows.slice(3) };
  }

  async control(
    secret: ProviderSecret,
    input: NativeDraft,
    publication: NativePublication,
    action: "pause" | "resume" | "change_budget",
    budgetMinor: string | null,
    send: NativeSend
  ): Promise<void> {
    const draft = this.checked(input),
      c = configuration(draft),
      tree = this.publication(draft, publication);
    this.binding(secret, draft);
    if (
      !["pause", "resume", "change_budget"].includes(action) ||
      (action !== "change_budget" && budgetMinor !== null)
    )
      invalid();
    if (action === "change_budget") {
      const budget = fromMinor(budgetMinor, draft.currency);
      await this.write(
        secret,
        draft,
        "campaigns",
        "PUT",
        {
          campaignId: publication.campaignId,
          budget: { budgetType: "DAILY", budget: budget.wire },
        },
        { campaignId: publication.campaignId, budgetMinor: budget.minor },
        send
      );
      return;
    }
    const state: State = action === "pause" ? "PAUSED" : "ENABLED";
    if (action === "resume") {
      // Recheck the profile and real product, then enable children with campaign paused.
      await this.preflight(secret, draft);
      const observed = await this.observe(secret, draft, publication);
      if (observed.configuration !== "paused")
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      for (const [index, keyword] of tree.keywords.entries()) {
        const selected = c.keywords[index]!;
        await this.write(
          secret,
          draft,
          "keywords",
          "PUT",
          { keywordId: keyword.externalId, state },
          {
            keywordId: keyword.externalId,
            campaignId: publication.campaignId,
            adGroupId: tree.group.externalId,
            state,
            keywordText: selected.text,
            matchType: selected.matchType,
          },
          send
        );
      }
      await this.write(
        secret,
        draft,
        "productAds",
        "PUT",
        { adId: tree.ad.externalId, state },
        {
          adId: tree.ad.externalId,
          campaignId: publication.campaignId,
          adGroupId: tree.group.externalId,
          state,
          asin: c.product.asin,
          ...(c.product.sku ? { sku: c.product.sku } : {}),
        },
        send
      );
      await this.write(
        secret,
        draft,
        "adGroups",
        "PUT",
        { adGroupId: tree.group.externalId, state },
        {
          adGroupId: tree.group.externalId,
          campaignId: publication.campaignId,
          state,
        },
        send
      );
    }
    await this.write(
      secret,
      draft,
      "campaigns",
      "PUT",
      { campaignId: publication.campaignId, state },
      {
        campaignId: publication.campaignId,
        state,
      },
      send
    );
  }

  async observe(
    secret: ProviderSecret,
    input: NativeDraft,
    publication: NativePublication
  ): Promise<NativeObservation> {
    const draft = this.checked(input),
      tree = this.publication(draft, publication);
    const campaigns = await this.list(secret, draft, "campaigns", {
      stateFilter: { include: ["ENABLED", "PAUSED"] },
      maxResults: 100,
    });
    const selected = campaigns.filter(
      row => row.campaignId === tree.campaign.externalId
    );
    if (selected.length !== 1)
      return { configuration: "unknown", dailyBudgetMinor: null };
    const campaign = selected[0]!,
      budget = record(campaign.budget);
    const dailyBudgetMinor =
      budget.budgetType === "DAILY"
        ? remoteMinor(budget.budget, draft.currency)
        : null;
    if (campaign.state === "PAUSED")
      return { configuration: "paused", dailyBudgetMinor };
    // An enabled campaign alone does not establish that its paused children can serve.
    if (campaign.state !== "ENABLED")
      return { configuration: "unknown", dailyBudgetMinor };
    const groups = await this.list(secret, draft, "adGroups", {
      campaignIdFilter: { include: [publication.campaignId] },
      adGroupIdFilter: { include: [tree.group.externalId] },
      stateFilter: { include: ["ENABLED", "PAUSED"] },
      maxResults: 10,
    });
    const group = groups.filter(row => row.adGroupId === tree.group.externalId);
    if (group.length !== 1 || group[0]!.campaignId !== publication.campaignId)
      return { configuration: "unknown", dailyBudgetMinor };
    // Product-ad list filters/pagination are absent from the recovered contract.
    const ads = (await this.list(secret, draft, "productAds")).filter(
      row => row.adId === tree.ad.externalId
    );
    if (
      ads.length !== 1 ||
      ads[0]!.campaignId !== publication.campaignId ||
      ads[0]!.adGroupId !== tree.group.externalId ||
      ads[0]!.asin !== configuration(draft).product.asin ||
      (configuration(draft).product.sku &&
        ads[0]!.sku !== configuration(draft).product.sku)
    )
      return { configuration: "unknown", dailyBudgetMinor };
    const keywords = await this.list(secret, draft, "keywords", {
      campaignIdFilter: { include: [publication.campaignId] },
      adGroupIdFilter: { include: [tree.group.externalId] },
      keywordIdFilter: { include: tree.keywords.map(row => row.externalId) },
      stateFilter: { include: ["ENABLED", "PAUSED"] },
      maxResults: 100,
    });
    const states = [group[0]!.state, ads[0]!.state];
    for (const [index, row] of tree.keywords.entries()) {
      const matches = keywords.filter(
        keyword => keyword.keywordId === row.externalId
      );
      if (
        matches.length !== 1 ||
        matches[0]!.campaignId !== publication.campaignId ||
        matches[0]!.adGroupId !== tree.group.externalId ||
        matches[0]!.keywordText !==
          configuration(draft).keywords[index]!.text ||
        matches[0]!.matchType !==
          configuration(draft).keywords[index]!.matchType
      )
        return { configuration: "unknown", dailyBudgetMinor };
      states.push(matches[0]!.state);
    }
    return {
      configuration: states.every(state => state === "ENABLED")
        ? "active"
        : "unknown",
      dailyBudgetMinor,
    };
  }

  validateReportWindow(from: string, to: string) {
    reportWindow(from, to);
  }
  private reportHeaders(secret: ProviderSecret, draft: NativeDraft) {
    this.binding(secret, draft);
    return {
      Authorization: `Bearer ${secret.accessToken}`,
      "Amazon-Advertising-API-ClientId": secret.clientId!,
      "Amazon-Advertising-API-Scope": draft.accountId,
      "Content-Type": "application/vnd.createasyncreportrequest.v3+json",
    };
  }
  async requestReport(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    from: string,
    to: string,
    send: NativeSend
  ) {
    this.publication(draft, publication);
    return requestAmazonReport(
      this.gateway,
      this.binding(secret, draft),
      this.reportHeaders(secret, draft),
      draft,
      publication,
      from,
      to,
      send
    );
  }
  async collectReport(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    ticket: NativeReceipt,
    from: string,
    to: string,
    account: NativeAccount
  ) {
    this.publication(draft, publication);
    return collectAmazonReport(
      this.gateway,
      this.binding(secret, draft),
      this.reportHeaders(secret, draft),
      draft,
      publication,
      ticket,
      from,
      to,
      account
    );
  }
  async metrics(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication,
    _from: string,
    _to: string
  ): Promise<NativeMetrics> {
    // Reporting v3 creates an async report (a write). NativePublisher.metrics has no
    // NativeSend journal, and gateway has no bounded GZIP/presigned-download contract.
    // Never issue an unjournaled report or turn absent/pending data into zero metrics.
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }
}
