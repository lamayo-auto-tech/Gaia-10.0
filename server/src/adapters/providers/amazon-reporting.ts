import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { TextDecoder } from "node:util";
import type { ProviderGateway } from "./gateway.js";
import type {
  NativeDraft,
  NativePublication,
  NativeReceipt,
  NativeSend,
  NativeReportResult,
  NativeAccount,
} from "./native-types.js";
import { ApplicationError } from "../../domain/errors.js";
import { reportWindow, reportInteger, reportMicros } from "./report-formats.js";
import { REPORT_EXPANDED_LIMIT } from "./report-download.js";
// Official amzn/ads-advanced-tools-docs d0a0dd9, Amazon_Ads_API collection,
// Create report/SP daily campaign report and Report status. Never mix Unified reporting.
const columns = [
  "campaignId",
  "impressions",
  "clicks",
  "cost",
  "campaignBudgetCurrencyCode",
  "date",
];
const fail = (): never => {
  throw new ApplicationError("PROVIDER_UNAVAILABLE");
};
const object = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : fail();
const id = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9-]{1,128}$/.test(v);
function specification(from: string, to: string) {
  reportWindow(from, to);
  return {
    name: "GAIA campaign report",
    startDate: from,
    endDate: to,
    configuration: {
      adProduct: "SPONSORED_PRODUCTS",
      groupBy: ["campaign"],
      columns,
      reportTypeId: "spCampaigns",
      timeUnit: "DAILY",
      format: "GZIP_JSON",
    },
  };
}
export async function requestAmazonReport(
  gateway: ProviderGateway,
  origin: string,
  headers: Record<string, string>,
  draft: NativeDraft,
  publication: NativePublication,
  from: string,
  to: string,
  send: NativeSend
): Promise<NativeReceipt> {
  const body = specification(from, to),
    request = {
      provider: "amazon_ads",
      accountId: draft.accountId,
      region: draft.configuration.region,
      method: "POST",
      path: "/reporting/reports",
      body,
    };
  const key =
    "amazon:report:" +
    createHash("sha256").update(JSON.stringify(request)).digest("hex");
  const receipt = await send({ key, request }, async () => {
    const response = await gateway.request(origin + "/reporting/reports", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (!id(response.reportId)) return fail();
    return {
      externalId: response.reportId,
      kind: "report",
      parentId: publication.campaignId,
    };
  });
  if (
    !id(receipt.externalId) ||
    receipt.kind !== "report" ||
    receipt.parentId !== publication.campaignId
  )
    return fail();
  return receipt;
}
export async function collectAmazonReport(
  gateway: ProviderGateway,
  origin: string,
  headers: Record<string, string>,
  draft: NativeDraft,
  publication: NativePublication,
  ticket: NativeReceipt,
  from: string,
  to: string,
  account: NativeAccount
): Promise<NativeReportResult> {
  const expected = specification(from, to);
  if (
    account.id !== draft.accountId ||
    account.currency !== draft.currency ||
    !account.timeZone
  )
    return fail();
  try {
    new Intl.DateTimeFormat("en", { timeZone: account.timeZone }).format();
  } catch {
    return fail();
  }
  if (
    !id(ticket.externalId) ||
    ticket.kind !== "report" ||
    ticket.parentId !== publication.campaignId
  )
    return fail();
  const response = await gateway.request(
    origin + "/reporting/reports/" + encodeURIComponent(ticket.externalId),
    { method: "GET", headers }
  );
  const configuration = object(response.configuration);
  if (
    response.reportId !== ticket.externalId ||
    response.startDate !== from ||
    response.endDate !== to ||
    configuration.adProduct !== expected.configuration.adProduct ||
    configuration.reportTypeId !== "spCampaigns" ||
    configuration.timeUnit !== "DAILY" ||
    configuration.format !== "GZIP_JSON" ||
    JSON.stringify(configuration.groupBy) !==
      JSON.stringify(expected.configuration.groupBy) ||
    JSON.stringify(configuration.columns) !== JSON.stringify(columns) ||
    (configuration.filters !== null && configuration.filters !== undefined)
  )
    return fail();
  if (["PENDING", "PROCESSING"].includes(String(response.status)))
    return { state: "pending" };
  if (
    response.status !== "COMPLETED" ||
    response.failureReason !== null ||
    typeof response.url !== "string" ||
    !response.url ||
    typeof response.urlExpiresAt !== "string" ||
    !Number.isFinite(Date.parse(response.urlExpiresAt)) ||
    Date.parse(response.urlExpiresAt) <= Date.now() ||
    !Number.isSafeInteger(response.fileSize) ||
    Number(response.fileSize) < 1
  )
    return fail();
  const zipped = await gateway.reportFile(response.url);
  if (zipped.length !== response.fileSize) return fail();
  let rows: unknown;
  try {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(
      gunzipSync(zipped, { maxOutputLength: REPORT_EXPANDED_LIMIT })
    );
    rows = JSON.parse(
      source,
      (_key: string, value: unknown, context?: { source?: string }) =>
        typeof value === "number" ? (context?.source ?? fail()) : value
    );
  } catch {
    return fail();
  }
  if (!Array.isArray(rows) || rows.length > 100000) return fail();
  let impressions = 0n,
    clicks = 0n,
    costMicros = 0n;
  const seen = new Set<string>();
  for (const value of rows) {
    const row = object(value);
    if (
      typeof row.campaignId !== "string" ||
      !/^\d{1,30}$/.test(row.campaignId) ||
      row.campaignBudgetCurrencyCode !== draft.currency ||
      typeof row.cost !== "string" ||
      typeof row.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
      row.date < from ||
      row.date > to ||
      !Number.isFinite(Date.parse(row.date + "T00:00:00Z")) ||
      new Date(row.date + "T00:00:00Z").toISOString().slice(0, 10) !== row.date
    )
      return fail();
    const key = JSON.stringify([row.campaignId, row.date]);
    if (seen.has(key)) return fail();
    seen.add(key);
    if (typeof row.impressions !== "string" || typeof row.clicks !== "string")
      return fail();
    const i = reportInteger(row.impressions),
      c = reportInteger(row.clicks);
    if (row.campaignId === publication.campaignId) {
      impressions += i;
      clicks += c;
      costMicros += reportMicros(row.cost as string);
    }
  }
  // Reporting v3 defines cost as Decimal click cost, with campaign currency
  // returned explicitly. Preserve the selected regional profile's timezone.
  // Completion of generation does not establish final billing/attribution.
  return {
    state: "complete",
    metrics: {
      impressions: String(impressions),
      clicks: String(clicks),
      costMicros: String(costMicros),
      currency: draft.currency,
      timeZone: account.timeZone,
      complete: false,
    },
  };
}
