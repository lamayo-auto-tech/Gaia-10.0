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
import { compileTikTokSmartPlusPausedCampaign } from "./tiktok-smartplus.js";

/** Official SDK f809c396520df2d7b201a9ccc5378d822b728ed3, API v1.3.
 * x-open-rules establish the hierarchy response fields. They do not establish
 * asset readiness, Smart+ eligibility, or report metric units. Publication stays
 * blocked at preflight until those contracts can be verified; see the dossier.
 */
export const tiktokPublisherContract = {
  sourceCommit: "f809c396520df2d7b201a9ccc5378d822b728ed3",
  format: "smart_plus_web_conversions",
  budgetPeriod: "lifetime",
  publicationSupported: false,
  unsupported: [
    "asset_ownership_and_readiness",
    "smart_plus_eligibility",
    "report_metric_definitions_and_units",
  ],
} as const;

interface Configuration extends Record<string, unknown> {
  campaignRequestId: string;
  groupRequestId: string;
  budgetPeriod: "lifetime";
  nativeBudgetDecimal: string;
  timeZone: string;
  groupName: string;
  adName: string;
  scheduleStartTime: string;
  scheduleEndTime: string;
  pixelId: string;
  locationIds: string[];
  identityId: string;
  identityType: "CUSTOMIZED_USER";
  videoId: string;
  adText: string;
  landingPageUrl: string;
  callToAction: "SHOP_NOW";
  specialIndustries: ("CREDIT" | "EMPLOYMENT" | "HOUSING")[];
}
const configurationFields = [
  "campaignRequestId",
  "groupRequestId",
  "budgetPeriod",
  "nativeBudgetDecimal",
  "timeZone",
  "groupName",
  "adName",
  "scheduleStartTime",
  "scheduleEndTime",
  "pixelId",
  "locationIds",
  "identityId",
  "identityType",
  "videoId",
  "adText",
  "landingPageUrl",
  "callToAction",
  "specialIndustries",
] as const;
const envelopeFields = [
  "provider",
  "format",
  "accountId",
  "name",
  "currency",
  "configuration",
];
// Deliberately bounded ISO 4217 subset; never assume every three-letter currency
// has two minor digits. Extending this set requires confirming the account unit.
const currencyDigits: Record<string, number> = {
  USD: 2,
  BRL: 2,
  EUR: 2,
  GBP: 2,
  CAD: 2,
  AUD: 2,
  NZD: 2,
  SGD: 2,
  HKD: 2,
  MXN: 2,
  JPY: 0,
  KRW: 0,
};
function invalid(): never {
  throw new ApplicationError("INVALID_INPUT");
}
function unsupported(): never {
  throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
}
function uncertain(): never {
  throw new ProviderFailure("REMOTE_OUTCOME_UNKNOWN", "unknown");
}
function record(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null
    ? (value as Record<string, unknown>)
    : undefined;
}
function fields(
  value: unknown,
  expected: readonly string[]
): Record<string, unknown> {
  const row = record(value);
  if (
    !row ||
    Reflect.ownKeys(row).length !== expected.length ||
    !Reflect.ownKeys(row).every(
      key => typeof key === "string" && expected.includes(key)
    ) ||
    !expected.every(
      key =>
        Object.hasOwn(row, key) &&
        Object.getOwnPropertyDescriptor(row, key)?.get === undefined &&
        Object.getOwnPropertyDescriptor(row, key)?.set === undefined
    )
  )
    invalid();
  return row;
}
function int64(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[1-9]\d{0,18}$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}
function boundedText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= max &&
    !Array.from(value).some(
      c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127
    )
  );
}
function decimal(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(value) &&
    /[1-9]/.test(value)
  );
}
function denseArray(value: unknown, max: number): value is unknown[] {
  return (
    Array.isArray(value) &&
    value.length <= max &&
    Reflect.ownKeys(value).length === value.length + 1 &&
    Array.from({ length: value.length }, (_, index) =>
      Object.hasOwn(value, index)
    ).every(Boolean)
  );
}
function validLocalTime(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
  )
    return false;
  const parsed = new Date(value.replace(" ", "T") + "Z");
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 19).replace("T", " ") === value
  );
}
function validZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
function reservation(amount: string, currency: string): string {
  const digits = currencyDigits[currency];
  if (digits === undefined) unsupported();
  const [whole = "", fraction = ""] = amount.split(".");
  const base =
    BigInt(whole) * 10n ** BigInt(digits) +
    BigInt(fraction.slice(0, digits).padEnd(digits, "0") || "0");
  // Round only the reservation upwards when native precision is subminor.
  return String(base + (/[1-9]/.test(fraction.slice(digits)) ? 1n : 0n));
}
function nativeAmount(minor: string, currency: string): string {
  if (!/^[1-9]\d{0,17}$/.test(minor)) invalid();
  const digits = currencyDigits[currency];
  if (digits === undefined) unsupported();
  const padded = minor.padStart(digits + 1, "0");
  const result = digits
    ? `${padded.slice(0, -digits)}.${padded.slice(-digits)}`
    : padded;
  if (!decimal(result)) invalid();
  return result;
}
function bodyWithBudget(body: Record<string, unknown>, budget: string): string {
  return JSON.stringify(body).slice(0, -1) + ',"budget":' + budget + "}";
}
function comparableAmount(value: string): string {
  const [whole = "", fraction = ""] = value.split(".");
  return `${whole}.${fraction.replace(/0+$/, "")}`;
}

export class TikTokPublisher implements NativePublisher {
  readonly provider = "tiktok_ads" as const;
  readonly format = tiktokPublisherContract.format;
  constructor(private readonly gateway: ProviderGateway) {}

  validate(input: unknown): NativeDraft {
    const row = fields(input, envelopeFields);
    if (row.provider !== this.provider || row.format !== this.format)
      unsupported();
    if (
      !int64(row.accountId) ||
      !boundedText(row.name, 512) ||
      typeof row.currency !== "string"
    )
      invalid();
    if (!Object.hasOwn(currencyDigits, row.currency)) unsupported();
    const config = fields(row.configuration, configurationFields);
    if (
      !int64(config.campaignRequestId) ||
      !int64(config.groupRequestId) ||
      config.campaignRequestId === config.groupRequestId ||
      config.budgetPeriod !== "lifetime" ||
      !decimal(config.nativeBudgetDecimal) ||
      !validZone(config.timeZone) ||
      !boundedText(config.groupName, 512) ||
      !boundedText(config.adName, 512) ||
      !validLocalTime(config.scheduleStartTime) ||
      !validLocalTime(config.scheduleEndTime) ||
      config.scheduleEndTime <= config.scheduleStartTime ||
      !int64(config.pixelId) ||
      !denseArray(config.locationIds, 100) ||
      config.locationIds.length < 1 ||
      !config.locationIds.every(int64) ||
      new Set(config.locationIds).size !== config.locationIds.length ||
      !boundedText(config.identityId, 256) ||
      !boundedText(config.videoId, 256) ||
      !boundedText(config.adText, 100) ||
      config.identityType !== "CUSTOMIZED_USER" ||
      config.callToAction !== "SHOP_NOW" ||
      !denseArray(config.specialIndustries, 3) ||
      new Set(config.specialIndustries).size !==
        config.specialIndustries.length ||
      !config.specialIndustries.every(
        item =>
          typeof item === "string" &&
          ["CREDIT", "EMPLOYMENT", "HOUSING"].includes(item)
      ) ||
      typeof config.landingPageUrl !== "string" ||
      config.landingPageUrl.length > 2048 ||
      Array.from(config.landingPageUrl).some(
        c => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127
      )
    )
      invalid();
    let landing: URL;
    try {
      landing = new URL(config.landingPageUrl);
    } catch {
      invalid();
    }
    if (
      landing.protocol !== "https:" ||
      landing.username ||
      landing.password ||
      landing.hash
    )
      invalid();
    return {
      provider: this.provider,
      format: this.format,
      accountId: row.accountId,
      name: row.name,
      currency: row.currency,
      dailyBudgetMinor: reservation(config.nativeBudgetDecimal, row.currency),
      configuration: structuredClone(config),
    };
  }

  private checked(
    draft: NativeDraft
  ): NativeDraft & { configuration: Configuration } {
    const row = fields(draft, [...envelopeFields, "dailyBudgetMinor"]);
    const input = Object.fromEntries(
      envelopeFields.map(key => [key, row[key]])
    );
    const validated = this.validate(input);
    if (validated.dailyBudgetMinor !== row.dailyBudgetMinor) invalid();
    return validated as NativeDraft & { configuration: Configuration };
  }
  private headers(
    secret: ProviderSecret,
    accountId: string
  ): Record<string, string> {
    if (
      secret.provider !== this.provider ||
      secret.accountId !== accountId ||
      typeof secret.accessToken !== "string" ||
      !secret.accessToken ||
      secret.accessToken.length > 8192 ||
      /[\r\n]/.test(secret.accessToken)
    )
      throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
    return {
      "Access-Token": secret.accessToken,
      "Content-Type": "application/json",
    };
  }
  private async response(
    secret: ProviderSecret,
    accountId: string,
    path: string,
    query?: Record<string, unknown>,
    body?: string
  ): Promise<Record<string, unknown>> {
    const headers = this.headers(secret, accountId);
    const params =
      query &&
      new URLSearchParams(
        Object.entries(query).map(([key, value]) => [
          key,
          typeof value === "string" ? value : JSON.stringify(value),
        ])
      );
    const response = await this.gateway.request(
      `https://business-api.tiktok.com/open_api/v1.3/${path}/${params ? `?${params}` : ""}`,
      {
        method: body === undefined ? "GET" : "POST",
        headers,
        ...(body === undefined ? {} : { body }),
      }
    );
    if (response.code !== 0) {
      const code = response.code;
      if (
        typeof code === "number" &&
        [40001, 40104, 40105, 40106].includes(code)
      )
        throw new ProviderFailure("PROVIDER_CREDENTIAL_INVALID", "rejected");
      if (typeof code === "number" && [40002, 40100].includes(code))
        throw new ProviderFailure("PROVIDER_PERMISSION_MISSING", "rejected");
      // An undocumented code or malformed HTTP-200 body proves no write outcome.
      if (body !== undefined) uncertain();
      throw new ProviderFailure(
        code === 40102 ? "RATE_LIMITED" : "PROVIDER_UNAVAILABLE",
        "unknown"
      );
    }
    const data = record(response.data);
    if (!data) {
      if (body !== undefined) uncertain();
      throw new ApplicationError("PROVIDER_UNAVAILABLE");
    }
    return data;
  }
  private async account(
    secret: ProviderSecret,
    draft: NativeDraft
  ): Promise<NativeAccount> {
    this.headers(secret, draft.accountId);
    const verification = await this.gateway.verify(secret);
    if (verification.hasMore || verification.accounts.length !== 1)
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    const account = verification.accounts[0]!;
    if (
      account.id !== draft.accountId ||
      account.currency !== draft.currency ||
      !validZone(account.timeZone) ||
      account.timeZone !== draft.configuration.timeZone
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return {
      id: account.id,
      currency: account.currency,
      timeZone: account.timeZone,
    };
  }

  async preflight(
    secret: ProviderSecret,
    input: NativeDraft
  ): Promise<NativeAccount> {
    const draft = this.checked(input);
    await this.account(secret, draft);
    // The pinned official SDK only exposes opaque data for identity/get,
    // file/video/ad/info, pixel/list and tool/region. A guessed list/status field
    // cannot establish ownership, processing completion or Smart+ eligibility.
    unsupported();
  }

  private async write(
    secret: ProviderSecret,
    draft: NativeDraft,
    key: string,
    path: string,
    body: string,
    send: NativeSend,
    decode: (
      data: Record<string, unknown>
    ) => Promise<NativeReceipt> | NativeReceipt
  ): Promise<NativeReceipt> {
    this.headers(secret, draft.accountId);
    return send(
      {
        key: `tiktok:${draft.accountId}:${key}`,
        request: { method: "POST", path: `/open_api/v1.3/${path}/`, body },
      },
      async () => {
        try {
          return await decode(
            await this.response(secret, draft.accountId, path, undefined, body)
          );
        } catch (error) {
          if (
            error instanceof ProviderFailure &&
            [
              "PROVIDER_CREDENTIAL_INVALID",
              "PROVIDER_PERMISSION_MISSING",
              "REMOTE_OUTCOME_UNKNOWN",
            ].includes(error.code)
          )
            throw error;
          // The gateway's generic HTTP 4xx classification is insufficient evidence
          // that a native write had no effect. Never automatically repeat it.
          uncertain();
        }
      }
    );
  }
  private receipt(
    data: Record<string, unknown>,
    draft: NativeDraft,
    kind: "campaign" | "adgroup" | "ad",
    parentId?: string,
    campaignId?: string
  ): NativeReceipt {
    const externalId = data[kind === "ad" ? "smart_plus_ad_id" : `${kind}_id`];
    if (
      !int64(externalId) ||
      data.advertiser_id !== draft.accountId ||
      data.operation_status !== "DISABLE" ||
      (kind === "adgroup" && data.campaign_id !== parentId) ||
      (kind === "ad" &&
        (data.adgroup_id !== parentId || data.campaign_id !== campaignId))
    )
      uncertain();
    return {
      externalId,
      kind,
      ...(parentId ? { parentId } : {}),
      configuredState: "paused",
    };
  }

  async publish(
    secret: ProviderSecret,
    input: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication> {
    const draft = this.checked(input),
      config = draft.configuration;
    await this.preflight(secret, draft);
    const campaignBody = compileTikTokSmartPlusPausedCampaign({
      advertiserId: draft.accountId,
      campaignName: draft.name,
      requestId: config.campaignRequestId,
      objective: "WEB_CONVERSIONS",
      budgetMode: "BUDGET_MODE_TOTAL",
      nativeBudgetDecimal: config.nativeBudgetDecimal,
      operationStatus: "DISABLE",
      salesDestination: "WEBSITE",
      specialIndustries: config.specialIndustries,
    }).body;
    const campaign = await this.write(
      secret,
      draft,
      `campaign:create:${config.campaignRequestId}`,
      "smart_plus/campaign/create",
      campaignBody,
      send,
      data => this.receipt(data, draft, "campaign")
    );
    const groupBody = bodyWithBudget(
      {
        advertiser_id: draft.accountId,
        campaign_id: campaign.externalId,
        adgroup_name: config.groupName,
        request_id: config.groupRequestId,
        promotion_type: "WEBSITE",
        targeting_spec: { location_ids: config.locationIds },
        schedule_type: "SCHEDULE_START_END",
        schedule_start_time: config.scheduleStartTime,
        schedule_end_time: config.scheduleEndTime,
        optimization_goal: "CONVERT",
        optimization_event: "PURCHASE_OF_GOODS",
        pixel_id: config.pixelId,
        billing_event: "OCPM",
        bid_type: "BID_TYPE_NO_BID",
        budget_mode: "BUDGET_MODE_TOTAL",
        operation_status: "DISABLE",
        placement_type: "PLACEMENT_TYPE_NORMAL",
        placements: ["PLACEMENT_TIKTOK"],
      },
      config.nativeBudgetDecimal
    );
    const group = await this.write(
      secret,
      draft,
      `adgroup:create:${config.groupRequestId}`,
      "smart_plus/adgroup/create",
      groupBody,
      send,
      data => this.receipt(data, draft, "adgroup", campaign.externalId)
    );
    const adBody = JSON.stringify({
      advertiser_id: draft.accountId,
      adgroup_id: group.externalId,
      ad_name: config.adName,
      operation_status: "DISABLE",
      creative_list: [
        {
          creative_info: {
            ad_format: "SINGLE_VIDEO",
            identity_id: config.identityId,
            identity_type: config.identityType,
            video_info: { video_id: config.videoId },
          },
        },
      ],
      ad_text_list: [{ ad_text: config.adText }],
      landing_page_url_list: [{ landing_page_url: config.landingPageUrl }],
      call_to_action_list: [{ call_to_action: config.callToAction }],
    });
    const ad = await this.write(
      secret,
      draft,
      `ad:create:${config.campaignRequestId}:${config.groupRequestId}`,
      "smart_plus/ad/create",
      adBody,
      send,
      data =>
        this.receipt(data, draft, "ad", group.externalId, campaign.externalId)
    );
    return {
      campaignId: campaign.externalId,
      resources: [campaign, group, ad],
    };
  }

  private publication(publication: NativePublication): {
    campaign: NativeReceipt;
    group: NativeReceipt;
    ad: NativeReceipt;
  } {
    fields(publication, ["campaignId", "resources"]);
    if (
      !int64(publication.campaignId) ||
      !Array.isArray(publication.resources) ||
      publication.resources.length !== 3
    )
      invalid();
    const resources = publication.resources;
    for (const resource of resources) {
      const row = record(resource);
      if (
        !row ||
        Object.keys(row).some(
          key =>
            !["externalId", "kind", "parentId", "configuredState"].includes(key)
        ) ||
        !int64(row.externalId)
      )
        invalid();
    }
    const campaign = resources.find(resource => resource.kind === "campaign");
    const group = resources.find(resource => resource.kind === "adgroup");
    const ad = resources.find(resource => resource.kind === "ad");
    if (
      !campaign ||
      !group ||
      !ad ||
      campaign.externalId !== publication.campaignId ||
      campaign.parentId !== undefined ||
      group.parentId !== campaign.externalId ||
      ad.parentId !== group.externalId ||
      new Set(resources.map(resource => resource.externalId)).size !== 3
    )
      invalid();
    return { campaign, group, ad };
  }
  private async resource(
    secret: ProviderSecret,
    draft: NativeDraft,
    kind: "campaign" | "adgroup" | "ad",
    externalId: string,
    parentId?: string,
    campaignId?: string
  ): Promise<Record<string, unknown>> {
    const idField = kind === "ad" ? "smart_plus_ad_id" : `${kind}_id`;
    const filter = { [`${idField}s`]: [externalId] };
    const data = await this.response(
      secret,
      draft.accountId,
      `smart_plus/${kind}/get`,
      {
        advertiser_id: draft.accountId,
        filtering: filter,
        page: 1,
        page_size: 2,
      }
    );
    const list = data.list;
    const row =
      Array.isArray(list) && list.length === 1 ? record(list[0]) : undefined;
    if (
      !row ||
      row[idField] !== externalId ||
      row.advertiser_id !== draft.accountId ||
      (kind === "adgroup" && row.campaign_id !== parentId) ||
      (kind === "ad" &&
        (row.adgroup_id !== parentId || row.campaign_id !== campaignId))
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return row;
  }
  async observe(
    secret: ProviderSecret,
    input: NativeDraft,
    publication: NativePublication
  ): Promise<NativeObservation> {
    const draft = this.checked(input),
      resources = this.publication(publication);
    const campaign = await this.resource(
      secret,
      draft,
      "campaign",
      resources.campaign.externalId
    );
    const group = await this.resource(
      secret,
      draft,
      "adgroup",
      resources.group.externalId,
      resources.campaign.externalId
    );
    const ad = await this.resource(
      secret,
      draft,
      "ad",
      resources.ad.externalId,
      resources.group.externalId,
      resources.campaign.externalId
    );
    const statuses = [campaign, group, ad].map(row => row.operation_status);
    const configuration = statuses.every(status => status === "DISABLE")
      ? "paused"
      : statuses.every(status => status === "ENABLE")
        ? "active"
        : "unknown";
    // JSON floating-point decoding may already have rounded native budget. Only
    // accept exact decimal strings; an absent/ambiguous amount stays unknown.
    const budget = campaign.budget;
    const groupBudget = group.budget;
    const dailyBudgetMinor =
      campaign.budget_mode === "BUDGET_MODE_TOTAL" &&
      group.budget_mode === "BUDGET_MODE_TOTAL" &&
      decimal(budget) &&
      decimal(groupBudget) &&
      reservation(budget, draft.currency) ===
        reservation(groupBudget, draft.currency)
        ? reservation(budget, draft.currency)
        : null;
    return { configuration, dailyBudgetMinor };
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
      resources = this.publication(publication);
    if (
      !["pause", "resume", "change_budget"].includes(action) ||
      (action === "change_budget" ? budgetMinor === null : budgetMinor !== null)
    )
      invalid();
    if (action === "resume") await this.preflight(secret, draft);
    const observed = await this.observe(secret, draft, publication);
    if (action === "change_budget") {
      const budget = nativeAmount(budgetMinor!, draft.currency);
      await this.account(secret, draft);
      for (const [kind, resource] of [
        ["campaign", resources.campaign],
        ["adgroup", resources.group],
      ] as const) {
        const idField = `${kind}_id`;
        const body = bodyWithBudget(
          { advertiser_id: draft.accountId, [idField]: resource.externalId },
          budget
        );
        await this.write(
          secret,
          draft,
          `${kind}:budget:${resource.externalId}:${budgetMinor}`,
          `smart_plus/${kind}/update`,
          body,
          send,
          async data => {
            if (
              data[idField] !== resource.externalId ||
              data.advertiser_id !== draft.accountId ||
              (kind === "adgroup" &&
                data.campaign_id !== resources.campaign.externalId)
            )
              uncertain();
            // A double cannot prove arbitrary decimal equality. Readback remains a
            // separate engine observation; never silently accept an inexact echo.
            if (
              !decimal(data.budget) ||
              comparableAmount(data.budget) !== comparableAmount(budget) ||
              data.budget_mode !== "BUDGET_MODE_TOTAL"
            )
              uncertain();
            if (
              (observed.configuration === "paused" &&
                data.operation_status !== "DISABLE") ||
              (observed.configuration === "active" &&
                data.operation_status !== "ENABLE") ||
              (observed.configuration === "unknown" &&
                !["DISABLE", "ENABLE"].includes(String(data.operation_status)))
            )
              uncertain();
            return {
              ...resource,
              configuredState:
                observed.configuration === "paused"
                  ? "paused"
                  : observed.configuration === "active"
                    ? "active"
                    : "unknown",
            };
          }
        );
      }
      return;
    }
    const operationStatus = action === "pause" ? "DISABLE" : "ENABLE";
    const order =
      action === "pause"
        ? ([
            ["campaign", resources.campaign],
            ["adgroup", resources.group],
            ["ad", resources.ad],
          ] as const)
        : ([
            ["ad", resources.ad],
            ["adgroup", resources.group],
            ["campaign", resources.campaign],
          ] as const);
    for (const [kind, resource] of order) {
      const idField = kind === "ad" ? "smart_plus_ad_id" : `${kind}_id`;
      const body = JSON.stringify({
        advertiser_id: draft.accountId,
        [`${idField}s`]: [resource.externalId],
        operation_status: operationStatus,
      });
      await this.write(
        secret,
        draft,
        `${kind}:${action}:${resource.externalId}`,
        `smart_plus/${kind}/status/update`,
        body,
        send,
        async data => {
          if (kind === "ad") {
            if (
              !Array.isArray(data.smart_plus_ad_ids) ||
              data.smart_plus_ad_ids.length !== 1 ||
              data.smart_plus_ad_ids[0] !== resource.externalId
            )
              uncertain();
          } else {
            const list = data[`${kind}_list`];
            const item =
              Array.isArray(list) && list.length === 1
                ? record(list[0])
                : undefined;
            if (
              !item ||
              item[idField] !== resource.externalId ||
              (data.error_list !== undefined &&
                (!Array.isArray(data.error_list) ||
                  data.error_list.length !== 0))
            )
              uncertain();
          }
          const actual = await this.resource(
            secret,
            draft,
            kind,
            resource.externalId,
            kind === "ad"
              ? resources.group.externalId
              : kind === "adgroup"
                ? resources.campaign.externalId
                : undefined,
            resources.campaign.externalId
          );
          if (actual.operation_status !== operationStatus) uncertain();
          return {
            ...resource,
            configuredState: action === "pause" ? "paused" : "active",
          };
        }
      );
    }
  }

  async metrics(
    secret: ProviderSecret,
    input: NativeDraft,
    publication: NativePublication,
    from: string,
    to: string
  ): Promise<NativeMetrics> {
    const draft = this.checked(input);
    this.headers(secret, draft.accountId);
    this.publication(publication);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
      from > to ||
      !validLocalTime(`${from} 00:00:00`) ||
      !validLocalTime(`${to} 00:00:00`)
    )
      invalid();
    // report_integrated_get.yml only has arbitrary metric/dimension strings and
    // forwards opaque stats_data. Spend units, definitions and account-timezone
    // behavior are unspecified. Never turn missing/unknown rows into zeroes.
    unsupported();
  }
}
