import { ApplicationError } from "../../domain/errors.js";

/** Native, offline compilation only. This does not authorize or send a campaign. */
export const tiktokSmartPlusContract = {
  sourceCommit: "f809c396520df2d7b201a9ccc5378d822b728ed3",
  schemaSha256:
    "c2562971cacf63254be763b0d89368fbed36cee14afe5e9adb3591c076bcbfb8",
  method: "POST",
  host: "business-api.tiktok.com",
  path: "/open_api/v1.3/smart_plus/campaign/create/",
} as const;

export interface TikTokSmartPlusPausedCampaign {
  advertiserId: string;
  campaignName: string;
  /** Persist with the intent before sending. The native contract requires int64. */
  requestId: string;
  objective: "WEB_CONVERSIONS";
  budgetMode: "BUDGET_MODE_TOTAL";
  /** Already expressed in provider-native units; no GAIA budget conversion. */
  nativeBudgetDecimal: string;
  operationStatus: "DISABLE";
  salesDestination: "WEBSITE";
  specialIndustries: ("CREDIT" | "EMPLOYMENT" | "HOUSING")[];
}
const fields = [
  "advertiserId",
  "campaignName",
  "requestId",
  "objective",
  "budgetMode",
  "nativeBudgetDecimal",
  "operationStatus",
  "salesDestination",
  "specialIndustries",
];
function int64(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[1-9][0-9]{0,18}$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
  );
}

/** Return exact JSON bytes, preserving IDs and decimal budget lexical precision. */
export function compileTikTokSmartPlusPausedCampaign(input: unknown): {
  contract: typeof tiktokSmartPlusContract;
  body: string;
} {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ApplicationError("INVALID_INPUT");
  const v = input as Record<string, unknown>;
  if (
    Object.keys(v).length !== fields.length ||
    !Object.keys(v).every(k => fields.includes(k)) ||
    !int64(v.advertiserId) ||
    !int64(v.requestId) ||
    typeof v.campaignName !== "string" ||
    v.campaignName.trim().length === 0 ||
    v.campaignName.length > 512 ||
    Array.from(v.campaignName).some(char => char.charCodeAt(0) < 32) ||
    v.objective !== "WEB_CONVERSIONS" ||
    v.budgetMode !== "BUDGET_MODE_TOTAL" ||
    v.operationStatus !== "DISABLE" ||
    v.salesDestination !== "WEBSITE" ||
    typeof v.nativeBudgetDecimal !== "string" ||
    !/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,6})?$/.test(v.nativeBudgetDecimal) ||
    !/[1-9]/.test(v.nativeBudgetDecimal) ||
    !Array.isArray(v.specialIndustries) ||
    v.specialIndustries.length > 3 ||
    new Set(v.specialIndustries).size !== v.specialIndustries.length ||
    !v.specialIndustries.every(x =>
      ["CREDIT", "EMPLOYMENT", "HOUSING"].includes(x)
    )
  )
    throw new ApplicationError("INVALID_INPUT");
  const properties = {
    advertiser_id: v.advertiserId,
    campaign_name: v.campaignName,
    request_id: v.requestId,
    objective_type: v.objective,
    budget_mode: v.budgetMode,
    operation_status: v.operationStatus,
    sales_destination: v.salesDestination,
    special_industries: v.specialIndustries,
  };
  // The native schema is a JSON number. Serialize its validated decimal lexeme
  // directly instead of rounding via Number, or sending a JSON string.
  const body =
    JSON.stringify(properties).slice(0, -1) +
    ',"budget":' +
    v.nativeBudgetDecimal +
    "}";
  return { contract: tiktokSmartPlusContract, body };
}
