import { randomUUID } from "node:crypto";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
import { Execution, type ExecutionPayload, type JobRow } from "./execution.js";
import { Decisions } from "./decisions.js";
import { dayInZone } from "./domain.js";
/** Explicit owner policy is the durable grant. No ambient session, credential or AI text grants execution. */
export class AutomaticCampaigns {
  constructor(
    private readonly execution: Execution,
    private readonly decisions: Decisions
  ) {}
  async enqueue(t: Tenant, id: string, payload: ExecutionPayload) {
    if (!(await this.execution.auth.actorActive(t.actor, false)))
      throw new ApplicationError("UNAUTHENTICATED");
    // Do not mutate the caller's payload or implicitly authorize an action.
    payload = { ...payload, automatic: true };
    await this.execution.check(t, id, payload);
    if (
      (
        await t.client.query(
          "SELECT 1 FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND plan_id=$2 AND state IN ('queued','running','uncertain')",
          [t.workspaceId, id]
        )
      ).rowCount
    )
      throw new ApplicationError("CONFLICT");
    // Use the same workspace queue limit as the manual approval path.
    const count = (
      await t.client.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND state IN ('queued','running')",
        [t.workspaceId]
      )
    ).rows[0]!.n;
    if (count >= 50) throw new ApplicationError("QUEUE_FULL");
    const jobId = randomUUID();
    await t.client.query(
      "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,session_id,operation,payload) VALUES($1,$2,$3,$4,NULL,$5,$6)",
      [t.workspaceId, jobId, id, t.actor.userId, payload.action, payload]
    );
    await this.execution.plans.workspaces.audit.append(
      t,
      "automation.enqueued",
      id,
      {
        jobId,
        operation: payload.action,
        decisionId: payload.decisionId ?? null,
        policyVersion: payload.policyVersion,
      }
    );
    return jobId;
  }
  async schedule() {
    const next = (
      await this.execution.authPool.query<{
        workspace_id: string;
        plan_id: string;
        owner_id: string;
        integration_id: string;
      }>("SELECT * FROM gaia_business.claim_automation()")
    ).rows[0];
    if (!next) return;
    await this.execution.store.run(
      { userId: next.owner_id, sessionId: null },
      next.workspace_id,
      "owner",
      async t => {
        const policy = await this.execution.policies.get(t),
          plan = await this.execution.plans.row(t, next.plan_id);
        if (
          !(policy.metricsSyncEnabled || policy.autonomy === "L2") ||
          (policy.autonomy === "L2" &&
            policy.automaticAiIntegrationId !== next.integration_id)
        )
          throw new ApplicationError("CONFLICT");
        const to = dayInZone(policy.timeZone),
          from = new Date(Date.parse(to) - 6 * 86400000)
            .toISOString()
            .slice(0, 10);
        const payload = await this.execution.actionPayload(t, plan.id, {
          action: "sync_metrics",
          version: plan.version,
          dailyBudgetMinor: null,
          from,
          to,
        });
        await this.enqueue(t, plan.id, payload);
      }
    );
  }
  async completed(job: JobRow) {
    if (job.operation !== "sync_metrics" || !job.payload.automatic) return;
    const actor = { userId: job.actor_id, sessionId: null };
    // An owner disabled after metrics synchronization must not trigger a
    // new AI request or automatic decision.
    if (!(await this.execution.auth.actorActive(actor, false)))
      throw new ApplicationError("UNAUTHENTICATED");
    const input = await this.execution.store.run(
      actor,
      job.workspace_id,
      "owner",
      async t => {
        const p = await this.execution.policies.get(t);
        if (
          p.autonomy !== "L2" ||
          p.killSwitch ||
          p.globalKillSwitch ||
          !p.automaticAiIntegrationId
        )
          throw new ApplicationError("POLICY_BLOCKED");
        return {
          integrationId: p.automaticAiIntegrationId,
          version: (await this.execution.plans.row(t, job.plan_id)).version,
        };
      }
    );
    const decision = await this.decisions.propose(
      actor,
      job.workspace_id,
      job.plan_id,
      input,
      randomUUID()
    );
    if (decision.state !== "proposed" || decision.action === "no_action")
      return;
    await this.execution.store.run(
      actor,
      job.workspace_id,
      "owner",
      async t => {
        const row = (
          await t.client.query<{
            snapshot: { planVersion: number; policyVersion: number };
            state: string;
            expires_at: Date;
          }>(
            "SELECT snapshot,state,expires_at FROM gaia_business.decisions WHERE workspace_id=$1 AND id=$2 FOR UPDATE",
            [job.workspace_id, decision.id]
          )
        ).rows[0];
        if (
          !row ||
          row.state !== "proposed" ||
          row.expires_at.getTime() <= Date.now()
        )
          throw new ApplicationError("APPROVAL_EXPIRED");
        const payload = await this.execution.actionPayload(t, job.plan_id, {
          action: decision.action as "pause" | "resume" | "change_budget",
          dailyBudgetMinor: decision.dailyBudgetMinor,
          version: row.snapshot.planVersion,
          from: null,
          to: null,
        });
        if (payload.policyVersion !== row.snapshot.policyVersion)
          throw new ApplicationError("CONFLICT");
        payload.decisionId = decision.id;
        const id = await this.enqueue(t, job.plan_id, payload);
        await t.client.query(
          "UPDATE gaia_business.decisions SET state='approved',version=version+1,job_id=$1 WHERE workspace_id=$2 AND id=$3",
          [id, job.workspace_id, decision.id]
        );
      }
    );
  }
}
