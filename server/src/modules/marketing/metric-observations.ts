import { randomUUID } from "node:crypto";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { InsightRow } from "../../adapters/providers/advertising.js";
import { ApplicationError } from "../../domain/errors.js";
import { dateRange } from "./domain.js";
export interface MetricObservationRow {
  workspace_id: string;
  id: string;
  plan_id: string;
  provider: "meta" | "google_ads";
  account_id: string;
  external_campaign_id: string;
  integration_id: string;
  credential_version: number;
  currency: string;
  time_zone: string;
  from_day: Date;
  to_day: Date;
  collection_started_at: Date;
  collected_at: Date;
  collection_sequence: string;
  source_data_as_of: Date | null;
  complete: true;
  rows: InsightRow[];
}
export interface MetricCollectionStart {
  startedAt: string;
  sequence: string;
}
export interface MetricObservationInput {
  planId: string;
  provider: "meta" | "google_ads";
  accountId: string;
  externalCampaignId: string;
  integrationId: string;
  credentialVersion: number;
  currency: string;
  timeZone: string;
  from: string;
  to: string;
  start: MetricCollectionStart;
  rows: InsightRow[];
}
export class MetricObservations {
  async begin(t: Tenant): Promise<MetricCollectionStart> {
    const row = (
      await t.client.query<{ started_at: string; sequence: string }>(
        "SELECT clock_timestamp()::text AS started_at,nextval('gaia_business.metric_collection_sequence')::text AS sequence"
      )
    ).rows[0]!;
    return { startedAt: row.started_at, sequence: row.sequence };
  }
  async record(
    t: Tenant,
    input: MetricObservationInput
  ): Promise<{ id: string; latest: boolean }> {
    dateRange(input.from, input.to, 90);
    if (!/^[A-Z]{3}$/.test(input.currency))
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    try {
      new Intl.DateTimeFormat("en", { timeZone: input.timeZone }).format();
    } catch {
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    }
    const seen = new Set<string>();
    for (const row of input.rows) {
      dateRange(row.date, row.date, 1);
      if (
        row.date < input.from ||
        row.date > input.to ||
        seen.has(row.date) ||
        !/^\d{1,20}$/.test(row.impressions) ||
        !/^\d{1,20}$/.test(row.clicks) ||
        !/^\d{1,30}$/.test(row.costMicros) ||
        (row.conversions !== null &&
          !/^\d{1,24}(?:\.\d{1,6})?$/.test(row.conversions)) ||
        (row.revenueMicros !== null && !/^\d{1,30}$/.test(row.revenueMicros)) ||
        (row.reach !== null && !/^\d{1,30}$/.test(row.reach)) ||
        (row.frequency !== null &&
          !/^\d{1,24}(?:\.\d{1,6})?$/.test(row.frequency))
      )
        throw new ApplicationError("PROVIDER_UNAVAILABLE");
      seen.add(row.date);
    }
    // Keep journal selection and its dependent projection in one serialized identity transaction.
    // Normal callers also hold the workspace editor lock; this covers direct repository callers.
    await t.client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))",
      [
        t.workspaceId,
        [input.provider, input.accountId, input.externalCampaignId].join(
          "\u001f"
        ),
      ]
    );
    const id = randomUUID();
    await t.client.query(
      `INSERT INTO gaia_business.metric_observations
      (workspace_id,id,plan_id,provider,account_id,external_campaign_id,integration_id,credential_version,currency,time_zone,from_day,to_day,collection_started_at,collected_at,collection_sequence,source_data_as_of,complete,rows)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,clock_timestamp(),$14,NULL,true,$15)`,
      [
        t.workspaceId,
        id,
        input.planId,
        input.provider,
        input.accountId,
        input.externalCampaignId,
        input.integrationId,
        input.credentialVersion,
        input.currency,
        input.timeZone,
        input.from,
        input.to,
        input.start.startedAt,
        input.start.sequence,
        JSON.stringify(input.rows),
      ]
    );
    const latest =
      (
        await t.client.query<{ id: string }>(
          `SELECT id FROM gaia_business.metric_observations WHERE workspace_id=$1 AND provider=$2 AND account_id=$3 AND external_campaign_id=$4 AND from_day<=$5 AND to_day>=$6 ORDER BY collection_started_at DESC,collection_sequence DESC,id DESC LIMIT 1`,
          [
            t.workspaceId,
            input.provider,
            input.accountId,
            input.externalCampaignId,
            input.to,
            input.from,
          ]
        )
      ).rows[0]!.id === id;
    return { id, latest };
  }
}
