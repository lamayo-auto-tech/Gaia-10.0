import { createHash } from "node:crypto";
import type { ProviderGateway, ProviderSecret } from "./gateway.js";
import type {
  NativeDraft,
  NativePublication,
  NativeReceipt,
  NativeSend,
  NativeReportResult,
} from "./native-types.js";
import { ApplicationError } from "../../domain/errors.js";
import {
  reportWindow,
  reportCsv,
  reportZipCsv,
  reportInteger,
  reportMicros,
} from "./report-formats.js";
const origin =
  "https://reporting.api.bingads.microsoft.com/Reporting/v13/GenerateReport/";
const columns = [
  "AccountId",
  "CampaignId",
  "CurrencyCode",
  "Impressions",
  "Clicks",
  "Spend",
];
const fail = (): never => {
  throw new ApplicationError("PROVIDER_UNAVAILABLE");
};
const object = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : fail();
function request(
  draft: NativeDraft,
  publication: NativePublication,
  from: string,
  to: string
) {
  reportWindow(from, to);
  if (!/^[1-9]\d{0,18}$/.test(publication.campaignId))
    throw new ApplicationError("RESOURCE_NOT_VERIFIED");
  const date = (s: string) => {
    const [Year, Month, Day] = s.split("-").map(Number);
    return { Day, Month, Year };
  };
  return {
    ReportRequest: {
      Type: "CampaignPerformanceReportRequest",
      Aggregation: "Summary",
      Format: "Csv",
      FormatVersion: "2.0",
      ExcludeColumnHeaders: false,
      ExcludeReportHeader: true,
      ExcludeReportFooter: true,
      ReturnOnlyCompleteData: true,
      ReportName: "GAIA campaign report",
      Columns: columns,
      Scope: {
        Campaigns: [
          { AccountId: draft.accountId, CampaignId: publication.campaignId },
        ],
      },
      Time: {
        CustomDateRangeStart: date(from),
        CustomDateRangeEnd: date(to),
        ReportTimeZone: "GreenwichMeanTimeDublinEdinburghLisbonLondon",
      },
    },
  };
}
export async function requestMicrosoftReport(
  gateway: ProviderGateway,
  secret: ProviderSecret,
  draft: NativeDraft,
  publication: NativePublication,
  from: string,
  to: string,
  headers: Record<string, string>,
  send: NativeSend
): Promise<NativeReceipt> {
  void secret;
  const body = request(draft, publication, from, to),
    intent = {
      provider: "microsoft_ads",
      operation: "request_report",
      path: "/Reporting/v13/GenerateReport/Submit",
      method: "POST",
      accountId: draft.accountId,
      customerId: draft.configuration.customerId,
      body,
    };
  const key =
    "microsoft:report:" +
    createHash("sha256").update(JSON.stringify(intent)).digest("hex");
  const receipt = await send({ key, request: intent }, async () => {
    const r = await gateway.request(origin + "Submit", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (
      typeof r.ReportRequestId !== "string" ||
      r.ReportRequestId.length < 1 ||
      r.ReportRequestId.length > 40
    )
      return fail();
    return {
      externalId: r.ReportRequestId,
      kind: "report",
      parentId: publication.campaignId,
    };
  });
  if (
    receipt.kind !== "report" ||
    receipt.parentId !== publication.campaignId ||
    receipt.externalId.length > 40 ||
    !receipt.externalId
  )
    return fail();
  return receipt;
}
export async function collectMicrosoftReport(
  gateway: ProviderGateway,
  draft: NativeDraft,
  publication: NativePublication,
  ticket: NativeReceipt,
  from: string,
  to: string,
  headers: Record<string, string>
): Promise<NativeReportResult> {
  request(draft, publication, from, to);
  if (
    ticket.kind !== "report" ||
    ticket.parentId !== publication.campaignId ||
    !ticket.externalId ||
    ticket.externalId.length > 40
  )
    return fail();
  const r = await gateway.request(origin + "Poll", {
    method: "POST",
    headers,
    body: JSON.stringify({ ReportRequestId: ticket.externalId }),
  });
  const status = object(r.ReportRequestStatus);
  if (status.Status === "Pending") return { state: "pending" };
  if (status.Status === "Error")
    throw new ApplicationError("PROVIDER_REJECTED");
  if (status.Status !== "Success") return fail();
  let impressions = 0n,
    clicks = 0n,
    cost = 0n;
  if (status.ReportDownloadUrl !== null) {
    if (
      typeof status.ReportDownloadUrl !== "string" ||
      !status.ReportDownloadUrl
    )
      return fail();
    const rows = reportCsv(
        reportZipCsv(await gateway.reportFile(status.ReportDownloadUrl))
      ),
      header = rows.shift()!;
    if (JSON.stringify(header) !== JSON.stringify(columns) || rows.length > 1)
      return fail();
    for (const row of rows) {
      if (
        row.length !== columns.length ||
        row[0] !== draft.accountId ||
        row[1] !== publication.campaignId ||
        row[2] !== draft.currency
      )
        return fail();
      impressions += reportInteger(row[3]!);
      clicks += reportInteger(row[4]!);
      cost += reportMicros(row[5]!);
    }
  }
  return {
    state: "complete",
    metrics: {
      impressions: String(impressions),
      clicks: String(clicks),
      costMicros: String(cost),
      currency: draft.currency,
      timeZone: "UTC",
      complete: true,
    },
  };
}
