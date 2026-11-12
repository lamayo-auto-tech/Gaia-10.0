import { ApplicationError } from "../../domain/errors.js";

// Pinterest v5.28.0, api-description 51aca009f10a90283ccdf3956d509fc995ebac23.
// Native preparation only. Nothing here grants access, sends HTTP or enables publication.
export const pinterestNativeContract = {
  version: "5.28.0",
  sourceCommit: "51aca009f10a90283ccdf3956d509fc995ebac23",
  sourceSha256:
    "1f14913381fe507d55e9e162c717b4b79f11077dcaf2329bb68d4f46940964a7",
} as const;

export interface PinterestConsiderationSpec {
  accountId: string;
  campaignName: string;
  groupName: string;
  adName: string;
  // Already queried/selected provider resource identifiers, never generated from names.
  pinId: string;
  locationCodes: string[];
  dailyBudgetMicros: string;
  bidMicros: string;
  startTime: number;
  endTime: number;
}
export interface PinterestNativeRequest {
  method: "POST";
  path: string;
  body: Record<string, unknown>[];
}
function invalid(): never {
  throw new ApplicationError("INVALID_INPUT");
}
function identifier(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{0,39}$/.test(value)) invalid();
  return value;
}
function title(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 255)
    invalid();
  return value;
}
function microInteger(value: unknown) {
  // JSON numbers cannot transport arbitrary integer micros without rounding.
  if (typeof value !== "string" || !/^[1-9]\d{0,15}$/.test(value)) invalid();
  const amount = BigInt(value);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER)) invalid();
  return Number(amount);
}
function validated(spec: PinterestConsiderationSpec) {
  identifier(spec.accountId);
  identifier(spec.pinId);
  title(spec.campaignName);
  title(spec.groupName);
  title(spec.adName);
  microInteger(spec.dailyBudgetMicros);
  microInteger(spec.bidMicros);
  if (
    !Number.isSafeInteger(spec.startTime) ||
    !Number.isSafeInteger(spec.endTime) ||
    spec.startTime <= 0 ||
    spec.endTime <= spec.startTime ||
    !Array.isArray(spec.locationCodes) ||
    spec.locationCodes.length < 1 ||
    spec.locationCodes.length > 100 ||
    spec.locationCodes.some(
      v => typeof v !== "string" || !/^[A-Z]{2}$|^\d{1,10}$/.test(v)
    ) ||
    new Set(spec.locationCodes).size !== spec.locationCodes.length
  )
    invalid();
  return `/v5/ad_accounts/${spec.accountId}`;
}

export function pinterestCampaignRequest(
  spec: PinterestConsiderationSpec
): PinterestNativeRequest {
  const base = validated(spec);
  return {
    method: "POST",
    path: `${base}/campaigns`,
    body: [
      {
        name: spec.campaignName,
        objective_type: "CONSIDERATION",
        status: "PAUSED",
        is_campaign_budget_optimization: false,
        is_automated_campaign: false,
        is_performance_plus: false,
        is_flexible_daily_budgets: false,
        start_time: spec.startTime,
        end_time: spec.endTime,
      },
    ],
  };
}
export function pinterestGroupRequest(
  spec: PinterestConsiderationSpec,
  confirmedCampaignId: string
): PinterestNativeRequest {
  const base = validated(spec);
  identifier(confirmedCampaignId);
  return {
    method: "POST",
    path: `${base}/ad_groups`,
    body: [
      {
        name: spec.groupName,
        campaign_id: confirmedCampaignId,
        status: "PAUSED",
        billable_event: "CLICKTHROUGH",
        bid_strategy_type: "MAX_BID",
        bid_in_micro_currency: microInteger(spec.bidMicros),
        budget_type: "DAILY",
        budget_in_micro_currency: microInteger(spec.dailyBudgetMicros),
        start_time: spec.startTime,
        end_time: spec.endTime,
        pacing_delivery_type: "STANDARD",
        placement_group: "ALL",
        targeting_spec: { LOCATION: [...spec.locationCodes] },
      },
    ],
  };
}
export function pinterestAdRequest(
  spec: PinterestConsiderationSpec,
  confirmedGroupId: string
): PinterestNativeRequest {
  const base = validated(spec);
  identifier(confirmedGroupId);
  return {
    method: "POST",
    path: `${base}/ads`,
    body: [
      {
        name: spec.adName,
        ad_group_id: confirmedGroupId,
        pin_id: spec.pinId,
        creative_type: "REGULAR",
        status: "PAUSED",
      },
    ],
  };
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
// A single-item 200 batch is not itself confirmation. Missing ownership/status or
// item errors leave the write uncertain; callers must retain intent and reconcile.
export function pinterestPausedReceipt(
  value: unknown,
  expected: {
    accountId: string;
    campaignId?: string;
    groupId?: string;
    pinId?: string;
  }
): { externalId: string; configuredState: "paused" } {
  identifier(expected.accountId);
  for (const id of [expected.campaignId, expected.groupId, expected.pinId])
    if (id !== undefined) identifier(id);
  const root = record(value);
  const items = root?.items;
  const item =
    Array.isArray(items) && items.length === 1 ? record(items[0]) : undefined;
  const data = record(item?.data);
  const exceptions = item?.exceptions;
  if (
    !data ||
    (exceptions !== undefined &&
      (!Array.isArray(exceptions) || exceptions.length !== 0)) ||
    typeof data.id !== "string" ||
    !/^[1-9]\d{0,39}$/.test(data.id) ||
    data.ad_account_id !== expected.accountId ||
    data.status !== "PAUSED" ||
    (expected.campaignId !== undefined &&
      data.campaign_id !== expected.campaignId) ||
    (expected.groupId !== undefined && data.ad_group_id !== expected.groupId) ||
    (expected.pinId !== undefined && data.pin_id !== expected.pinId)
  ) {
    throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
  }
  return { externalId: data.id, configuredState: "paused" };
}
