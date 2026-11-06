import type { Tenant } from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
export async function enforceAiQuota(t: Tenant, personalLimit: number) {
  const p = (
    await t.client.query<{ ai_daily_limit: number; time_zone: string }>(
      "SELECT ai_daily_limit,time_zone FROM gaia_business.policies WHERE workspace_id=$1",
      [t.workspaceId]
    )
  ).rows[0];
  const limit = p?.ai_daily_limit ?? 20,
    zone = p?.time_zone ?? "America/Sao_Paulo";
  const row = (
    await t.client.query<{
      total: number;
      personal: number;
      retry_after: number;
    }>(
      "SELECT count(*)::int AS total,count(*) FILTER(WHERE actor_id=$2)::int AS personal,GREATEST(1,ceil(extract(epoch FROM (((date_trunc('day',now() AT TIME ZONE $3)+interval '1 day') AT TIME ZONE $3)-now()))))::int AS retry_after FROM gaia_business.ai_calls WHERE workspace_id=$1 AND created_at>=(date_trunc('day',now() AT TIME ZONE $3) AT TIME ZONE $3)",
      [t.workspaceId, t.actor.userId, zone]
    )
  ).rows[0]!;
  if (row.total >= limit)
    throw new ApplicationError(
      "AI_WORKSPACE_DAILY_LIMIT",
      undefined,
      row.retry_after
    );
  if (row.personal >= Math.min(personalLimit, limit))
    throw new ApplicationError(
      "AI_USER_DAILY_LIMIT",
      undefined,
      row.retry_after
    );
}
