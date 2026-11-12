import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import { Plans } from "./plans.js";
type S = components["schemas"];
export class Destinations {
  constructor(private readonly plans: Plans) {}
  async list(t: Tenant, planId: string): Promise<S["CampaignDestinationList"]> {
    const plan = await this.plans.row(t, planId);
    return (
      await this.forPlans(t, [{ id: planId, version: plan.version }])
    )[0]!;
  }
  async forPlans(
    t: Tenant,
    plans: { id: string; version: number }[]
  ): Promise<S["CampaignDestinationList"][]> {
    if (!plans.length) return [];
    const rows = (
      await t.client.query<{
        plan_id: string;
        id: string;
        provider: "meta" | "google_ads";
        created_at: Date;
        external_id: string | null;
        state: "paused" | "active" | "completed" | "unknown" | null;
        last_checked_at: Date | null;
        resource_count: number;
        ambiguous_write: boolean;
        integration_id: string | null;
        account_id: string | null;
        connection_status: string | null;
        configured: boolean | null;
        account_listed: boolean | null;
        job_id: string | null;
        operation: S["MarketingJob"]["operation"] | null;
        job_state: S["MarketingJob"]["state"] | null;
        job_code: string | null;
        job_updated_at: Date | null;
      }>(
        `SELECT d.plan_id,d.id,d.provider,d.created_at,r.external_id,r.state,r.last_checked_at,
      e.resource_count,coalesce(w.ambiguous_write,false) AS ambiguous_write,
      coalesce(r.integration_id,CASE WHEN e.bindings=1 THEN e.integration_id::uuid END) AS integration_id,
      coalesce(r.account_id,CASE WHEN e.bindings=1 THEN e.account_id END) AS account_id,
      i.status AS connection_status,i.credential_id IS NOT NULL AS configured,
      i.accounts @> jsonb_build_array(jsonb_build_object('id',coalesce(r.account_id,CASE WHEN e.bindings=1 THEN e.account_id END))) AS account_listed,
      j.id AS job_id,j.operation,j.state AS job_state,j.code AS job_code,j.updated_at AS job_updated_at
      FROM gaia_business.campaign_destinations d
      LEFT JOIN gaia_business.remote_campaigns r ON r.workspace_id=d.workspace_id AND r.plan_id=d.plan_id AND r.provider=d.provider
      LEFT JOIN LATERAL (SELECT count(*)::int AS resource_count,count(DISTINCT (integration_id,account_id))::int AS bindings,
        min(integration_id::text) AS integration_id,min(account_id) AS account_id
        FROM gaia_business.remote_entities WHERE workspace_id=d.workspace_id AND plan_id=d.plan_id AND provider=d.provider) e ON true
      LEFT JOIN gaia_business.integrations i ON i.workspace_id=d.workspace_id AND i.id=coalesce(r.integration_id,CASE WHEN e.bindings=1 THEN e.integration_id::uuid END)
      LEFT JOIN LATERAL (SELECT bool_or(s.state IN ('sending','uncertain')) AS ambiguous_write FROM gaia_business.marketing_steps s
        JOIN gaia_business.marketing_jobs m ON m.workspace_id=s.workspace_id AND m.id=s.job_id
        WHERE m.workspace_id=d.workspace_id AND m.plan_id=d.plan_id AND m.operation='publish' AND split_part(s.key,':',1)=d.provider) w ON true
      LEFT JOIN LATERAL (SELECT m.id,m.operation,m.state,m.code,m.updated_at FROM gaia_business.marketing_jobs m
        WHERE m.workspace_id=d.workspace_id AND m.plan_id=d.plan_id
        AND EXISTS(SELECT 1 FROM jsonb_array_elements(m.payload->'targets') x WHERE x->>'provider'=d.provider)
        ORDER BY m.updated_at DESC,m.id DESC LIMIT 1) j ON true
      WHERE d.workspace_id=$1 AND d.plan_id=ANY($2::uuid[]) AND d.selected ORDER BY d.plan_id,d.provider`,
        [t.workspaceId, plans.map(p => p.id)]
      )
    ).rows;
    return plans.map(plan => ({
      planId: plan.id,
      planVersion: plan.version,
      items: rows
        .filter(r => r.plan_id === plan.id)
        .map(r => ({
          id: r.id,
          provider: r.provider,
          createdAt: r.created_at.toISOString(),
          publication: r.external_id
            ? "confirmed"
            : r.ambiguous_write
              ? "unconfirmed"
              : r.resource_count
                ? "partial_resources"
                : "not_confirmed",
          configuration: r.state ?? "not_observed",
          moderation: "not_reported",
          delivery: "not_reported",
          externalCampaignId: r.external_id,
          confirmedResourceCount: r.resource_count,
          integrationId: r.integration_id,
          accountId: r.account_id,
          access: !r.account_id
            ? "not_bound"
            : r.connection_status === "disconnected" || !r.configured
              ? "disconnected"
              : r.connection_status === "connected" && r.account_listed
                ? "verification_snapshot"
                : "needs_verification",
          lastCheckedAt: r.last_checked_at?.toISOString() ?? null,
          latestOperation: r.job_id
            ? {
                id: r.job_id,
                operation: r.operation!,
                state: r.job_state!,
                code: r.job_code,
                updatedAt: r.job_updated_at!.toISOString(),
                scope: "legacy_shared",
              }
            : null,
        })),
    }));
  }
}
