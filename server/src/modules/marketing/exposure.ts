import type { Tenant } from "../../adapters/postgres/transactions.js";

/** Conservative exposure, keyed by plan and currency to avoid double counting a
 * durable job and its observed remote resources. Unknown writes retain their
 * reservation. Call only while holding the workspace write lock. */
export async function financialExposure(t: Tenant) {
  const rows = (
    await t.client.query<{ plan_id: string; currency: string; amount: string }>(
      `
    WITH observed AS (
      SELECT plan_id,currency,sum(daily_budget_minor) AS amount
      FROM gaia_business.remote_campaigns
      WHERE workspace_id=$1 AND state IN ('active','unknown')
      GROUP BY plan_id,currency
    ), pending AS (
      SELECT plan_id,payload->'blueprint'->>'currency' AS currency,
        (SELECT sum((x->>'dailyBudgetMinor')::bigint)
          FROM jsonb_array_elements(payload->'blueprint'->'platforms') x) AS amount
      FROM gaia_business.marketing_jobs
      WHERE workspace_id=$1 AND state IN ('queued','running','uncertain')
        AND operation IN ('publish','resume','change_budget')
    )
    SELECT plan_id,currency,max(amount)::text AS amount
    FROM (SELECT * FROM observed UNION ALL SELECT * FROM pending UNION ALL SELECT plan_id,currency,amount FROM gaia_business.native_exposure WHERE workspace_id=$1 AND amount>0) exposure
    GROUP BY plan_id,currency`,
      [t.workspaceId]
    )
  ).rows;
  return rows;
}
