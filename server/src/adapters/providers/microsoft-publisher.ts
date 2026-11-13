import { reportWindow } from "./report-formats.js";
import {
  requestMicrosoftReport,
  collectMicrosoftReport,
} from "./microsoft-reporting.js";
import { createHash } from "node:crypto";
import { ApplicationError } from "../../domain/errors.js";
import {
  ProviderFailure,
  type ProviderGateway,
  type ProviderSecret,
} from "./gateway.js";
import { microsoftAccountBinding } from "./microsoft-campaign-contract.js";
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

// MicrosoftDocs/Advertising 1a0d3c750a61936c3d4ebeecf2b6dd48ad826908,
// advertising/bingads-13/{campaign-management-service,customer-management-service}.
// Deliberately bounded to one SearchStandard group and one static-text RSA.
const campaignOrigin =
  "https://campaign.api.bingads.microsoft.com/CampaignManagement/v13/";
const accountOrigin =
  "https://clientcenter.api.bingads.microsoft.com/CustomerManagement/v13/";
const currencies = new Set(["USD", "BRL", "EUR", "GBP", "CAD", "AUD"]);
const languages = new Set([
  "Danish",
  "Dutch",
  "English",
  "Finnish",
  "French",
  "German",
  "Italian",
  "Norwegian",
  "Portuguese",
  "Spanish",
  "Swedish",
]);
type Row = Record<string, unknown>;
interface Spec {
  customerId: string;
  timeZone: string;
  dailyBudgetMinor: string;
  adGroupName: string;
  bidMinor: string;
  language: string;
  network: "OwnedAndOperatedOnly";
  startDate: string;
  endDate: string;
  headlines: string[];
  descriptions: string[];
  finalUrl: string;
  keywords: { text: string; matchType: "Exact" | "Phrase" | "Broad" }[];
  locationIds: string[];
}
function invalid(): never {
  throw new ApplicationError("INVALID_INPUT");
}
function unknownOutcome(): never {
  throw new ProviderFailure("REMOTE_OUTCOME_UNKNOWN", "unknown");
}
function row(value: unknown): Row {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : invalid();
}
function exactKeys(value: Row, keys: string[]) {
  if (
    Object.keys(value).length !== keys.length ||
    Object.keys(value).some(key => !keys.includes(key))
  )
    invalid();
}
function identifier(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d{0,18}$/.test(value) ||
    BigInt(value) > 9223372036854775807n
  )
    invalid();
  return value;
}
function remoteId(value: unknown): string {
  try {
    return identifier(value);
  } catch {
    return unknownOutcome();
  }
}
function title(value: unknown, max: number): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    value.length > max ||
    /\p{Cc}/u.test(value)
  )
    invalid();
  return value;
}
function minor(value: unknown): string {
  // A bounded exact integer codec. No floating point conversion in requests.
  if (typeof value !== "string" || !/^[1-9]\d{0,12}$/.test(value)) invalid();
  return value;
}
function decimal(value: string): string {
  const n = BigInt(minor(value));
  return `${n / 100n}.${(n % 100n).toString().padStart(2, "0")}`;
}
function wireMinor(value: unknown): string {
  // Integer JSON numbers are exact. Fractional values require the gateway's
  // original JSON token; accepting a rounded Number here could hide drift.
  const source =
    typeof value === "number" && Number.isSafeInteger(value)
      ? String(value)
      : value;
  if (
    typeof source !== "string" ||
    source.length > 16 ||
    !/^\d+(?:\.\d{1,2})?$/.test(source)
  )
    unknownOutcome();
  const [whole, fraction = ""] = source.split(".");
  const amount = (
    BigInt(whole!) * 100n +
    BigInt(fraction.padEnd(2, "0"))
  ).toString();
  if (!/^[1-9]\d{0,12}$/.test(amount)) unknownOutcome();
  return amount;
}
function encode(body: Row): string {
  // These field names occur only in the adapter's own schema. Emit canonical
  // decimal JSON tokens, rather than passing currency through Number.
  return JSON.stringify(body).replace(
    /"(DailyBudget|Amount)":"(\d+\.\d{2})"/g,
    '"$1":$2'
  );
}
function date(value: unknown): string {
  if (typeof value !== "string" || !/^(20[2-4]\d)-\d{2}-\d{2}$/.test(value))
    invalid();
  const parsed = new Date(value + "T00:00:00Z");
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  )
    invalid();
  return value;
}
function dateBody(value: string): Row {
  const [year, month, day] = value.split("-").map(Number);
  return { Year: year!, Month: month!, Day: day! };
}
function adText(value: unknown, max: number): string {
  const text = title(value, max);
  // Dynamic substitutions have unbounded final length. Count wide characters
  // conservatively, including emoji, rather than applying Latin text limits.
  const width = [...text].reduce(
    (sum, char) => sum + (char.codePointAt(0)! >= 0x1100 ? 2 : 1),
    0
  );
  if (width > max || /[{}]/u.test(text) || !/[\p{L}\p{N}]/u.test(text))
    invalid();
  return text;
}
function texts(
  value: unknown,
  min: number,
  max: number,
  length: number
): string[] {
  if (!Array.isArray(value) || value.length < min || value.length > max)
    invalid();
  const result = value.map(v => adText(v, length));
  if (new Set(result).size !== result.length) invalid();
  return result;
}
function configuration(value: unknown): Spec {
  const c = row(value);
  exactKeys(c, [
    "customerId",
    "timeZone",
    "dailyBudgetMinor",
    "adGroupName",
    "bidMinor",
    "language",
    "network",
    "startDate",
    "endDate",
    "headlines",
    "descriptions",
    "finalUrl",
    "keywords",
    "locationIds",
  ]);
  const customerId = identifier(c.customerId),
    timeZone = title(c.timeZone, 100);
  if (!/^[A-Za-z][A-Za-z0-9]{1,99}$/.test(timeZone)) invalid();
  const dailyBudgetMinor = minor(c.dailyBudgetMinor),
    bidMinor = minor(c.bidMinor);
  const language = title(c.language, 40);
  if (!languages.has(language))
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  if (c.network !== "OwnedAndOperatedOnly")
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  const startDate = date(c.startDate),
    endDate = date(c.endDate);
  if (endDate < startDate) invalid();
  const finalUrl = title(c.finalUrl, 2048);
  let url: URL;
  try {
    url = new URL(finalUrl);
  } catch {
    return invalid();
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    /[{}\s]/u.test(finalUrl) ||
    url.hostname.length > 67
  )
    invalid();
  if (
    !Array.isArray(c.keywords) ||
    c.keywords.length < 1 ||
    c.keywords.length > 20
  )
    invalid();
  const keywords = c.keywords.map(value => {
    const keyword = row(value);
    exactKeys(keyword, ["text", "matchType"]);
    if (!["Exact", "Phrase", "Broad"].includes(String(keyword.matchType)))
      invalid();
    return {
      text: adText(keyword.text, 100),
      matchType: keyword.matchType as "Exact" | "Phrase" | "Broad",
    };
  });
  if (
    new Set(
      keywords.map(k => `${k.matchType}:${k.text.toLocaleLowerCase("en-US")}`)
    ).size !== keywords.length
  )
    invalid();
  if (
    !Array.isArray(c.locationIds) ||
    c.locationIds.length < 1 ||
    c.locationIds.length > 20
  )
    invalid();
  const locationIds = c.locationIds.map(identifier);
  if (new Set(locationIds).size !== locationIds.length) invalid();
  return {
    customerId,
    timeZone,
    dailyBudgetMinor,
    bidMinor,
    language,
    network: "OwnedAndOperatedOnly",
    startDate,
    endDate,
    finalUrl,
    keywords,
    locationIds,
    adGroupName: title(c.adGroupName, 256),
    headlines: texts(c.headlines, 3, 15, 30),
    descriptions: texts(c.descriptions, 2, 4, 90),
  };
}
function errorIndexes(body: Row, field: string): Set<number> {
  const values = body[field];
  if (values === null || values === undefined) return new Set();
  if (!Array.isArray(values)) unknownOutcome();
  const indexes = new Set<number>();
  for (const value of values) {
    if (value === null) continue;
    const error =
      value !== null && typeof value === "object" && !Array.isArray(value)
        ? (value as Row)
        : unknownOutcome();
    if (error.Index !== 0) unknownOutcome();
    indexes.add(0);
  }
  return indexes;
}
function added(body: Row, field: string, nested = false): string {
  const ids = body[field],
    errors = errorIndexes(
      body,
      nested ? "NestedPartialErrors" : "PartialErrors"
    );
  if (!Array.isArray(ids) || ids.length !== 1) unknownOutcome();
  if (ids[0] === null && errors.has(0))
    throw new ProviderFailure("PROVIDER_REJECTED", "rejected");
  if (errors.size || ids[0] === null) unknownOutcome();
  return remoteId(ids[0]);
}
function updated(body: Row): void {
  if (!Object.hasOwn(body, "PartialErrors")) unknownOutcome();
  if (errorIndexes(body, "PartialErrors").size)
    throw new ProviderFailure("PROVIDER_REJECTED", "rejected");
}
function single(body: Row, field: string, id: string): Row {
  if (
    errorIndexes(body, "PartialErrors").size ||
    errorIndexes(body, "NestedPartialErrors").size
  )
    unknownOutcome();
  const values = body[field];
  if (
    !Array.isArray(values) ||
    values.length !== 1 ||
    values[0] === null ||
    typeof values[0] !== "object" ||
    Array.isArray(values[0])
  )
    unknownOutcome();
  const result = values[0] as Row;
  if (remoteId(result.Id) !== id) unknownOutcome();
  return result;
}
function state(value: unknown): "paused" | "active" | "unknown" {
  return value === "Paused"
    ? "paused"
    : value === "Active"
      ? "active"
      : "unknown";
}
function sameDate(value: unknown, expected: string): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const actual = value as Row,
    wanted = dateBody(expected);
  return (
    actual.Year === wanted.Year &&
    actual.Month === wanted.Month &&
    actual.Day === wanted.Day
  );
}
function sameAssets(value: unknown, expected: string[]): boolean {
  return (
    Array.isArray(value) &&
    value.length === expected.length &&
    value.every((link, index) => {
      if (!link || typeof link !== "object" || Array.isArray(link))
        return false;
      const asset = (link as Row).Asset;
      return (
        asset !== null &&
        typeof asset === "object" &&
        !Array.isArray(asset) &&
        (asset as Row).Type === "TextAsset" &&
        (asset as Row).Text === expected[index]
      );
    })
  );
}

export class MicrosoftPublisher implements NativePublisher {
  readonly reportingTimeZone = "UTC";
  readonly provider = "microsoft_ads" as const;
  readonly format = "search_rsa";
  constructor(private readonly gateway: ProviderGateway) {}

  validate(input: unknown): NativeDraft {
    const d = row(input);
    exactKeys(d, [
      "provider",
      "format",
      "accountId",
      "name",
      "currency",
      "configuration",
    ]);
    if (d.provider !== this.provider) invalid();
    if (d.format !== this.format)
      throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    const accountId = identifier(d.accountId),
      name = title(d.name, 128);
    if (typeof d.currency !== "string" || !/^[A-Z]{3}$/.test(d.currency))
      invalid();
    if (!currencies.has(d.currency))
      throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    const spec = configuration(d.configuration);
    const draft = {
      provider: this.provider,
      format: this.format,
      accountId,
      name,
      currency: d.currency,
      dailyBudgetMinor: spec.dailyBudgetMinor,
      reservedBudgetMinor: (BigInt(spec.dailyBudgetMinor) * 2n).toString(),
      configuration: spec as unknown as Row,
    };
    return draft;
  }
  private spec(draft: NativeDraft): Spec {
    const validated = this.validate({
      provider: draft.provider,
      format: draft.format,
      accountId: draft.accountId,
      name: draft.name,
      currency: draft.currency,
      configuration: draft.configuration,
    });
    if (validated.dailyBudgetMinor !== draft.dailyBudgetMinor) invalid();
    return validated.configuration as unknown as Spec;
  }
  private headers(
    secret: ProviderSecret,
    draft: NativeDraft,
    spec: Spec
  ): Record<string, string> {
    if (
      secret.provider !== this.provider ||
      !secret.accessToken ||
      !secret.developerToken ||
      secret.accessToken.length > 8192 ||
      secret.developerToken.length > 1024 ||
      /\p{Cc}/u.test(secret.accessToken + secret.developerToken)
    )
      throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
    if (
      (secret.accountId !== undefined &&
        secret.accountId !== draft.accountId) ||
      (secret.loginCustomerId !== undefined &&
        secret.loginCustomerId !== spec.customerId)
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return {
      Authorization: "Bearer " + secret.accessToken,
      DeveloperToken: secret.developerToken,
      CustomerAccountId: draft.accountId,
      CustomerId: spec.customerId,
      "Content-Type": "application/json",
    };
  }
  private request(
    secret: ProviderSecret,
    draft: NativeDraft,
    spec: Spec,
    path: string,
    body: Row,
    method: "POST" | "PUT" = "POST",
    account = false
  ): Promise<Row> {
    return this.gateway.request(
      (account ? accountOrigin : campaignOrigin) + path,
      { method, headers: this.headers(secret, draft, spec), body: encode(body) }
    );
  }
  async preflight(
    secret: ProviderSecret,
    draft: NativeDraft
  ): Promise<NativeAccount> {
    const spec = this.spec(draft),
      response = await this.request(
        secret,
        draft,
        spec,
        "Account/Query",
        { AccountId: draft.accountId },
        "POST",
        true
      );
    const account =
      response.Account !== null &&
      typeof response.Account === "object" &&
      !Array.isArray(response.Account)
        ? (response.Account as Row)
        : undefined;
    if (!account) throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    const binding = microsoftAccountBinding(account);
    if (
      binding.accountId !== draft.accountId ||
      binding.parentCustomerId !== spec.customerId ||
      account.CurrencyCode !== draft.currency ||
      account.TimeZone !== spec.timeZone ||
      account.AccountLifeCycleStatus !== "Active"
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return {
      id: binding.accountId,
      currency: draft.currency,
      timeZone: spec.timeZone,
    };
  }
  private async read(
    secret: ProviderSecret,
    draft: NativeDraft,
    spec: Spec,
    kind: string,
    id: string,
    parent: string
  ): Promise<Row> {
    const requests: Record<string, { path: string; body: Row; field: string }> =
      {
        campaign: {
          path: "Campaigns/QueryByIds",
          body: {
            AccountId: draft.accountId,
            CampaignIds: [id],
            CampaignType: "Search",
          },
          field: "Campaigns",
        },
        ad_group: {
          path: "AdGroups/QueryByIds",
          body: { CampaignId: parent, AdGroupIds: [id] },
          field: "AdGroups",
        },
        ad: {
          path: "Ads/QueryByIds",
          body: {
            AdGroupId: parent,
            AdIds: [id],
            AdTypes: ["ResponsiveSearch"],
          },
          field: "Ads",
        },
        keyword: {
          path: "Keywords/QueryByIds",
          body: { AdGroupId: parent, KeywordIds: [id] },
          field: "Keywords",
        },
        location: {
          path: "CampaignCriterions/QueryByIds",
          body: {
            CampaignId: parent,
            CampaignCriterionIds: [id],
            CriterionType: "Location",
          },
          field: "CampaignCriterions",
        },
        location_intent: {
          path: "CampaignCriterions/QueryByIds",
          body: {
            CampaignId: parent,
            CampaignCriterionIds: [id],
            CriterionType: "LocationIntent",
          },
          field: "CampaignCriterions",
        },
      };
    const request = requests[kind];
    if (!request) invalid();
    const result = single(
      await this.request(secret, draft, spec, request.path, request.body),
      request.field,
      id
    );
    if (
      kind === "campaign" &&
      (result.CampaignType !== "Search" ||
        result.BudgetType !== "DailyBudgetStandard" ||
        (result.BudgetId !== null && result.BudgetId !== undefined) ||
        (result.ExperimentId !== null && result.ExperimentId !== undefined) ||
        result.TimeZone !== spec.timeZone)
    )
      unknownOutcome();
    if (kind === "ad_group" && result.AdGroupType !== "SearchStandard")
      unknownOutcome();
    if (kind === "ad" && result.Type !== "ResponsiveSearch") unknownOutcome();
    if (
      (kind === "location" || kind === "location_intent") &&
      (result.CampaignId !== parent ||
        result.Type !== "BiddableCampaignCriterion" ||
        result.Status !== "Active")
    )
      unknownOutcome();
    return result;
  }
  private matches(
    spec: Spec,
    resource: NativeReceipt,
    value: Row,
    resources: NativeReceipt[]
  ): boolean {
    if (resource.kind === "ad_group")
      return (
        value.Name === spec.adGroupName &&
        value.Language === spec.language &&
        value.Network === spec.network &&
        sameDate(value.StartDate, spec.startDate) &&
        sameDate(value.EndDate, spec.endDate) &&
        value.CpcBid !== null &&
        typeof value.CpcBid === "object" &&
        wireMinor((value.CpcBid as Row).Amount) === spec.bidMinor
      );
    if (resource.kind === "ad")
      return (
        Array.isArray(value.FinalUrls) &&
        value.FinalUrls.length === 1 &&
        value.FinalUrls[0] === spec.finalUrl &&
        sameAssets(value.Headlines, spec.headlines) &&
        sameAssets(value.Descriptions, spec.descriptions)
      );
    if (resource.kind === "keyword") {
      const index = resources
          .filter(r => r.kind === "keyword")
          .findIndex(r => r.externalId === resource.externalId),
        keyword = spec.keywords[index];
      return (
        keyword !== undefined &&
        value.Text === keyword.text &&
        value.MatchType === keyword.matchType
      );
    }
    if (resource.kind === "location" || resource.kind === "location_intent") {
      const criterion = value.Criterion;
      if (
        criterion === null ||
        typeof criterion !== "object" ||
        Array.isArray(criterion)
      )
        return false;
      const c = criterion as Row;
      if (resource.kind === "location_intent")
        return (
          c.Type === "LocationIntentCriterion" && c.IntentOption === "PeopleIn"
        );
      const index = resources
        .filter(r => r.kind === "location")
        .findIndex(r => r.externalId === resource.externalId);
      return (
        c.Type === "LocationCriterion" &&
        c.LocationId === spec.locationIds[index]
      );
    }
    return true;
  }
  private async write(
    secret: ProviderSecret,
    draft: NativeDraft,
    spec: Spec,
    send: NativeSend,
    step: string,
    path: string,
    body: Row,
    kind: string,
    parentId: string,
    field: string,
    verify: (value: Row) => boolean,
    expectedState?: "paused" | "active",
    knownId?: string
  ): Promise<NativeReceipt> {
    const method = knownId ? ("PUT" as const) : ("POST" as const);
    const request = {
      provider: this.provider,
      operation: step,
      accountId: draft.accountId,
      customerId: spec.customerId,
      method,
      path,
      body,
    };
    const key = `microsoft:${step}:${createHash("sha256").update(JSON.stringify(request)).digest("hex").slice(0, 24)}`;
    const receipt = await send({ key, request }, async acknowledge => {
      const result = await this.request(
        secret,
        draft,
        spec,
        path,
        body,
        method
      );
      const externalId = knownId
        ? (updated(result), knownId)
        : added(result, field, path === "CampaignCriterions");
      await acknowledge?.({
        externalId,
        kind,
        parentId,
        configuredState: "unknown",
      });
      try {
        const observed = await this.read(
          secret,
          draft,
          spec,
          kind,
          externalId,
          parentId
        );
        if (
          !verify(observed) ||
          (expectedState && state(observed.Status) !== expectedState)
        )
          unknownOutcome();
      } catch {
        // Even a definite rejection of this subsequent read cannot establish
        // that the already accepted write was rejected. Never authorize replay.
        unknownOutcome();
      }
      return {
        externalId,
        kind,
        parentId,
        ...(expectedState ? { configuredState: expectedState } : {}),
      };
    });
    if (
      remoteId(receipt.externalId) !== (knownId ?? receipt.externalId) ||
      receipt.kind !== kind ||
      receipt.parentId !== parentId ||
      (expectedState && receipt.configuredState !== expectedState)
    )
      unknownOutcome();
    return receipt;
  }
  async publish(
    secret: ProviderSecret,
    draft: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication> {
    const spec = this.spec(draft);
    await this.preflight(secret, draft);
    const resources: NativeReceipt[] = [];
    const campaign = await this.write(
      secret,
      draft,
      spec,
      send,
      "campaign",
      "Campaigns",
      {
        AccountId: draft.accountId,
        Campaigns: [
          {
            Name: draft.name,
            CampaignType: "Search",
            Status: "Paused",
            BudgetType: "DailyBudgetStandard",
            DailyBudget: decimal(spec.dailyBudgetMinor),
            TimeZone: spec.timeZone,
            BiddingScheme: { Type: "EnhancedCpc" },
          },
        ],
      },
      "campaign",
      draft.accountId,
      "CampaignIds",
      value =>
        value.Name === draft.name &&
        wireMinor(value.DailyBudget) === spec.dailyBudgetMinor,
      "paused"
    );
    resources.push(campaign);
    const group = await this.write(
      secret,
      draft,
      spec,
      send,
      "ad_group",
      "AdGroups",
      {
        CampaignId: campaign.externalId,
        AdGroups: [
          {
            Name: spec.adGroupName,
            AdGroupType: "SearchStandard",
            Status: "Paused",
            CpcBid: { Amount: decimal(spec.bidMinor) },
            Language: spec.language,
            Network: spec.network,
            StartDate: dateBody(spec.startDate),
            EndDate: dateBody(spec.endDate),
          },
        ],
      },
      "ad_group",
      campaign.externalId,
      "AdGroupIds",
      value =>
        this.matches(spec, { externalId: "", kind: "ad_group" }, value, []),
      "paused"
    );
    resources.push(group);
    for (const [index, locationId] of spec.locationIds.entries()) {
      const criterion = { Type: "LocationCriterion", LocationId: locationId };
      resources.push(
        await this.write(
          secret,
          draft,
          spec,
          send,
          `location_${index}`,
          "CampaignCriterions",
          {
            CriterionType: "Targets",
            CampaignCriterions: [
              {
                Type: "BiddableCampaignCriterion",
                CampaignId: campaign.externalId,
                Criterion: criterion,
              },
            ],
          },
          "location",
          campaign.externalId,
          "CampaignCriterionIds",
          value => {
            const c = value.Criterion as Row | undefined;
            return c?.Type === criterion.Type && c.LocationId === locationId;
          }
        )
      );
    }
    resources.push(
      await this.write(
        secret,
        draft,
        spec,
        send,
        "location_intent",
        "CampaignCriterions",
        {
          CriterionType: "Targets",
          CampaignCriterions: [
            {
              Type: "BiddableCampaignCriterion",
              CampaignId: campaign.externalId,
              Criterion: {
                Type: "LocationIntentCriterion",
                IntentOption: "PeopleIn",
              },
            },
          ],
        },
        "location_intent",
        campaign.externalId,
        "CampaignCriterionIds",
        value => {
          const c = value.Criterion as Row | undefined;
          return (
            c?.Type === "LocationIntentCriterion" &&
            c.IntentOption === "PeopleIn"
          );
        }
      )
    );
    for (const [index, keyword] of spec.keywords.entries())
      resources.push(
        await this.write(
          secret,
          draft,
          spec,
          send,
          `keyword_${index}`,
          "Keywords",
          {
            AdGroupId: group.externalId,
            Keywords: [
              {
                Text: keyword.text,
                MatchType: keyword.matchType,
                Status: "Paused",
              },
            ],
          },
          "keyword",
          group.externalId,
          "KeywordIds",
          value =>
            value.Text === keyword.text &&
            value.MatchType === keyword.matchType,
          "paused"
        )
      );
    const asset = (text: string) => ({
      Asset: { Type: "TextAsset", Text: text },
    });
    resources.push(
      await this.write(
        secret,
        draft,
        spec,
        send,
        "ad",
        "Ads",
        {
          AdGroupId: group.externalId,
          Ads: [
            {
              Type: "ResponsiveSearch",
              Status: "Paused",
              FinalUrls: [spec.finalUrl],
              Headlines: spec.headlines.map(asset),
              Descriptions: spec.descriptions.map(asset),
            },
          ],
        },
        "ad",
        group.externalId,
        "AdIds",
        value => this.matches(spec, { externalId: "", kind: "ad" }, value, []),
        "paused"
      )
    );
    return { campaignId: campaign.externalId, resources };
  }
  private hierarchy(
    draft: NativeDraft,
    publication: NativePublication,
    spec: Spec
  ): NativeReceipt[] {
    identifier(publication.campaignId);
    if (!Array.isArray(publication.resources)) invalid();
    const resources = publication.resources;
    for (const resource of resources) identifier(resource.externalId);
    if (
      new Set(resources.map(r => `${r.kind}:${r.externalId}`)).size !==
      resources.length
    )
      invalid();
    const campaign = resources.filter(r => r.kind === "campaign"),
      group = resources.filter(r => r.kind === "ad_group"),
      ads = resources.filter(r => r.kind === "ad"),
      keywords = resources.filter(r => r.kind === "keyword"),
      locations = resources.filter(r => r.kind === "location"),
      intents = resources.filter(r => r.kind === "location_intent");
    if (
      campaign.length !== 1 ||
      campaign[0]!.externalId !== publication.campaignId ||
      campaign[0]!.parentId !== draft.accountId ||
      group.length !== 1 ||
      group[0]!.parentId !== publication.campaignId ||
      ads.length !== 1 ||
      keywords.length !== spec.keywords.length ||
      locations.length !== spec.locationIds.length ||
      intents.length !== 1 ||
      resources.length !== 4 + keywords.length + locations.length ||
      [...ads, ...keywords].some(r => r.parentId !== group[0]!.externalId) ||
      [...locations, ...intents].some(
        r => r.parentId !== publication.campaignId
      )
    )
      invalid();
    return resources;
  }
  async control(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    action: "pause" | "resume" | "change_budget",
    budgetMinor: string | null,
    send: NativeSend
  ): Promise<void> {
    const spec = this.spec(draft),
      resources = this.hierarchy(draft, publication, spec);
    if (!["pause", "resume", "change_budget"].includes(action)) invalid();
    if (action !== "change_budget" && budgetMinor !== null) invalid();
    const amount = action === "change_budget" ? minor(budgetMinor) : null;
    await this.preflight(secret, draft);
    if (amount !== null) {
      await this.read(
        secret,
        draft,
        spec,
        "campaign",
        publication.campaignId,
        draft.accountId
      );
      await this.write(
        secret,
        draft,
        spec,
        send,
        "budget",
        "Campaigns",
        {
          AccountId: draft.accountId,
          Campaigns: [
            { Id: publication.campaignId, DailyBudget: decimal(amount) },
          ],
        },
        "campaign",
        draft.accountId,
        "",
        value => wireMinor(value.DailyBudget) === amount,
        undefined,
        publication.campaignId
      );
      return;
    }
    const target =
      action === "pause" ? ("paused" as const) : ("active" as const);
    const status = action === "pause" ? "Paused" : "Active";
    const gating = resources.filter(r =>
      ["campaign", "ad_group", "ad", "keyword"].includes(r.kind)
    );
    // A partially resumed hierarchy remains gated by the paused campaign.
    const ordered =
      action === "pause"
        ? gating
        : [
            ...gating.filter(r => r.kind !== "campaign"),
            ...gating.filter(r => r.kind === "campaign"),
          ];
    if (action === "resume") {
      const campaign = await this.read(
        secret,
        draft,
        spec,
        "campaign",
        publication.campaignId,
        draft.accountId
      );
      if (state(campaign.Status) !== "paused")
        throw new ApplicationError("ACTION_NOT_ALLOWED");
      // Resolve every durable receipt under its expected parent before enabling anything.
      for (const resource of resources) {
        const observed = await this.read(
          secret,
          draft,
          spec,
          resource.kind,
          resource.externalId,
          resource.parentId!
        );
        if (!this.matches(spec, resource, observed, resources))
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      }
    }
    for (const resource of ordered) {
      const config: Record<
        string,
        { path: string; parent: string; items: string }
      > = {
        campaign: {
          path: "Campaigns",
          parent: "AccountId",
          items: "Campaigns",
        },
        ad_group: { path: "AdGroups", parent: "CampaignId", items: "AdGroups" },
        ad: { path: "Ads", parent: "AdGroupId", items: "Ads" },
        keyword: { path: "Keywords", parent: "AdGroupId", items: "Keywords" },
      };
      const update = config[resource.kind]!;
      await this.write(
        secret,
        draft,
        spec,
        send,
        `${action}_${resource.kind}`,
        update.path,
        {
          [update.parent]: resource.parentId!,
          [update.items]: [
            {
              Id: resource.externalId,
              Status: status,
              ...(resource.kind === "ad" ? { Type: "ResponsiveSearch" } : {}),
            },
          ],
        },
        resource.kind,
        resource.parentId!,
        "",
        () => true,
        target,
        resource.externalId
      );
    }
  }
  async observe(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication
  ): Promise<NativeObservation> {
    const spec = this.spec(draft),
      resources = this.hierarchy(draft, publication, spec);
    await this.preflight(secret, draft);
    const campaign = await this.read(
        secret,
        draft,
        spec,
        "campaign",
        publication.campaignId,
        draft.accountId
      ),
      budget = wireMinor(campaign.DailyBudget);
    if (campaign.Status === "Paused")
      return { configuration: "paused", dailyBudgetMinor: budget };
    if (campaign.Status !== "Active")
      return { configuration: "unknown", dailyBudgetMinor: budget };
    let paused = false;
    for (const resource of resources.filter(r => r.kind !== "campaign")) {
      const observed = await this.read(
        secret,
        draft,
        spec,
        resource.kind,
        resource.externalId,
        resource.parentId!
      );
      if (!this.matches(spec, resource, observed, resources))
        return { configuration: "unknown", dailyBudgetMinor: budget };
      if (resource.kind === "location" || resource.kind === "location_intent")
        continue;
      const observedState = state(observed.Status);
      if (observedState === "unknown")
        return { configuration: "unknown", dailyBudgetMinor: budget };
      paused ||= observedState === "paused";
    }
    return {
      configuration: paused ? "paused" : "active",
      dailyBudgetMinor: budget,
    };
  }
  validateReportWindow(from: string, to: string) {
    reportWindow(from, to);
  }
  async requestReport(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    from: string,
    to: string,
    send: NativeSend
  ) {
    const spec = this.spec(draft);
    this.hierarchy(draft, publication, spec);
    return requestMicrosoftReport(
      this.gateway,
      secret,
      draft,
      publication,
      from,
      to,
      this.headers(secret, draft, spec),
      send
    );
  }
  async collectReport(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    ticket: NativeReceipt,
    from: string,
    to: string
  ) {
    const spec = this.spec(draft);
    this.hierarchy(draft, publication, spec);
    return collectMicrosoftReport(
      this.gateway,
      draft,
      publication,
      ticket,
      from,
      to,
      this.headers(secret, draft, spec)
    );
  }
  async metrics(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication,
    _from: string,
    _to: string
  ): Promise<NativeMetrics> {
    // Reporting is asynchronous and downloads a separate report. No synthetic
    // zeroes or invented synchronous CampaignManagement metrics endpoint.
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }
}
