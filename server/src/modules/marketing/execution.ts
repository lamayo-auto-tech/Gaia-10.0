import { MetricObservations } from "./metric-observations.js";
import { enforceAccountLimits } from "./account-limits.js";
import { financialExposure } from "./exposure.js";
import { requireBillingAccess } from "../billing/guard.js";
import { randomBytes, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import type { Actor, Tenant } from "../../adapters/postgres/transactions.js";
import { Vault } from "../../adapters/security/vault.js";
import {
  Advertising,
  type AdvertisingContext,
  type Entity,
  type StepExecutor,
  type StepResult,
} from "../../adapters/providers/advertising.js";
import { ProviderFailure } from "../../adapters/providers/gateway.js";
import { accountId } from "../../adapters/providers/resources.js";
import { ApplicationError } from "../../domain/errors.js";
import { Authentication } from "../auth/application.js";
import { Integrations } from "../integrations/application.js";
import { Policies } from "../policies/application.js";
import { Plans } from "./plans.js";
import { Resources } from "./resources.js";
import { Media } from "./media.js";
import {
  budgetOf,
  integerMoney,
  validateBlueprint,
  policyReasons,
  requireState,
  dateRange,
  dayInZone,
  type Blueprint,
  type DeliveryTarget,
  type Resource,
  type MarketingOperation,
} from "./domain.js";
type Schema = components["schemas"];
export interface BoundTarget extends DeliveryTarget {
  credentialVersion: number;
  integrationVersion: number;
  account: Resource;
  locations: Record<number, Resource[]>;
}
export interface ExecutionPayload {
  blueprint: Blueprint;
  targets: BoundTarget[];
  destinationIds?: string[];
  planVersion: number;
  policyVersion: number;
  expiresAt: string;
  automatic?: boolean;
  decisionId?: string;
  channelApprovalId?: string;
  action: MarketingOperation;
  from: string | null;
  to: string | null;
}
export interface JobRow {
  workspace_id: string;
  id: string;
  plan_id: string;
  actor_id: string;
  session_id: string | null;
  operation: MarketingOperation;
  state: Schema["MarketingJob"]["state"];
  payload: ExecutionPayload;
  code: string | null;
  attempts: number;
  lease_token: string;
  created_at: Date;
  updated_at: Date;
}
interface RemoteRow {
  provider: "meta" | "google_ads";
  integration_id: string;
  account_id: string;
  external_id: string;
  state: Schema["RemoteCampaign"]["state"];
  daily_budget_minor: string;
  currency: Blueprint["currency"];
  targets: BoundTarget;
  credential_version: number;
  last_checked_at: Date | null;
  last_budget_changed_at: Date | null;
}
export class Execution {
  constructor(
    readonly plans: Plans,
    readonly policies: Policies,
    readonly connections: Integrations,
    readonly resources: Resources,
    readonly media: Media,
    readonly advertising: Advertising,
    readonly vault: Vault,
    readonly auth: Authentication,
    readonly authPool: Pool
  ) {}
  get store() {
    return this.plans.workspaces.store;
  }
  async remoteRows(t: Tenant, id: string) {
    return (
      await t.client.query<RemoteRow>(
        "SELECT * FROM gaia_business.remote_campaigns WHERE workspace_id=$1 AND plan_id=$2 ORDER BY provider",
        [t.workspaceId, id]
      )
    ).rows;
  }
  async remotes(t: Tenant, id: string) {
    await this.plans.row(t, id);
    return {
      items: (await this.remoteRows(t, id)).map(r => ({
        provider: r.provider,
        integrationId: r.integration_id,
        accountId: r.account_id,
        externalId: r.external_id,
        state: r.state,
        dailyBudgetMinor: r.daily_budget_minor,
        currency: r.currency,
        lastCheckedAt: r.last_checked_at?.toISOString() ?? null,
      })),
    };
  }
  async job(t: Tenant, id: string): Promise<Schema["MarketingJob"]> {
    const row = (
      await t.client.query<JobRow & { campaign_id: string }>(
        "SELECT j.*,p.campaign_id FROM gaia_business.marketing_jobs j JOIN gaia_business.campaign_plans p ON p.workspace_id=j.workspace_id AND p.id=j.plan_id WHERE j.workspace_id=$1 AND j.id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!row) throw new ApplicationError("NOT_FOUND");
    const steps = (
      await t.client.query<{
        key: string;
        label: string;
        state: Schema["JobStep"]["state"];
        external_id: string | null;
        code: string | null;
        updated_at: Date;
      }>(
        "SELECT * FROM gaia_business.marketing_steps WHERE workspace_id=$1 AND job_id=$2 ORDER BY updated_at,key LIMIT 500",
        [t.workspaceId, id]
      )
    ).rows;
    return {
      id: row.id,
      campaignId: row.campaign_id,
      planId: row.plan_id,
      operation: row.operation,
      state: row.state,
      code: row.code,
      attempts: row.attempts,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      steps: steps.map(s => ({
        key: s.key,
        label: s.label,
        state: s.state,
        externalId: s.external_id,
        code: s.code,
        updatedAt: s.updated_at.toISOString(),
      })),
    };
  }
  async cancel(
    t: Tenant,
    id: string,
    key: string
  ): Promise<Schema["MarketingJob"]> {
    return this.plans.workspaces.mutation(
      t,
      "marketing.cancel",
      key,
      { id },
      async () => {
        const job = (
          await t.client.query<JobRow>(
            "SELECT * FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND id=$2 FOR UPDATE",
            [t.workspaceId, id]
          )
        ).rows[0];
        if (!job) throw new ApplicationError("NOT_FOUND");
        if (t.role !== "owner" && job.actor_id !== t.actor.userId)
          throw new ApplicationError("PERMISSION_MISSING");
        if (job.state === "cancelled") return this.job(t, id);
        // Claim and cancellation serialize on this row. Never claim to undo a
        // remote request, a reclaimed lease, or even a completed earlier step.
        if (
          job.state !== "queued" ||
          job.attempts !== 0 ||
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.marketing_steps WHERE workspace_id=$1 AND job_id=$2 AND state<>'pending' LIMIT 1",
              [t.workspaceId, id]
            )
          ).rowCount
        )
          throw new ApplicationError("JOB_ALREADY_STARTED");
        await t.client.query(
          "UPDATE gaia_business.marketing_jobs SET state='cancelled',code='CANCELLED_BEFORE_SEND',updated_at=now() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, id]
        );
        if (job.operation === "publish")
          await t.client.query(
            "UPDATE gaia_business.campaign_plans SET state='review',version=version+1,updated_at=now() WHERE workspace_id=$1 AND id=$2 AND state='publishing'",
            [t.workspaceId, job.plan_id]
          );
        await this.plans.workspaces.audit.append(
          t,
          "marketing.cancelled",
          job.plan_id,
          { jobId: id, operation: job.operation }
        );
        return this.job(t, id);
      }
    );
  }
  async jobs(t: Tenant) {
    const ids = (
      await t.client.query<{ id: string }>(
        "SELECT id FROM gaia_business.marketing_jobs WHERE workspace_id=$1 ORDER BY created_at DESC,id LIMIT 100",
        [t.workspaceId]
      )
    ).rows;
    return { items: await Promise.all(ids.map(r => this.job(t, r.id))) };
  }
  async bound(
    t: Tenant,
    blueprint: Blueprint,
    targets: DeliveryTarget[]
  ): Promise<BoundTarget[]> {
    if (
      targets.length !== blueprint.platforms.length ||
      new Set(targets.map(v => v.provider)).size !== targets.length
    )
      throw new ApplicationError("INVALID_INPUT");
    const bound: BoundTarget[] = [];
    for (const platform of blueprint.platforms) {
      const target = targets.find(v => v.provider === platform.provider);
      if (!target) throw new ApplicationError("INVALID_INPUT");
      const integration = await this.connections.row(t, target.integrationId);
      const id = accountId(platform.provider, target.accountId);
      if (
        integration.provider !== platform.provider ||
        integration.status !== "connected" ||
        !integration.credential_version ||
        !integration.accounts.some(a => a.id === id)
      )
        throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
      const account = await this.resources.verified(
        t,
        target.integrationId,
        id,
        "account",
        id,
        integration.credential_version
      );
      if (account.currency !== blueprint.currency || !account.timeZone)
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      validateBlueprint(blueprint, true, account.timeZone);
      if (blueprint.startsOn < dayInZone(account.timeZone))
        throw new ApplicationError("POLICY_BLOCKED");
      if (
        target.groups.length !== platform.groups.length ||
        new Set(target.groups.map(g => g.groupIndex)).size !==
          target.groups.length
      )
        throw new ApplicationError("INVALID_INPUT");
      const locations: Record<number, Resource[]> = {};
      for (const [index, group] of platform.groups.entries()) {
        const binding = target.groups.find(g => g.groupIndex === index);
        if (!binding) throw new ApplicationError("INVALID_INPUT");
        if (
          new Set(binding.locationIds).size !== binding.locationIds.length ||
          new Set(binding.customAudienceIds).size !==
            binding.customAudienceIds.length
        )
          throw new ApplicationError("INVALID_INPUT");
        locations[index] = [];
        for (const location of binding.locationIds) {
          const r = await this.resources.verified(
            t,
            target.integrationId,
            id,
            "location",
            location,
            integration.credential_version
          );
          if (!r.countryCode || !group.countryCodes.includes(r.countryCode))
            throw new ApplicationError("RESOURCE_NOT_VERIFIED");
          locations[index]!.push(r);
        }
        if (group.locationQueries.length && !locations[index]!.length)
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        if (
          platform.provider === "google_ads" &&
          (!locations[index]!.length ||
            binding.customAudienceIds.length ||
            target.pageId ||
            target.pixelId)
        )
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        if (platform.provider === "meta") {
          if (
            group.audienceMode === "custom" &&
            !binding.customAudienceIds.length
          )
            throw new ApplicationError("RESOURCE_NOT_VERIFIED");
          if (
            locations[index]!.some(
              r => !["country", "region", "city"].includes(r.resourceType ?? "")
            )
          )
            throw new ApplicationError("RESOURCE_NOT_VERIFIED");
          for (const audience of binding.customAudienceIds)
            await this.resources.verified(
              t,
              target.integrationId,
              id,
              "audience",
              audience,
              integration.credential_version
            );
          for (const ad of group.ads)
            await this.media.fetch(t, ad.imageAssetId!);
        }
      }
      if (platform.provider === "google_ads") {
        if (platform.groups.some(g => g.ageMin !== 18 || g.ageMax !== 65))
          throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
        const sets = Object.values(locations).map(list =>
          list
            .map(v => v.id)
            .sort()
            .join(",")
        );
        if (new Set(sets).size !== 1)
          throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
      } else {
        if (!target.pageId) throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        await this.resources.verified(
          t,
          target.integrationId,
          id,
          "page",
          target.pageId,
          integration.credential_version
        );
        if (["sales", "leads"].includes(blueprint.goal)) {
          if (!target.pixelId)
            throw new ApplicationError("RESOURCE_NOT_VERIFIED");
          await this.resources.verified(
            t,
            target.integrationId,
            id,
            "pixel",
            target.pixelId,
            integration.credential_version
          );
        }
      }
      bound.push({
        ...target,
        accountId: id,
        credentialVersion: integration.credential_version,
        integrationVersion: integration.version,
        account,
        locations,
      });
    }
    return bound;
  }
  async check(
    t: Tenant,
    id: string,
    payload: ExecutionPayload,
    checkExpiry = true
  ) {
    const plan = await this.plans.row(t, id),
      policy = await this.policies.get(t);
    if (payload.automatic) {
      const owner = (
        await t.client.query<{ configured_by: string }>(
          "SELECT configured_by FROM gaia_business.policies WHERE workspace_id=$1",
          [t.workspaceId]
        )
      ).rows[0];
      if (
        t.role !== "owner" ||
        owner?.configured_by !== t.actor.userId ||
        (payload.action === "sync_metrics"
          ? !(policy.metricsSyncEnabled || policy.autonomy === "L2")
          : policy.autonomy !== "L2") ||
        (!["sync_metrics", "decision"].includes(payload.action) &&
          !policy.automaticActions.includes(
            payload.action as "pause" | "resume" | "change_budget"
          ))
      )
        throw new ApplicationError("POLICY_BLOCKED");
    }
    if (payload.channelApprovalId) {
      const proof = (
        await t.client.query<{ valid: boolean }>(
          "SELECT EXISTS(SELECT 1 FROM gaia_business.channel_approvals a JOIN gaia_business.contacts c ON c.workspace_id=a.workspace_id AND c.id=a.contact_id JOIN gaia_business.decisions d ON d.workspace_id=a.workspace_id AND d.id=a.decision_id WHERE a.workspace_id=$1 AND a.id=$2 AND a.actor_id=$3 AND a.state='used' AND a.expires_at>now() AND c.opt_in AND c.allow_approvals AND c.version=a.contact_version AND d.plan_id=$4 AND d.state='approved') AS valid",
          [t.workspaceId, payload.channelApprovalId, t.actor.userId, id]
        )
      ).rows[0];
      if (!proof?.valid) throw new ApplicationError("APPROVAL_EXPIRED");
    }
    if (
      plan.version !== payload.planVersion ||
      policy.version !== payload.policyVersion
    )
      throw new ApplicationError("CONFLICT");
    if (checkExpiry && Date.parse(payload.expiresAt) <= Date.now())
      throw new ApplicationError("APPROVAL_EXPIRED");
    for (const target of payload.targets) {
      const row = await this.connections.row(t, target.integrationId);
      if (
        row.status !== "connected" ||
        row.credential_version !== target.credentialVersion ||
        row.version !== target.integrationVersion
      )
        throw new ApplicationError("CONFLICT");
    }
    const existing = await this.remoteRows(t, id),
      current = existing.reduce(
        (sum, r) => sum + BigInt(r.daily_budget_minor),
        0n
      ),
      changed = existing
        .filter(r => payload.targets.some(t => t.provider === r.provider))
        .map(r => r.last_budget_changed_at)
        .filter((d): d is Date => !!d)
        .sort((a, b) => b.getTime() - a.getTime())[0];
    if (
      payload.action === "publish" ||
      payload.action === "resume" ||
      (payload.automatic && payload.action === "change_budget") ||
      (payload.action === "change_budget" &&
        payload.targets.some(target => {
          const before = existing.find(r => r.provider === target.provider);
          const after = payload.blueprint.platforms.find(
            p => p.provider === target.provider
          );
          return (
            !before ||
            !after ||
            BigInt(after.dailyBudgetMinor) > BigInt(before.daily_budget_minor)
          );
        }))
    )
      await requireBillingAccess(t);
    if (payload.action === "change_budget")
      for (const target of payload.targets) {
        const remote = existing.find(r => r.provider === target.provider);
        const platform = payload.blueprint.platforms.find(
          p => p.provider === target.provider
        );
        if (!remote || !platform)
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        const before = BigInt(remote.daily_budget_minor),
          after = BigInt(platform.dailyBudgetMinor),
          delta = after > before ? after - before : before - after;
        if (
          before === 0n ||
          delta * 100n > before * BigInt(policy.maxBudgetChangePercent)
        )
          throw new ApplicationError("POLICY_BLOCKED");
      }
    const reserved = await this.reserved(
      t,
      id,
      budgetOf(payload.blueprint),
      payload.action === "publish" ||
        payload.action === "resume" ||
        (payload.action === "change_budget" &&
          existing.some(r => r.state === "active"))
    );
    if (
      policyReasons(
        policy,
        payload.blueprint,
        payload.action,
        reserved,
        payload.action === "change_budget" ? budgetOf(plan.blueprint) : current,
        changed
      ).length
    )
      throw new ApplicationError("POLICY_BLOCKED");
    if (!["pause", "sync_metrics", "decision"].includes(payload.action))
      await enforceAccountLimits(
        t,
        id,
        payload.blueprint,
        payload.targets,
        policy.accountDailyCaps ?? []
      );
  }
  async reserved(
    t: Tenant,
    exclude: string,
    desired: bigint,
    include: boolean
  ) {
    const rows = await financialExposure(t);
    const policy = await this.policies.get(t);
    // Currency cannot be summed without an explicit conversion contract.
    if (rows.some(row => row.currency !== policy.currency))
      throw new ApplicationError("POLICY_BLOCKED");
    const own = rows
      .filter(row => row.plan_id === exclude)
      .reduce((n, row) => n + BigInt(row.amount), 0n);
    return rows
      .filter(row => row.plan_id !== exclude)
      .reduce(
        (n, row) => n + BigInt(row.amount),
        own > (include ? desired : 0n) ? own : include ? desired : 0n
      );
  }

  async context(
    actor: Actor,
    workspace: string,
    id: string,
    payload: ExecutionPayload,
    target: BoundTarget,
    strict = true
  ): Promise<AdvertisingContext> {
    return this.store.run(actor, workspace, "editor", async t => {
      if (strict) await this.check(t, id, payload);
      const integration = await this.connections.row(t, target.integrationId);
      if (
        integration.credential_version !== target.credentialVersion ||
        integration.version !== target.integrationVersion ||
        integration.status !== "connected"
      )
        throw new ApplicationError("CONFLICT");
      const images: AdvertisingContext["images"] = {};
      if (payload.action === "publish")
        for (const group of payload.blueprint.platforms.find(
          v => v.provider === target.provider
        )!.groups)
          for (const ad of group.ads)
            if (ad.imageAssetId) {
              const asset = await this.media.fetch(t, ad.imageAssetId);
              images[ad.imageAssetId] = {
                bytes: asset.bytes,
                type: asset.asset.contentType,
              };
            }
      return {
        planId: id,
        blueprint: payload.blueprint,
        target,
        secret: await this.connections.secret(t, target.integrationId),
        account: target.account,
        locations: target.locations,
        images,
      };
    });
  }
  async approveRow(t: Tenant, id: string, payload: ExecutionPayload) {
    if (!t.actor.sessionId) throw new ApplicationError("UNAUTHENTICATED");
    const approvalId = randomUUID(),
      confirmation = randomBytes(32).toString("base64url"),
      hash = this.vault.hash("marketing-approval", payload);
    await t.client.query(
      "INSERT INTO gaia_business.approvals(workspace_id,id,plan_id,actor_id,session_id,operation,plan_version,policy_version,body_hash,confirmation_hash,payload,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
      [
        t.workspaceId,
        approvalId,
        id,
        t.actor.userId,
        t.actor.sessionId,
        payload.action,
        payload.planVersion,
        payload.policyVersion,
        hash,
        this.vault.hash("marketing-confirmation", confirmation),
        payload,
        payload.expiresAt,
      ]
    );
    return { approvalId, confirmation, expiresAt: payload.expiresAt, hash };
  }
  async review(
    actor: Actor,
    workspace: string,
    id: string,
    body: Schema["TargetsRequest"]
  ): Promise<Schema["PublicationReview"]> {
    let blueprint: Blueprint | undefined;
    try {
      const payload = await this.store.run(
        actor,
        workspace,
        "editor",
        async t => {
          const plan = await this.plans.row(t, id);
          blueprint = plan.blueprint;
          if (plan.version !== body.version)
            throw new ApplicationError("CONFLICT");
          requireState(plan.state, "publish");
          if (
            (
              await t.client.query(
                "SELECT 1 FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND plan_id=$2 AND state IN ('queued','running','uncertain') LIMIT 1",
                [workspace, id]
              )
            ).rowCount
          )
            throw new ApplicationError("ACTION_NOT_ALLOWED");
          if (
            (await this.remoteRows(t, id)).length ===
            plan.blueprint.platforms.length
          )
            throw new ApplicationError("ACTION_NOT_ALLOWED");
          const observed = (
            await t.client.query<{
              provider: string;
              integration_id: string;
              account_id: string;
            }>(
              "SELECT DISTINCT provider,integration_id,account_id FROM gaia_business.remote_entities WHERE workspace_id=$1 AND plan_id=$2",
              [workspace, id]
            )
          ).rows;
          if (
            observed.some(
              row =>
                !body.targets.some(
                  target =>
                    target.provider === row.provider &&
                    target.integrationId === row.integration_id &&
                    accountId(target.provider, target.accountId) ===
                      row.account_id
                )
            )
          )
            throw new ApplicationError("RESOURCE_NOT_VERIFIED");
          const policy = await this.policies.get(t);
          const result: ExecutionPayload = {
            blueprint: plan.blueprint,
            targets: await this.bound(t, plan.blueprint, body.targets),
            planVersion: plan.version,
            policyVersion: policy.version,
            expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
            action: "publish",
            from: null,
            to: null,
          };
          await this.check(t, id, result);
          return result;
        }
      );
      for (const target of payload.targets) {
        const context = await this.context(
          actor,
          workspace,
          id,
          payload,
          target
        );
        const existing = await this.store.run(actor, workspace, "read", t =>
          this.entities(t, id, target.provider)
        );
        const parent = existing.find(e => e.key === "campaign");
        if (
          parent &&
          (
            await this.advertising.status(
              context.secret,
              target.provider,
              target.accountId,
              parent.id
            )
          ).state !== "paused"
        )
          throw new ApplicationError("ACTION_NOT_ALLOWED");
        if (!parent) await this.advertising.validate(context);
      }

      const approval = await this.store.run(
        actor,
        workspace,
        "editor",
        async t => {
          await this.check(t, id, payload);
          return this.approveRow(t, id, payload);
        }
      );
      return {
        ready: true,
        issues: [],
        warnings: [
          "As campanhas serão criadas pausadas. Ativar exige uma segunda aprovação e pode gerar cobrança na plataforma.",
          "A plataforma ainda pode recusar anúncios, permissões ou configurações. O estado ativo indica configuração; a entrega depende da análise da plataforma.",
          "Os limites controlam o orçamento configurado. O gasto efetivo segue as regras de entrega e cobrança de cada plataforma.",
          ...(payload.targets.some(t => t.provider === "meta")
            ? [
                "O limite total de gasto da Meta corresponde ao orçamento diário original multiplicado pelos dias do plano.",
              ]
            : []),
        ],
        ...approval,
        totalDailyBudgetMinor: budgetOf(payload.blueprint).toString(),
        currency: payload.blueprint.currency,
      };
    } catch (error) {
      if (!(error instanceof ApplicationError) || !blueprint) throw error;
      return {
        ready: false,
        issues: [{ code: error.code, message: error.message, field: null }],
        warnings: [],
        approvalId: null,
        confirmation: null,
        expiresAt: null,
        hash: "",
        totalDailyBudgetMinor: budgetOf(blueprint).toString(),
        currency: blueprint.currency,
      };
    }
  }
  async actionPayload(
    t: Tenant,
    id: string,
    body: Schema["ActionRequest"]
  ): Promise<ExecutionPayload> {
    const plan = await this.plans.row(t, id);
    if (plan.version !== body.version) throw new ApplicationError("CONFLICT");
    if (["draft", "review", "publishing", "archived"].includes(plan.state))
      throw new ApplicationError("ACTION_NOT_ALLOWED");
    const allRemotes = await this.remoteRows(t, id);
    let remotes = allRemotes;
    if (body.destinationIds) {
      const destinations = (
        await t.client.query<{ id: string; provider: string }>(
          "SELECT id,provider FROM gaia_business.campaign_destinations WHERE workspace_id=$1 AND plan_id=$2 AND selected AND id=ANY($3::uuid[])",
          [t.workspaceId, id, body.destinationIds]
        )
      ).rows;
      if (destinations.length !== body.destinationIds.length)
        throw new ApplicationError("INVALID_INPUT");
      remotes = allRemotes.filter(r =>
        destinations.some(d => d.provider === r.provider)
      );
      if (remotes.length !== destinations.length)
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      for (const remote of remotes)
        requireState(
          remote.state === "unknown" ? "attention" : remote.state,
          body.action
        );
    } else {
      if (plan.blueprint.platforms.length > 1)
        throw new ApplicationError("DESTINATION_SELECTION_REQUIRED");
      requireState(plan.state, body.action);
      if (remotes.length !== plan.blueprint.platforms.length)
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    }
    if (
      body.action === "change_budget"
        ? body.dailyBudgetMinor === null ||
          integerMoney(body.dailyBudgetMinor) === 0n
        : body.dailyBudgetMinor !== null
    )
      throw new ApplicationError("INVALID_INPUT");
    if (body.action === "sync_metrics") {
      if (!body.from || !body.to) throw new ApplicationError("INVALID_INPUT");
      dateRange(body.from, body.to, 90);
    } else if (body.from || body.to)
      throw new ApplicationError("INVALID_INPUT");
    // Allocate only among the explicitly selected destinations; other budgets remain intact.
    const blueprint = structuredClone(plan.blueprint);
    const selectedPlatforms = blueprint.platforms.filter(p =>
      remotes.some(r => r.provider === p.provider)
    );
    if (body.dailyBudgetMinor) {
      const total = integerMoney(body.dailyBudgetMinor),
        old = selectedPlatforms.reduce(
          (n, p) => n + integerMoney(p.dailyBudgetMinor),
          0n
        );
      let left = total;
      for (const [i, p] of selectedPlatforms.entries()) {
        const part =
          i === selectedPlatforms.length - 1
            ? left
            : (total * integerMoney(p.dailyBudgetMinor)) / old;
        if (part <= 0n) throw new ApplicationError("INVALID_INPUT");
        p.dailyBudgetMinor = part.toString();
        left -= part;
      }
    }
    if (body.action === "resume" || body.action === "change_budget")
      for (const r of remotes)
        if (
          plan.blueprint.endsOn <
          dayInZone(r.targets.account.timeZone ?? "America/Sao_Paulo")
        )
          throw new ApplicationError("POLICY_BLOCKED");
    const policy = await this.policies.get(t),
      targets: BoundTarget[] = [];
    for (const remote of remotes) {
      const integration = await this.connections.row(t, remote.integration_id);
      if (
        !integration.credential_version ||
        integration.status !== "connected" ||
        integration.provider !== remote.provider ||
        !integration.accounts.some(a => a.id === remote.account_id)
      )
        throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
      targets.push({
        ...remote.targets,
        credentialVersion: integration.credential_version,
        integrationVersion: integration.version,
      });
    }
    const payload: ExecutionPayload = {
      blueprint,
      targets,
      ...(body.destinationIds ? { destinationIds: body.destinationIds } : {}),
      planVersion: plan.version,
      policyVersion: policy.version,
      expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
      action: body.action,
      from: body.from,
      to: body.to,
    };
    await this.check(t, id, payload);
    return payload;
  }
  async actionReview(
    t: Tenant,
    id: string,
    body: Schema["ActionRequest"]
  ): Promise<Schema["ActionReview"]> {
    const payload = await this.actionPayload(t, id, body),
      blueprint = payload.blueprint;
    const approval = await this.approveRow(t, id, payload);
    return {
      approvalId: approval.approvalId,
      confirmation: approval.confirmation,
      expiresAt: approval.expiresAt,
      action: body.action,
      summary:
        "Destinos: " +
        payload.targets
          .map(
            target =>
              target.provider +
              " / conta " +
              target.accountId +
              " / " +
              blueprint.currency +
              " / orçamento diário " +
              blueprint.platforms.find(p => p.provider === target.provider)!
                .dailyBudgetMinor +
              " centavos"
          )
          .join("; ") +
        ". " +
        (body.action === "change_budget"
          ? "Alterar o orçamento diário total para " +
            new Intl.NumberFormat("pt-BR", {
              style: "currency",
              currency: blueprint.currency,
            }).format(Number(body.dailyBudgetMinor) / 100)
          : body.action === "resume"
            ? "Ativar campanhas: a plataforma poderá iniciar a cobrança."
            : body.action === "pause"
              ? "Pausar as campanhas na plataforma."
              : "Buscar métricas reais de " +
                body.from +
                " até " +
                body.to +
                "."),
    };
  }
  async enqueue(
    t: Tenant,
    id: string,
    body: Schema["ApproveRequest"],
    key: string,
    expected: "publish" | "action"
  ) {
    return this.plans.workspaces.mutation(
      t,
      "marketing.enqueue:" + id,
      key,
      { body, expected },
      async () => {
        const row = (
          await t.client.query<{
            payload: ExecutionPayload;
            actor_id: string;
            session_id: string;
            confirmation_hash: string;
            body_hash: string;
            consumed_at: Date | null;
          }>(
            "SELECT * FROM gaia_business.approvals WHERE workspace_id=$1 AND id=$2 AND plan_id=$3 FOR UPDATE",
            [t.workspaceId, body.approvalId, id]
          )
        ).rows[0];
        if (
          !row ||
          row.actor_id !== t.actor.userId ||
          row.session_id !== t.actor.sessionId ||
          row.consumed_at ||
          row.confirmation_hash !==
            this.vault.hash("marketing-confirmation", body.confirmation) ||
          row.body_hash !== this.vault.hash("marketing-approval", row.payload)
        )
          throw new ApplicationError("APPROVAL_EXPIRED");
        if (
          body.version !== row.payload.planVersion ||
          (expected === "publish") !== (row.payload.action === "publish")
        )
          throw new ApplicationError("CONFLICT");
        await this.check(t, id, row.payload);
        const plan = await this.plans.row(t, id);
        requireState(plan.state, row.payload.action);
        if (
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND plan_id=$2 AND state IN ('queued','running','uncertain') AND operation<> 'decision' AND ($3::boolean=false OR state<>'uncertain') LIMIT 1",
              [t.workspaceId, id, row.payload.action === "pause"]
            )
          ).rowCount
        )
          throw new ApplicationError("CONFLICT");
        const count = (
          await t.client.query<{ n: number }>(
            "SELECT count(*)::int AS n FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND state IN ('queued','running')",
            [t.workspaceId]
          )
        ).rows[0]!.n;
        if (count >= 50) throw new ApplicationError("QUEUE_FULL");
        const jobId = randomUUID();
        await t.client.query(
          "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,session_id,approval_id,operation,payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
          [
            t.workspaceId,
            jobId,
            id,
            t.actor.userId,
            t.actor.sessionId,
            body.approvalId,
            row.payload.action,
            row.payload,
          ]
        );
        await t.client.query(
          "UPDATE gaia_business.approvals SET consumed_at=now() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, body.approvalId]
        );
        if (row.payload.action === "publish")
          await t.client.query(
            "UPDATE gaia_business.campaign_plans SET state='publishing',updated_at=now() WHERE workspace_id=$1 AND id=$2",
            [t.workspaceId, id]
          );
        await this.plans.workspaces.audit.append(t, "marketing.enqueued", id, {
          operation: row.payload.action,
          jobId,
        });
        return this.job(t, jobId);
      }
    );
  }
  async refresh(actor: Actor, workspace: string, id: string) {
    const snapshot = await this.store.run(
      actor,
      workspace,
      "editor",
      async t => {
        const plan = await this.plans.row(t, id);
        return {
          version: plan.version,
          remotes: await this.remoteRows(t, id),
          secrets: await Promise.all(
            (await this.remoteRows(t, id)).map(async r => ({
              secret: await this.connections.secret(t, r.integration_id),
              version: (await this.connections.row(t, r.integration_id))
                .version,
            }))
          ),
        };
      }
    );
    if (!snapshot.remotes.length)
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    const statuses = await Promise.all(
      snapshot.remotes.map((r, i) =>
        this.advertising.status(
          snapshot.secrets[i]!.secret,
          r.provider,
          r.account_id,
          r.external_id
        )
      )
    );
    return this.store.run(actor, workspace, "editor", async t => {
      const plan = await this.plans.row(t, id);
      if (plan.version !== snapshot.version)
        throw new ApplicationError("CONFLICT");
      if (
        (
          await t.client.query(
            "SELECT 1 FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND plan_id=$2 AND state IN ('queued','running')",
            [workspace, id]
          )
        ).rowCount
      )
        throw new ApplicationError("CONFLICT");
      for (const [i, r] of snapshot.remotes.entries()) {
        const integration = await this.connections.row(t, r.integration_id);
        if (integration.version !== snapshot.secrets[i]!.version)
          throw new ApplicationError("CONFLICT");
        await t.client.query(
          "UPDATE gaia_business.remote_campaigns SET state=$1,last_budget_changed_at=CASE WHEN daily_budget_minor<>$2::bigint THEN now() ELSE last_budget_changed_at END,daily_budget_minor=$2,last_checked_at=now() WHERE workspace_id=$3 AND plan_id=$4 AND provider=$5",
          [
            statuses[i]!.state,
            statuses[i]!.dailyBudgetMinor,
            workspace,
            id,
            r.provider,
          ]
        );
      }
      const state =
        snapshot.remotes.length !== plan.blueprint.platforms.length
          ? "attention"
          : statuses.every(s => s.state === "paused")
            ? "paused"
            : statuses.every(s => s.state === "active")
              ? "active"
              : statuses.every(s => s.state === "completed")
                ? "completed"
                : "attention";
      const blueprint = structuredClone(plan.blueprint);
      for (const [i, r] of snapshot.remotes.entries()) {
        const platform = blueprint.platforms.find(
          p => p.provider === r.provider
        );
        if (platform) platform.dailyBudgetMinor = statuses[i]!.dailyBudgetMinor;
      }
      const changed =
        state !== plan.state ||
        JSON.stringify(blueprint) !== JSON.stringify(plan.blueprint);
      await t.client.query(
        "UPDATE gaia_business.campaign_plans SET state=$1,blueprint=$2,version=version+CASE WHEN $3 THEN 1 ELSE 0 END,updated_at=now() WHERE workspace_id=$4 AND id=$5",
        [state, blueprint, changed, workspace, id]
      );
      // A status snapshot is observation, not proof that a prior write failed.
      // Keep uncertain jobs and reservations until operation-specific evidence
      // is available; a refresh must never unlock an automatic duplicate write.
      await this.plans.workspaces.audit.append(t, "marketing.reconciled", id, {
        providers: statuses.length,
        state,
      });
      return this.remotes(t, id);
    });
  }
  async entities(t: Tenant, id: string, provider: string): Promise<Entity[]> {
    return (
      await t.client.query<{
        entity_key: string;
        external_id: string;
        details: Record<string, unknown>;
      }>(
        "SELECT * FROM gaia_business.remote_entities WHERE workspace_id=$1 AND plan_id=$2 AND provider=$3",
        [t.workspaceId, id, provider]
      )
    ).rows.map(r => ({
      provider: provider as Entity["provider"],
      key: r.entity_key,
      id: r.external_id,
      details: r.details,
    }));
  }
  async executeStep(
    job: JobRow,
    key: string,
    label: string,
    request: unknown,
    send: () => Promise<StepResult>
  ): Promise<StepResult> {
    if (
      job.session_id === null &&
      !job.payload.automatic &&
      !job.payload.channelApprovalId
    )
      throw new ApplicationError("APPROVAL_EXPIRED");
    const actor = { userId: job.actor_id, sessionId: job.session_id };
    if (
      !(await this.auth.actorActive(
        actor,
        job.session_id !== null && job.operation !== "pause"
      ))
    )
      throw new ApplicationError("UNAUTHENTICATED");
    const hash = this.vault.hash("marketing-step", {
      request,
      targets: job.payload.targets.map(t => ({
        provider: t.provider,
        accountId: t.accountId,
        integrationId: t.integrationId,
      })),
      planId: job.plan_id,
    });
    const cached = await this.store.run(
      actor,
      job.workspace_id,
      "editor",
      async t => {
        await this.check(t, job.plan_id, job.payload);
        const lease = (
          await t.client.query(
            "SELECT 1 FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND id=$2 AND lease_token=$3 AND state='running' AND lease_until>now()",
            [job.workspace_id, job.id, job.lease_token]
          )
        ).rowCount;
        if (!lease) throw new ApplicationError("CONFLICT");
        const previous = (
          await t.client.query<{
            state: string;
            request_hash: string;
            external_id: string;
          }>(
            "SELECT * FROM gaia_business.marketing_steps WHERE workspace_id=$1 AND job_id=$2 AND key=$3",
            [job.workspace_id, job.id, key]
          )
        ).rows[0];
        if (previous) {
          if (previous.request_hash !== hash || previous.state !== "complete")
            throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
          return { id: previous.external_id, entities: [] };
        }
        const observed = (
          await t.client.query<{ external_id: string; request_hash: string }>(
            "SELECT s.external_id,s.request_hash FROM gaia_business.marketing_steps s JOIN gaia_business.marketing_jobs j ON j.workspace_id=s.workspace_id AND j.id=s.job_id WHERE s.workspace_id=$1 AND j.plan_id=$2 AND s.key=$3 AND s.state='complete' AND j.operation='publish' ORDER BY s.updated_at DESC LIMIT 1",
            [job.workspace_id, job.plan_id, key]
          )
        ).rows[0];
        if (job.operation === "publish" && observed) {
          if (observed.request_hash !== hash)
            throw new ApplicationError("ACTION_NOT_ALLOWED");
          await t.client.query(
            "INSERT INTO gaia_business.marketing_steps(workspace_id,job_id,key,label,state,request_hash,external_id) VALUES($1,$2,$3,$4,'complete',$5,$6)",
            [
              job.workspace_id,
              job.id,
              key,
              ("Reutilizando etapa confirmada: " + label).slice(0, 200),
              hash,
              observed.external_id,
            ]
          );
          return { id: observed.external_id, entities: [] };
        }
        await t.client.query(
          "INSERT INTO gaia_business.marketing_steps(workspace_id,job_id,key,label,state,request_hash) VALUES($1,$2,$3,$4,'sending',$5)",
          [job.workspace_id, job.id, key, label.slice(0, 200), hash]
        );
        return null;
      }
    );
    if (cached) return cached;
    const result = await send();
    const recorded = (
      await this.authPool.query<{ ok: boolean }>(
        "SELECT gaia_business.record_marketing_step($1,$2,$3,$4,$5,$6,$7) AS ok",
        [
          job.workspace_id,
          job.id,
          job.lease_token,
          key,
          hash,
          result.id,
          JSON.stringify(result.entities),
        ]
      )
    ).rows[0]!.ok;
    if (!recorded) throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
    return result;
  }
  async process(job: JobRow) {
    if (
      !["publish", "pause", "resume", "change_budget", "sync_metrics"].includes(
        job.operation
      )
    )
      throw new ApplicationError("ACTION_NOT_ALLOWED");
    if (
      job.session_id === null &&
      !job.payload.automatic &&
      !job.payload.channelApprovalId
    )
      throw new ApplicationError("APPROVAL_EXPIRED");
    const actor = { userId: job.actor_id, sessionId: job.session_id };
    if (
      !(await this.auth.actorActive(
        actor,
        job.session_id !== null && job.operation !== "pause"
      ))
    )
      throw new ApplicationError("UNAUTHENTICATED");
    const steps: StepExecutor = {
      execute: (...args) => this.executeStep(job, ...args),
    };
    const compensation: { context: AdvertisingContext; remote: RemoteRow }[] =
      [];
    try {
      for (const target of job.payload.targets) {
        const context = await this.context(
          actor,
          job.workspace_id,
          job.plan_id,
          job.payload,
          target
        );
        if (job.operation === "publish") {
          const previous = await this.store.run(
            actor,
            job.workspace_id,
            "read",
            t => this.remoteRows(t, job.plan_id)
          );
          const reused = previous.find(r => r.provider === target.provider);
          const id =
              reused?.external_id ??
              (await this.advertising.publish(context, steps)),
            status = await this.advertising.status(
              context.secret,
              target.provider,
              target.accountId,
              id
            );
          if (
            status.state !== "paused" ||
            status.dailyBudgetMinor !==
              job.payload.blueprint.platforms.find(
                p => p.provider === target.provider
              )!.dailyBudgetMinor
          )
            throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
          await this.store.run(actor, job.workspace_id, "editor", async t => {
            await this.check(t, job.plan_id, job.payload);
            await t.client.query(
              "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version,last_checked_at) VALUES($1,$2,$3,$4,$5,$6,'paused',$7,$8,$9,$10,now()) ON CONFLICT(workspace_id,plan_id,provider) DO UPDATE SET state='paused',last_checked_at=now(),credential_version=EXCLUDED.credential_version,targets=EXCLUDED.targets",
              [
                job.workspace_id,
                job.plan_id,
                target.provider,
                target.integrationId,
                target.accountId,
                id,
                status.dailyBudgetMinor,
                context.blueprint.currency,
                target,
                target.credentialVersion,
              ]
            );
          });
        } else {
          const { remote, entities } = await this.store.run(
            actor,
            job.workspace_id,
            "editor",
            async t => {
              await this.check(t, job.plan_id, job.payload);
              const remote = (await this.remoteRows(t, job.plan_id)).find(
                r => r.provider === target.provider
              );
              if (!remote) throw new ApplicationError("RESOURCE_NOT_VERIFIED");
              return {
                remote,
                entities: await this.entities(t, job.plan_id, target.provider),
              };
            }
          );
          if (job.operation === "sync_metrics") {
            await this.sync(job, context, remote);
            continue;
          }
          if (job.operation === "resume" || job.operation === "change_budget") {
            const observed = await this.advertising.status(
              context.secret,
              target.provider,
              target.accountId,
              remote.external_id
            );
            if (
              observed.state !== remote.state ||
              observed.dailyBudgetMinor !== remote.daily_budget_minor
            )
              throw new ApplicationError("CONFLICT");
          }
          compensation.push({ context, remote });
          if (job.operation === "change_budget")
            await this.advertising.setBudget(
              context.secret,
              target.provider,
              target.accountId,
              remote.external_id,
              context.blueprint.platforms.find(
                p => p.provider === target.provider
              )!.dailyBudgetMinor,
              entities,
              steps
            );
          else
            await this.advertising.setStatus(
              context.secret,
              target.provider,
              target.accountId,
              remote.external_id,
              job.operation === "resume",
              entities,
              steps
            );
          const status = await this.advertising.status(
            context.secret,
            target.provider,
            target.accountId,
            remote.external_id
          );
          const expected =
            job.operation === "change_budget"
              ? remote.state
              : job.operation === "resume"
                ? "active"
                : "paused";
          if (
            status.state !== expected ||
            (job.operation === "change_budget" &&
              status.dailyBudgetMinor !==
                context.blueprint.platforms.find(
                  p => p.provider === target.provider
                )!.dailyBudgetMinor)
          )
            throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
          if (
            !(await this.auth.actorActive(
              actor,
              job.session_id !== null && job.operation !== "pause"
            ))
          )
            throw new ApplicationError("UNAUTHENTICATED");
          // An in-flight request can finish after permissions change. Recorded steps survive; stop before further calls.
          await this.store.run(actor, job.workspace_id, "editor", async t => {
            await this.check(t, job.plan_id, job.payload);
            await t.client.query(
              "UPDATE gaia_business.remote_campaigns SET state=$1,daily_budget_minor=$2,last_checked_at=now() WHERE workspace_id=$3 AND plan_id=$4 AND provider=$5",
              [
                status.state,
                status.dailyBudgetMinor,
                job.workspace_id,
                job.plan_id,
                target.provider,
              ]
            );
          });
        }
      }
      if (
        !(await this.auth.actorActive(
          actor,
          job.session_id !== null && job.operation !== "pause"
        ))
      )
        throw new ApplicationError("UNAUTHENTICATED");
      await this.store.run(actor, job.workspace_id, "editor", async t => {
        await this.check(t, job.plan_id, job.payload);
        if (job.operation === "change_budget")
          await t.client.query(
            "UPDATE gaia_business.remote_campaigns SET last_budget_changed_at=now() WHERE workspace_id=$1 AND plan_id=$2 AND provider=ANY($3::text[])",
            [
              job.workspace_id,
              job.plan_id,
              job.payload.targets.map(t => t.provider),
            ]
          );
        if (job.operation !== "sync_metrics") {
          const remotes = await this.remoteRows(t, job.plan_id),
            state = remotes.every(r => r.state === "paused")
              ? "paused"
              : remotes.every(r => r.state === "active")
                ? "active"
                : "attention";
          await t.client.query(
            "UPDATE gaia_business.campaign_plans SET state=$1,blueprint=$2,version=version+1,updated_at=now() WHERE workspace_id=$3 AND id=$4",
            [state, job.payload.blueprint, job.workspace_id, job.plan_id]
          );
        }
        if (job.payload.decisionId)
          await t.client.query(
            "UPDATE gaia_business.decisions SET state='executed',version=version+1 WHERE workspace_id=$1 AND id=$2 AND job_id=$3 AND state='approved'",
            [job.workspace_id, job.payload.decisionId, job.id]
          );
        const finished = await t.client.query(
          "UPDATE gaia_business.marketing_jobs SET state='complete',code=NULL,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE workspace_id=$1 AND id=$2 AND lease_token=$3 AND state='running'",
          [job.workspace_id, job.id, job.lease_token]
        );
        if (finished.rowCount !== 1) throw new ApplicationError("CONFLICT");
        await this.plans.workspaces.audit.append(
          t,
          "marketing.completed",
          job.plan_id,
          { jobId: job.id, operation: job.operation }
        );
      });
    } catch (error) {
      if (job.operation === "resume" || job.operation === "change_budget")
        for (const { context, remote } of compensation) {
          let confirmed = false;
          try {
            await this.advertising.setStatus(
              context.secret,
              context.target.provider,
              context.target.accountId,
              remote.external_id,
              false,
              [],
              { execute: (_key, _label, _request, send) => send() }
            );
            confirmed =
              (
                await this.advertising.status(
                  context.secret,
                  context.target.provider,
                  context.target.accountId,
                  remote.external_id
                )
              ).state === "paused";
          } catch {
            /* Unconfirmed safety pause remains unknown. */
          }
          await this.authPool.query(
            "SELECT gaia_business.record_safety_pause($1,$2,$3,$4,$5,$6)",
            [
              job.workspace_id,
              job.id,
              job.lease_token,
              context.target.provider,
              remote.external_id,
              confirmed,
            ]
          );
        }
      throw error;
    }
  }
  async sync(job: JobRow, context: AdvertisingContext, remote: RemoteRow) {
    const observations = new MetricObservations();
    const started = await this.store.run(
      { userId: job.actor_id, sessionId: job.session_id },
      job.workspace_id,
      "editor",
      t => observations.begin(t)
    );
    if (
      remote.account_id !== context.target.accountId ||
      remote.integration_id !== context.target.integrationId
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    // Publication-time account metadata can be stale; establish reporting context now.
    const accounts = await this.advertising.resources.query(
      context.secret,
      context.target.accountId,
      "account",
      "",
      "BR"
    );
    const account = accounts.items.find(a => a.id === context.target.accountId);
    if (
      accounts.hasMore ||
      !account?.usable ||
      !account.currency ||
      !/^[A-Z]{3}$/.test(account.currency) ||
      !account.timeZone
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    try {
      new Intl.DateTimeFormat("en", { timeZone: account.timeZone }).format();
    } catch {
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    }
    const rows = await this.advertising.insights(
      context.secret,
      context.target.provider,
      context.target.accountId,
      remote.external_id,
      job.payload.from!,
      job.payload.to!,
      context.blueprint.goal
    );
    await this.store.run(
      { userId: job.actor_id, sessionId: job.session_id },
      job.workspace_id,
      "editor",
      async t => {
        await this.check(t, job.plan_id, job.payload);
        const observation = await observations.record(t, {
          planId: job.plan_id,
          provider: context.target.provider,
          accountId: context.target.accountId,
          externalCampaignId: remote.external_id,
          integrationId: context.target.integrationId,
          credentialVersion: job.payload.targets.find(
            target =>
              target.integrationId === context.target.integrationId &&
              target.provider === context.target.provider
          )!.credentialVersion,
          currency: account.currency!,
          timeZone: account.timeZone!,
          from: job.payload.from!,
          to: job.payload.to!,
          start: started,
          rows,
        });
        // Preserve the old reports without assigning a changed current currency to them.
        if (
          !observation.latest ||
          account.currency !== context.blueprint.currency ||
          account.timeZone !== context.account.timeZone
        )
          return;
        await t.client.query(
          "DELETE FROM gaia_business.metrics_daily WHERE workspace_id=$1 AND plan_id=$2 AND provider=$3 AND day BETWEEN $4 AND $5 AND NOT(day=ANY($6::date[]))",
          [
            job.workspace_id,
            job.plan_id,
            context.target.provider,
            job.payload.from,
            job.payload.to,
            rows.map(r => r.date),
          ]
        );
        for (const r of rows)
          await t.client.query(
            "INSERT INTO gaia_business.metrics_daily(workspace_id,plan_id,provider,day,impressions,clicks,cost_micros,conversions,revenue_micros,reach,frequency,source_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(workspace_id,plan_id,provider,day) DO UPDATE SET impressions=EXCLUDED.impressions,clicks=EXCLUDED.clicks,cost_micros=EXCLUDED.cost_micros,conversions=EXCLUDED.conversions,revenue_micros=EXCLUDED.revenue_micros,reach=EXCLUDED.reach,frequency=EXCLUDED.frequency,collected_at=now(),source_hash=EXCLUDED.source_hash",
            [
              job.workspace_id,
              job.plan_id,
              context.target.provider,
              r.date,
              r.impressions,
              r.clicks,
              r.costMicros,
              r.conversions,
              r.revenueMicros,
              r.reach,
              r.frequency,
              this.vault.hash("metrics-source", r),
            ]
          );
        await t.client.query(
          "INSERT INTO gaia_business.metric_sync_runs(workspace_id,id,plan_id,provider,from_day,to_day,rows) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [
            job.workspace_id,
            randomUUID(),
            job.plan_id,
            context.target.provider,
            job.payload.from,
            job.payload.to,
            rows.length,
          ]
        );
        await t.client.query(
          "UPDATE gaia_business.remote_campaigns SET last_metric_sync_at=now() WHERE workspace_id=$1 AND plan_id=$2 AND provider=$3",
          [job.workspace_id, job.plan_id, context.target.provider]
        );
      }
    );
  }
  async finish(job: JobRow, error?: unknown) {
    const known = error instanceof ApplicationError,
      errorCode = known ? error.code : "DEPENDENCY_UNAVAILABLE";
    // Once a remote write was sent, a network or local post-flight failure cannot prove rejection.
    const uncertain =
      !!error &&
      job.operation !== "sync_metrics" &&
      !(error instanceof ProviderFailure && error.certainty === "rejected") &&
      (
        await this.authPool.query<{ sent: boolean }>(
          "SELECT gaia_business.marketing_job_sent($1,$2) AS sent",
          [job.workspace_id, job.id]
        )
      ).rows[0]!.sent;
    const retry =
      !!error &&
      job.operation === "sync_metrics" &&
      job.attempts < 3 &&
      [
        "PROVIDER_UNAVAILABLE",
        "PROVIDER_RATE_LIMITED",
        "RATE_LIMITED",
        "DEPENDENCY_UNAVAILABLE",
      ].includes(errorCode);
    await this.authPool.query(
      "SELECT gaia_business.finish_marketing_job($1,$2,$3,$4,$5,$6)",
      [
        job.workspace_id,
        job.id,
        job.lease_token,
        error
          ? retry
            ? "queued"
            : uncertain
              ? "uncertain"
              : "failed"
          : "complete",
        error ? (uncertain ? "REMOTE_OUTCOME_UNKNOWN" : errorCode) : null,
        retry ? job.attempts * 15 : 0,
      ]
    );
  }
}
export class MarketingWorker {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopping = false;
  private active: Promise<void> | undefined;
  constructor(
    private readonly execution: Execution,
    private readonly automation?: {
      schedule: () => Promise<void>;
      completed: (job: JobRow) => Promise<void>;
    },
    private readonly messaging?: { tick: () => Promise<void> }
  ) {}
  start() {
    // Starting twice must not create two polling loops or bypass a stop
    // that is still draining an active operation.
    if (this.timer || this.active) return;
    this.stopping = false;
    this.schedule(100);
  }
  private schedule(delay: number) {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.active = this.tick().finally(() => {
        this.active = undefined;
        this.schedule(500);
      });
    }, delay);
    this.timer.unref();
  }
  async tick() {
    try {
      const jobs = (
        await this.execution.authPool.query<JobRow>(
          "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
        )
      ).rows;
      if (!jobs.length) {
        await this.messaging?.tick();
        await this.automation?.schedule();
      }
      for (const job of jobs) {
        const heartbeat = setInterval(() => {
          void this.execution.authPool
            .query("SELECT gaia_business.heartbeat_marketing_job($1,$2,$3)", [
              job.workspace_id,
              job.id,
              job.lease_token,
            ])
            .catch(() => {});
        }, 20000);
        heartbeat.unref();
        try {
          await this.execution.process(job);
          await this.execution.finish(job);
          try {
            await this.automation?.completed(job);
          } catch {
            /* Next scheduled evaluation uses a fresh snapshot and quota. */
          }
        } catch (error) {
          await this.execution.finish(job, error);
        } finally {
          clearInterval(heartbeat);
        }
      }
    } catch {
      /* Database outages leave the durable lease for recovery. */
    }
  }
  async stop() {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    await this.active;
  }
}
