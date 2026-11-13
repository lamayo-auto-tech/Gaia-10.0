import { accountExposure } from "../marketing/account-limits.js";
import { accountId } from "../../adapters/providers/resources.js";
import { financialExposure } from "../marketing/exposure.js";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import { ApplicationError } from "../../domain/errors.js";
import { Workspaces } from "../workspaces/application.js";
import { dayInZone, integerMoney, type Policy } from "../marketing/domain.js";
import { requireOwner } from "../workspaces/domain.js";
export class Policies {
  constructor(private readonly workspaces: Workspaces) {}
  async get(t: Tenant): Promise<Policy> {
    await t.client.query("SELECT gaia_business.ensure_policy($1)", [
      t.workspaceId,
    ]);
    const r = (
      await t.client.query(
        "SELECT p.*,s.global_kill_switch,gaia_business.can_manage_global() AS can_manage_global FROM gaia_business.policies p CROSS JOIN gaia_m0.installation_settings s WHERE p.workspace_id=$1 AND s.id=1",
        [t.workspaceId]
      )
    ).rows[0];
    return {
      accountDailyCaps: r.account_daily_caps,
      version: r.version,
      killSwitch: r.kill_switch,
      globalKillSwitch: r.global_kill_switch,
      canManageGlobal: r.can_manage_global,
      autonomy: r.autonomy,
      workspaceDailyCapMinor: r.workspace_daily_cap_minor,
      campaignDailyCapMinor: r.campaign_daily_cap_minor,
      currency: r.currency,
      timeZone: r.time_zone,
      maxBudgetChangePercent: r.max_budget_change_percent,
      cooldownHours: r.cooldown_hours,
      minimumImpressions: r.minimum_impressions,
      minimumClicks: r.minimum_clicks,
      aiDailyLimit: r.ai_daily_limit,
      automaticActions: r.automatic_actions,
      automaticAiIntegrationId: r.automatic_ai_integration_id,
      metricsSyncEnabled: r.metrics_sync_enabled,
      syncIntervalMinutes: r.sync_interval_minutes,
    };
  }
  async update(
    t: Tenant,
    body: components["schemas"]["PolicyUpdate"],
    key: string
  ) {
    requireOwner(t.role);
    dayInZone(body.timeZone);
    if (
      integerMoney(body.campaignDailyCapMinor) >
        integerMoney(body.workspaceDailyCapMinor) ||
      new Set(body.automaticActions).size !== body.automaticActions.length
    )
      throw new ApplicationError("INVALID_INPUT");
    return this.workspaces.mutation(t, "policy.update", key, body, async () => {
      if (body.automaticAiIntegrationId) {
        const connection = (
          await t.client.query(
            "SELECT 1 FROM gaia_business.integrations WHERE workspace_id=$1 AND id=$2 AND provider IN ('gemini','openai','anthropic') AND status='connected' AND settings ? 'model'",
            [t.workspaceId, body.automaticAiIntegrationId]
          )
        ).rowCount;
        if (!connection)
          throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
      }
      if (body.autonomy === "L2" && !body.automaticAiIntegrationId)
        throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
      const existing = await this.get(t);
      if (existing.version !== body.version)
        throw new ApplicationError("CONFLICT");
      const caps = body.accountDailyCaps ?? existing.accountDailyCaps ?? [];
      const seen = new Set<string>();
      for (const cap of caps) {
        if (
          ["meta", "google_ads"].includes(cap.provider)
            ? accountId(cap.provider, cap.accountId) !== cap.accountId
            : !/^[A-Za-z0-9:_-]{1,200}$/.test(cap.accountId)
        )
          throw new ApplicationError("INVALID_INPUT");
        integerMoney(cap.dailyCapMinor);
        const key = JSON.stringify([cap.provider, cap.accountId, cap.currency]);
        if (seen.has(key)) throw new ApplicationError("INVALID_INPUT");
        seen.add(key);
      }
      const safetyStopOnly =
        body.killSwitch &&
        body.currency === existing.currency &&
        body.workspaceDailyCapMinor === existing.workspaceDailyCapMinor &&
        body.campaignDailyCapMinor === existing.campaignDailyCapMinor &&
        JSON.stringify(caps) ===
          JSON.stringify(existing.accountDailyCaps ?? []);
      const exposure = await accountExposure(t);
      for (const row of exposure) {
        const cap = caps.find(
          c =>
            c.provider === row.provider &&
            c.accountId === row.account_id &&
            c.currency === row.currency
        );
        if (
          !safetyStopOnly &&
          (!cap || BigInt(row.amount) > integerMoney(cap.dailyCapMinor))
        )
          throw new ApplicationError("POLICY_BLOCKED");
      }
      const active = await financialExposure(t);
      if (
        !safetyStopOnly &&
        (active.some(
          row =>
            row.currency !== body.currency ||
            BigInt(row.amount) > integerMoney(body.campaignDailyCapMinor)
        ) ||
          active.reduce((sum, row) => sum + BigInt(row.amount), 0n) >
            integerMoney(body.workspaceDailyCapMinor))
      )
        throw new ApplicationError("POLICY_BLOCKED");
      await t.client.query(
        "UPDATE gaia_business.policies SET version=version+1,kill_switch=$1,autonomy=$2,workspace_daily_cap_minor=$3,campaign_daily_cap_minor=$4,currency=$5,max_budget_change_percent=$6,cooldown_hours=$7,minimum_impressions=$8,minimum_clicks=$9,ai_daily_limit=$10,automatic_actions=$11,sync_interval_minutes=$12,time_zone=$13,metrics_sync_enabled=$17,automatic_ai_integration_id=$16,configured_by=$14,updated_at=now() WHERE workspace_id=$15",
        [
          body.killSwitch,
          body.autonomy,
          body.workspaceDailyCapMinor,
          body.campaignDailyCapMinor,
          body.currency,
          body.maxBudgetChangePercent,
          body.cooldownHours,
          body.minimumImpressions,
          body.minimumClicks,
          body.aiDailyLimit,
          JSON.stringify(body.automaticActions),
          body.syncIntervalMinutes,
          body.timeZone,
          t.actor.userId,
          t.workspaceId,
          body.automaticAiIntegrationId,
          body.metricsSyncEnabled,
        ]
      );
      await t.client.query(
        "UPDATE gaia_business.policies SET account_daily_caps=$2 WHERE workspace_id=$1",
        [t.workspaceId, JSON.stringify(caps)]
      );
      await this.workspaces.audit.append(t, "policy.updated", null, {
        autonomy: body.autonomy,
        killSwitch: body.killSwitch,
        currency: body.currency,
      });
      return this.get(t);
    });
  }
  async globalSwitch(t: Tenant, enabled: boolean, key: string) {
    requireOwner(t.role);
    const current = await this.get(t);
    if (!current.canManageGlobal)
      throw new ApplicationError("PERMISSION_MISSING");
    return this.workspaces.mutation(
      t,
      "policy.global-switch",
      key,
      { enabled },
      async () => {
        await t.client.query("SELECT gaia_business.set_global_switch($1)", [
          enabled,
        ]);
        await this.workspaces.audit.append(t, "policy.global_switch", null, {
          enabled,
        });
        return this.get(t);
      }
    );
  }
}
