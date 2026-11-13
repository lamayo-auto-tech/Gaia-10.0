import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import { ApplicationError } from "../../domain/errors.js";
export async function accountExposure(t: Tenant, excludePlan?: string) {
  return (
    await t.client.query<{
      provider: string;
      account_id: string;
      currency: string;
      amount: string;
    }>(
      `
    WITH observations AS (
      SELECT plan_id,provider,account_id,currency,daily_budget_minor AS amount
      FROM gaia_business.remote_campaigns WHERE workspace_id=$1 AND ($2::uuid IS NULL OR plan_id<>$2) AND state IN ('active','unknown')
    ), reservations AS (
      SELECT j.plan_id,target->>'provider' AS provider,target->>'accountId' AS account_id,
        payload->'blueprint'->>'currency' AS currency,(platform->>'dailyBudgetMinor')::bigint AS amount
      FROM gaia_business.marketing_jobs j
      CROSS JOIN LATERAL jsonb_array_elements(payload->'targets') target
      CROSS JOIN LATERAL jsonb_array_elements(payload->'blueprint'->'platforms') platform
      WHERE workspace_id=$1 AND ($2::uuid IS NULL OR j.plan_id<>$2) AND state IN ('queued','running','uncertain')
        AND operation IN ('publish','resume','change_budget') AND platform->>'provider'=target->>'provider'
    ), per_plan AS (
      SELECT plan_id,provider,account_id,currency,max(amount) AS amount
      FROM (SELECT * FROM observations UNION ALL SELECT * FROM reservations UNION ALL SELECT plan_id,provider,account_id,currency,amount FROM gaia_business.native_exposure WHERE workspace_id=$1 AND ($2::uuid IS NULL OR plan_id<>$2) AND amount>0) x
      GROUP BY plan_id,provider,account_id,currency
    ) SELECT provider,account_id,currency,sum(amount)::text AS amount FROM per_plan
    GROUP BY provider,account_id,currency`,
      [t.workspaceId, excludePlan ?? null]
    )
  ).rows;
}
export async function enforceAccountLimits(
  t: Tenant,
  planId: string,
  blueprint: components["schemas"]["CampaignBlueprint"],
  targets: { provider: string; accountId: string }[],
  caps: components["schemas"]["AccountDailyCap"][]
) {
  // The workspace write lock serializes reservations, policy edits and enqueue.
  const all = await accountExposure(t, planId);
  for (const target of targets) {
    const platform = blueprint.platforms.find(
      p => p.provider === target.provider
    );
    if (!platform) throw new ApplicationError("INVALID_INPUT");
    const cap = caps.find(
      c =>
        c.provider === target.provider &&
        c.accountId === target.accountId &&
        c.currency === blueprint.currency
    );
    if (!cap) throw new ApplicationError("ACCOUNT_LIMIT_REQUIRED");
    const existing = (
      await t.client.query<{ amount: string }>(
        `
      SELECT coalesce(sum(daily_budget_minor),0)::text AS amount FROM gaia_business.remote_campaigns
      WHERE workspace_id=$1 AND plan_id=$2 AND provider=$3 AND account_id=$4 AND currency=$5 AND state IN ('active','unknown')`,
        [
          t.workspaceId,
          planId,
          target.provider,
          target.accountId,
          blueprint.currency,
        ]
      )
    ).rows[0]!;
    const total = all.find(
      r =>
        r.provider === target.provider &&
        r.account_id === target.accountId &&
        r.currency === blueprint.currency
    );
    // Include the desired budget once; observed own exposure remains a floor.
    const own = BigInt(existing.amount),
      desired = BigInt(platform.dailyBudgetMinor);
    if (
      BigInt(total?.amount ?? "0") + (desired > own ? desired : own) >
      BigInt(cap.dailyCapMinor)
    )
      throw new ApplicationError("POLICY_BLOCKED");
  }
}
