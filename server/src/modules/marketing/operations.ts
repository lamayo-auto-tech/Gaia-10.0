import { randomUUID, randomBytes } from "node:crypto";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import { databaseError } from "../../adapters/postgres/transactions.js";
import { Vault, type Envelope } from "../../adapters/security/vault.js";
import { ApplicationError } from "../../domain/errors.js";
import type { Authentication } from "../auth/application.js";
import type { Execution } from "./execution.js";
import type { Plans } from "./plans.js";
import type { Destinations } from "./destinations.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
type S = components["schemas"];
interface SealedReview {
  selection: S["OperationReviewRequest"];
  items: S["OperationReviewItem"][];
  approvals: Record<string, S["ApproveRequest"]>;
}
const failure = (error: unknown) => {
  const e = databaseError(error);
  return e instanceof ApplicationError ? e.code : "DEPENDENCY_UNAVAILABLE";
};
function state(items: S["OperationChild"][]): S["UnifiedOperation"]["state"] {
  if (!items.length) return "failed";
  if (items.some(c => c.state === "uncertain")) return "attention";
  if (items.some(c => c.state === "queued" || c.state === "running"))
    return "running";
  if (items.every(c => c.state === "complete")) return "complete";
  if (items.every(c => c.state === "cancelled")) return "cancelled";
  if (items.some(c => c.state === "complete" || c.state === "cancelled"))
    return "partial";
  return "failed";
}
export class Operations {
  constructor(
    private readonly plans: Plans,
    private readonly execution: Execution,
    private readonly vault: Vault,
    private readonly auth: Authentication,
    private readonly destinations: Destinations
  ) {}
  async candidates(t: Tenant): Promise<S["OperationPlanList"]> {
    const plans = await this.plans.list(t);
    const destinations = await this.destinations.forPlans(t, plans.items);
    return {
      items: plans.items.map((plan, index) => ({
        plan,
        destinations: destinations[index]!.items,
      })),
      possiblyTruncated: plans.items.length === 100,
    };
  }
  private context(t: Tenant, id: string) {
    return {
      workspaceId: t.workspaceId,
      reviewId: id,
      userId: t.actor.userId,
      sessionId: t.actor.sessionId,
    };
  }
  async review(
    t: Tenant,
    body: S["OperationReviewRequest"]
  ): Promise<S["OperationReview"]> {
    if (!(await this.auth.actorActive(t.actor, true)))
      throw new ApplicationError("SESSION_EXPIRED");
    if (new Set(body.items.map(i => i.planId)).size !== body.items.length)
      throw new ApplicationError("INVALID_INPUT");
    // Reject foreign IDs before generating any approval or reflecting local details.
    const plans = [];
    for (const item of body.items)
      plans.push(await this.plans.row(t, item.planId));
    const items: S["OperationReviewItem"][] = [],
      approvals: SealedReview["approvals"] = {};
    let expiresAt: string | null = null;
    for (const [index, selection] of body.items.entries()) {
      await t.client.query("SAVEPOINT operation_review_" + index);
      try {
        const r = await this.execution.actionReview(t, selection.planId, {
          action: body.action,
          version: selection.version,
          destinationIds: selection.destinationIds,
          dailyBudgetMinor: selection.dailyBudgetMinor,
          from: selection.from,
          to: selection.to,
        });
        approvals[selection.planId] = {
          approvalId: r.approvalId,
          confirmation: r.confirmation,
          version: selection.version,
        };
        items.push({
          planId: selection.planId,
          planName: plans[index]!.blueprint.name,
          destinationIds: selection.destinationIds,
          status: "ready",
          code: null,
          summary: r.summary,
        });
        if (expiresAt === null || r.expiresAt < expiresAt)
          expiresAt = r.expiresAt;
      } catch (error) {
        await t.client.query("ROLLBACK TO SAVEPOINT operation_review_" + index);
        const e = databaseError(error);
        items.push({
          planId: selection.planId,
          planName: plans[index]!.blueprint.name,
          destinationIds: selection.destinationIds,
          status: "blocked",
          code: failure(error),
          summary:
            e instanceof ApplicationError
              ? e.message
              : "Não foi possível revisar este plano.",
        });
      }
      await t.client.query("RELEASE SAVEPOINT operation_review_" + index);
    }
    if (!Object.keys(approvals).length)
      return {
        scope: "managed_plans_legacy_jobs",
        approvalId: null,
        confirmation: null,
        expiresAt: null,
        canApprove: false,
        action: body.action,
        items,
      };
    const id = randomUUID(),
      confirmation = "CONFIRMAR " + randomBytes(24).toString("base64url"),
      data: SealedReview = { selection: body, items, approvals };
    const envelope = this.vault.seal(
      "ad-operation-review",
      this.context(t, id),
      JSON.stringify(data)
    );
    await t.client.query(
      "INSERT INTO gaia_business.ad_operation_reviews(workspace_id,id,actor_id,session_id,action,selection_hash,confirmation_hash,envelope,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [
        t.workspaceId,
        id,
        t.actor.userId,
        t.actor.sessionId,
        body.action,
        this.vault.hash("ad-operation-selection", body),
        this.vault.hash("ad-operation-confirmation", confirmation),
        envelope,
        expiresAt,
      ]
    );
    await this.plans.workspaces.audit.append(t, "operation.reviewed", id, {
      action: body.action,
      selected: body.items.length,
      eligible: Object.keys(approvals).length,
    });
    return {
      scope: "managed_plans_legacy_jobs",
      approvalId: id,
      confirmation,
      expiresAt,
      canApprove: true,
      action: body.action,
      items,
    };
  }
  async approve(
    t: Tenant,
    body: S["OperationApproveRequest"],
    key: string
  ): Promise<S["UnifiedOperation"]> {
    if (!(await this.auth.actorActive(t.actor, true)))
      throw new ApplicationError("SESSION_EXPIRED");
    return this.plans.workspaces.mutation(
      t,
      "operation.approve",
      key,
      body,
      async () => {
        const review = (
          await t.client.query<{
            id: string;
            actor_id: string;
            session_id: string;
            action: S["OperationReviewRequest"]["action"];
            selection_hash: string;
            confirmation_hash: string;
            envelope: Envelope;
          }>(
            "SELECT * FROM gaia_business.ad_operation_reviews WHERE workspace_id=$1 AND id=$2 AND consumed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE",
            [t.workspaceId, body.approvalId]
          )
        ).rows[0];
        if (
          !review ||
          review.actor_id !== t.actor.userId ||
          review.session_id !== t.actor.sessionId ||
          review.confirmation_hash !==
            this.vault.hash("ad-operation-confirmation", body.confirmation)
        )
          throw new ApplicationError("APPROVAL_EXPIRED");
        const data = JSON.parse(
          this.vault.open(
            "ad-operation-review",
            this.context(t, review.id),
            review.envelope
          )
        ) as SealedReview;
        if (
          review.action !== data.selection.action ||
          review.selection_hash !==
            this.vault.hash("ad-operation-selection", data.selection)
        )
          throw new ApplicationError("APPROVAL_EXPIRED");
        const id = randomUUID();
        await t.client.query(
          "UPDATE gaia_business.ad_operation_reviews SET consumed_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, review.id]
        );
        await t.client.query(
          "INSERT INTO gaia_business.ad_operations(workspace_id,id,review_id,actor_id,action) VALUES($1,$2,$3,$4,$5)",
          [t.workspaceId, id, review.id, t.actor.userId, review.action]
        );
        for (const [index, item] of data.items.entries()) {
          let jobId: string | null = null,
            code: string | null = item.code;
          if (item.status === "ready") {
            await t.client.query("SAVEPOINT operation_enqueue_" + index);
            try {
              const job = await this.execution.enqueue(
                t,
                item.planId,
                data.approvals[item.planId]!,
                randomUUID(),
                "action"
              );
              jobId = job.id;
              code = null;
            } catch (error) {
              await t.client.query(
                "ROLLBACK TO SAVEPOINT operation_enqueue_" + index
              );
              code = failure(error);
            }
            await t.client.query(
              "RELEASE SAVEPOINT operation_enqueue_" + index
            );
          }
          await t.client.query(
            "INSERT INTO gaia_business.ad_operation_children(workspace_id,operation_id,position,plan_id,plan_name,destination_ids,job_id,code) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
            [
              t.workspaceId,
              id,
              index,
              item.planId,
              item.planName,
              item.destinationIds,
              jobId,
              jobId === null ? (code ?? "DEPENDENCY_UNAVAILABLE") : null,
            ]
          );
        }
        await this.plans.workspaces.audit.append(t, "operation.enqueued", id, {
          action: review.action,
          selected: data.items.length,
        });
        return this.get(t, id);
      }
    );
  }
  async get(t: Tenant, id: string): Promise<S["UnifiedOperation"]> {
    const parent = (
      await t.client.query<{
        id: string;
        action: S["UnifiedOperation"]["action"];
        created_at: Date;
      }>(
        "SELECT * FROM gaia_business.ad_operations WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!parent) throw new ApplicationError("NOT_FOUND");
    const rows = (
      await t.client.query<{
        plan_id: string;
        plan_name: string;
        destination_ids: string[];
        job_id: string | null;
        code: string | null;
        cancel_code: string | null;
        job_state: S["MarketingJob"]["state"] | null;
        job_code: string | null;
      }>(
        "SELECT c.*,j.state AS job_state,j.code AS job_code FROM gaia_business.ad_operation_children c LEFT JOIN gaia_business.marketing_jobs j ON j.workspace_id=c.workspace_id AND j.id=c.job_id WHERE c.workspace_id=$1 AND c.operation_id=$2 ORDER BY c.position",
        [t.workspaceId, id]
      )
    ).rows;
    const items: S["OperationChild"][] = rows.map(r => ({
      planId: r.plan_id,
      planName: r.plan_name,
      destinationIds: r.destination_ids,
      jobId: r.job_id,
      state: r.job_id ? (r.job_state ?? "uncertain") : "blocked",
      code: r.job_id
        ? (r.job_code ?? (r.job_state ? null : "DEPENDENCY_UNAVAILABLE"))
        : r.code,
      cancelCode: r.cancel_code,
    }));
    return {
      id: parent.id,
      scope: "managed_plans_legacy_jobs",
      action: parent.action,
      state: state(items),
      createdAt: parent.created_at.toISOString(),
      items,
    };
  }
  async list(t: Tenant): Promise<S["OperationList"]> {
    const rows = (
      await t.client.query<{ id: string }>(
        "SELECT id FROM gaia_business.ad_operations WHERE workspace_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100",
        [t.workspaceId]
      )
    ).rows;
    const items: S["UnifiedOperation"][] = [];
    for (const r of rows) items.push(await this.get(t, r.id));
    return { items };
  }
  async cancel(
    t: Tenant,
    id: string,
    key: string
  ): Promise<S["UnifiedOperation"]> {
    return this.plans.workspaces.mutation(
      t,
      "operation.cancel:" + id,
      key,
      { id },
      async () => {
        const current = await this.get(t, id);
        for (const [index, item] of current.items.entries()) {
          if (
            !item.jobId ||
            ["complete", "failed", "cancelled"].includes(item.state)
          )
            continue;
          await t.client.query("SAVEPOINT operation_cancel_" + index);
          let code: string | null = null;
          try {
            await this.execution.cancel(t, item.jobId, randomUUID());
          } catch (error) {
            await t.client.query(
              "ROLLBACK TO SAVEPOINT operation_cancel_" + index
            );
            code = failure(error);
          }
          await t.client.query("RELEASE SAVEPOINT operation_cancel_" + index);
          await t.client.query(
            "UPDATE gaia_business.ad_operation_children SET cancel_code=$4 WHERE workspace_id=$1 AND operation_id=$2 AND position=$3",
            [t.workspaceId, id, index, code]
          );
        }
        await this.plans.workspaces.audit.append(
          t,
          "operation.cancel_requested",
          id,
          { selected: current.items.length }
        );
        return this.get(t, id);
      }
    );
  }
}
