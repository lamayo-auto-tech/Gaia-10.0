import { randomUUID } from "node:crypto";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
import { Workspaces } from "../workspaces/application.js";
import { requireBillingAccess } from "../billing/guard.js";
import {
  validateBlueprint,
  budgetOf,
  type Blueprint,
  type PlanState,
} from "./domain.js";
export interface PlanRow {
  id: string;
  campaign_id: string;
  blueprint: Blueprint;
  version: number;
  state: PlanState;
  origin: "manual" | "gemini" | "openai" | "anthropic";
  created_at: Date;
  updated_at: Date;
}
export const planDto = (r: PlanRow) => ({
  id: r.id,
  campaignId: r.campaign_id,
  blueprint: r.blueprint,
  version: r.version,
  state: r.state,
  origin: r.origin,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});
export class Plans {
  constructor(readonly workspaces: Workspaces) {}
  async row(t: Tenant, id: string) {
    const row = (
      await t.client.query<PlanRow>(
        "SELECT * FROM gaia_business.campaign_plans WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!row) throw new ApplicationError("NOT_FOUND");
    return row;
  }
  async list(t: Tenant) {
    return {
      items: (
        await t.client.query<PlanRow>(
          "SELECT * FROM gaia_business.campaign_plans WHERE workspace_id=$1 ORDER BY (state='archived'),created_at DESC,id LIMIT 100",
          [t.workspaceId]
        )
      ).rows.map(planDto),
    };
  }
  async create(
    t: Tenant,
    blueprint: Blueprint,
    key: string,
    origin: "manual" | "gemini" | "openai" | "anthropic" = "manual"
  ) {
    validateBlueprint(blueprint);
    await requireBillingAccess(t);
    return this.workspaces.mutation(
      t,
      "plan.create",
      key,
      { blueprint, origin },
      async () => {
        const count = (
          await t.client.query<{ n: number }>(
            "SELECT count(*)::int AS n FROM gaia_business.campaign_plans WHERE workspace_id=$1 AND state<>'archived'",
            [t.workspaceId]
          )
        ).rows[0]!.n;
        if (count >= 100) throw new ApplicationError("POLICY_BLOCKED");
        const id = randomUUID(),
          campaignId = randomUUID();
        await t.client.query(
          "INSERT INTO gaia_business.campaigns(workspace_id,id,name,objective,channel,budget_minor,currency,audience,notes,starts_on,ends_on,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
          [
            t.workspaceId,
            campaignId,
            blueprint.name,
            blueprint.goal,
            blueprint.platforms.length === 1
              ? blueprint.platforms[0]!.provider
              : "undecided",
            (
              budgetOf(blueprint) *
              BigInt(
                (Date.parse(blueprint.endsOn) -
                  Date.parse(blueprint.startsOn)) /
                  86400000 +
                  1
              )
            ).toString(),
            blueprint.currency,
            blueprint.platforms
              .map(p => p.groups.map(g => g.audience).join("; "))
              .join("; ")
              .slice(0, 4000),
            blueprint.summary,
            blueprint.startsOn,
            blueprint.endsOn,
            t.actor.userId,
          ]
        );
        const row = (
          await t.client.query<PlanRow>(
            "INSERT INTO gaia_business.campaign_plans(workspace_id,id,campaign_id,blueprint,origin,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
            [t.workspaceId, id, campaignId, blueprint, origin, t.actor.userId]
          )
        ).rows[0]!;
        await this.workspaces.audit.append(t, "plan.created", id, {
          origin,
          platforms: blueprint.platforms.map(p => p.provider).join(","),
        });
        return planDto(row);
      }
    );
  }
  async save(
    t: Tenant,
    id: string,
    blueprint: Blueprint,
    version: number,
    key: string
  ) {
    validateBlueprint(blueprint);
    return this.workspaces.mutation(
      t,
      "plan.save:" + id,
      key,
      { blueprint, version },
      async () => {
        const previous = await this.row(t, id);
        if (
          previous.version !== version ||
          !["draft", "review", "failed"].includes(previous.state)
        )
          throw new ApplicationError("CONFLICT");
        const remote = await t.client.query(
          "SELECT 1 FROM gaia_business.remote_entities WHERE workspace_id=$1 AND plan_id=$2 LIMIT 1",
          [t.workspaceId, id]
        );
        if (remote.rowCount) throw new ApplicationError("ACTION_NOT_ALLOWED");
        await t.client.query(
          "UPDATE gaia_business.campaigns SET name=$1,objective=$2,channel=$3,budget_minor=$4,currency=$5,audience=$6,notes=$7,starts_on=$8,ends_on=$9,version=version+1,updated_at=now() WHERE workspace_id=$10 AND id=$11",
          [
            blueprint.name,
            blueprint.goal,
            blueprint.platforms.length === 1
              ? blueprint.platforms[0]!.provider
              : "undecided",
            (
              budgetOf(blueprint) *
              BigInt(
                (Date.parse(blueprint.endsOn) -
                  Date.parse(blueprint.startsOn)) /
                  86400000 +
                  1
              )
            ).toString(),
            blueprint.currency,
            blueprint.platforms
              .map(p => p.groups.map(g => g.audience).join("; "))
              .join("; ")
              .slice(0, 4000),
            blueprint.summary,
            blueprint.startsOn,
            blueprint.endsOn,
            t.workspaceId,
            previous.campaign_id,
          ]
        );
        const row = (
          await t.client.query<PlanRow>(
            "UPDATE gaia_business.campaign_plans SET blueprint=$1,version=version+1,state='draft',updated_at=now() WHERE workspace_id=$2 AND id=$3 RETURNING *",
            [blueprint, t.workspaceId, id]
          )
        ).rows[0]!;
        await this.workspaces.audit.append(t, "plan.updated", id, {
          version: row.version,
        });
        return planDto(row);
      }
    );
  }
  async duplicate(t: Tenant, id: string, name: string, key: string) {
    return this.workspaces.mutation(
      t,
      "plan.duplicate:" + id,
      key,
      { name },
      async () => {
        const source = await this.row(t, id),
          blueprint = structuredClone(source.blueprint);
        blueprint.name = name;
        return this.create(t, blueprint, randomUUID());
      }
    );
  }
  async archive(t: Tenant, id: string, version: number, key: string) {
    return this.workspaces.mutation(
      t,
      "plan.archive:" + id,
      key,
      { version },
      async () => {
        const plan = await this.row(t, id);
        if (
          plan.version !== version ||
          ["active", "publishing", "attention"].includes(plan.state)
        )
          throw new ApplicationError("CONFLICT");
        if (
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND plan_id=$2 AND state IN ('queued','running','uncertain') LIMIT 1",
              [t.workspaceId, id]
            )
          ).rowCount
        )
          throw new ApplicationError("ACTION_NOT_ALLOWED");
        if (
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.remote_campaigns WHERE workspace_id=$1 AND plan_id=$2 AND (state NOT IN ('paused','completed') OR last_checked_at IS NULL OR last_checked_at<now()-interval '1 minute') LIMIT 1",
              [t.workspaceId, id]
            )
          ).rowCount
        )
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        await t.client.query(
          "UPDATE gaia_business.campaigns SET status='archived',version=version+1,updated_at=now() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, plan.campaign_id]
        );
        const row = (
          await t.client.query<PlanRow>(
            "UPDATE gaia_business.campaign_plans SET state='archived',version=version+1,updated_at=now() WHERE workspace_id=$1 AND id=$2 RETURNING *",
            [t.workspaceId, id]
          )
        ).rows[0]!;
        await this.workspaces.audit.append(t, "plan.archived", id, {});
        return planDto(row);
      }
    );
  }
}
