import { randomUUID, randomBytes } from "node:crypto";
import type pg from "pg";
import type {
  Actor,
  Tenant,
  TenantStore,
} from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
import { Vault, type Envelope } from "../../adapters/security/vault.js";
import type { Integrations } from "../integrations/application.js";
import type { Authentication } from "../auth/application.js";
import type { Workspaces } from "../workspaces/application.js";
import type { Policies } from "../policies/application.js";
import {
  NativeRegistry,
  type NativeAction,
} from "../../adapters/providers/native-registry.js";
import type {
  NativeDraft,
  NativePublication,
  NativeAccount,
  NativeIntent,
  NativeReceipt,
  NativeSend,
  NativeMetrics,
  NativeObservation,
} from "../../adapters/providers/native-types.js";
import { discoverNativeResources } from "../../adapters/providers/native-resources.js";
import { financialExposure } from "./exposure.js";
import { accountExposure } from "./account-limits.js";
import { integerMoney, dateRange } from "./domain.js";
import { requireBillingAccess } from "../billing/guard.js";
interface Destination {
  workspace_id: string;
  id: string;
  integration_id: string;
  provider: string;
  realm: string;
  account_id: string;
  name: string;
  currency: string;
  version: number;
  draft: NativeDraft;
  publication: NativePublication | null;
  configuration: string;
  nominal_minor: string;
  reserved_budget_minor: string;
  created_at: Date;
  updated_at: Date;
}
interface Payload {
  draft: NativeDraft;
  publication: NativePublication | null;
  account: NativeAccount;
  version: number;
  integrationVersion: number;
  credentialVersion: number;
  policyVersion: number;
  expiresAt: string;
  action: NativeAction;
  budgetMinor: string | null;
  from: string | null;
  to: string | null;
}
interface Job {
  workspace_id: string;
  id: string;
  destination_id: string;
  review_id: string;
  actor_id: string;
  session_id: string;
  action: NativeAction;
  payload: Payload;
  state: string;
  code: string | null;
  lease_token: string;
  available_at: Date;
  report_deadline_at: Date | null;
  report_polls: number;
  report_failures: number;
  created_at: Date;
  updated_at: Date;
}
const dto = (d: Destination) => ({
  id: d.id,
  integrationId: d.integration_id,
  draft: d.draft,
  version: d.version,
  configuration: d.configuration,
  publication: d.publication,
  createdAt: d.created_at.toISOString(),
  updatedAt: d.updated_at.toISOString(),
});
export interface NativeActionRequest {
  version: number;
  action: NativeAction;
  budgetMinor: string | null;
  from: string | null;
  to: string | null;
}
export class NativeExecution {
  readonly registry: NativeRegistry;
  constructor(
    private readonly workspaces: Workspaces,
    private readonly store: TenantStore,
    private readonly connections: Integrations,
    private readonly auth: Authentication,
    private readonly policies: Policies,
    private readonly vault: Vault,
    readonly authPool: pg.Pool
  ) {
    this.registry = new NativeRegistry(connections.gateway);
  }
  private context(t: Tenant, id: string) {
    return {
      workspaceId: t.workspaceId,
      reviewId: id,
      userId: t.actor.userId,
      sessionId: t.actor.sessionId,
    };
  }
  private async active(actor: Actor) {
    if (!(await this.auth.actorActive(actor, true)))
      throw new ApplicationError("SESSION_EXPIRED");
  }
  async row(t: Tenant, id: string) {
    const r = (
      await t.client.query<Destination>(
        "SELECT * FROM gaia_business.native_destinations WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!r) throw new ApplicationError("NOT_FOUND");
    return r;
  }
  async resources(
    actor: Actor,
    workspace: string,
    body: {
      integrationId: string;
      accountId: string;
      format: string;
      kind: string;
      query: string | null;
    }
  ) {
    await this.active(actor);
    const snapshot = await this.store.run(
      actor,
      workspace,
      "editor",
      async t => {
        const c = await this.connections.row(t, body.integrationId);
        if (
          c.status !== "connected" ||
          !c.credential_version ||
          !c.accounts.some(a => a.id === body.accountId)
        )
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        this.registry.get(c.provider, body.format, "publish");
        return { c, secret: await this.connections.secret(t, c.id) };
      }
    );
    const result = await discoverNativeResources(
      this.connections.gateway,
      snapshot.secret,
      body.accountId,
      body.kind,
      body.query
    );
    await this.active(actor);
    return this.store.run(actor, workspace, "editor", async t => {
      const current = await this.connections.row(t, body.integrationId);
      if (
        current.version !== snapshot.c.version ||
        current.credential_version !== snapshot.c.credential_version ||
        current.status !== "connected"
      )
        throw new ApplicationError("CONFLICT");
      await this.workspaces.audit.append(
        t,
        "native.resources.read",
        current.id,
        {
          kind: body.kind,
          count: result.items.length,
          truncated: result.truncated,
        }
      );
      return result;
    });
  }
  async create(
    t: Tenant,
    body: { integrationId: string; draft: unknown },
    key: string
  ) {
    await this.active(t.actor);
    await requireBillingAccess(t);
    return this.workspaces.mutation(t, "native.create", key, body, async () => {
      const v = body.draft as { provider?: string; format?: string };
      const publisher = this.registry.get(
          v?.provider ?? "",
          v?.format ?? "",
          "publish"
        ),
        draft = publisher.validate(body.draft);
      const connection = await this.connections.row(t, body.integrationId);
      if (
        connection.provider !== draft.provider ||
        connection.status !== "connected" ||
        !connection.credential_version ||
        !connection.accounts.some(
          a => a.id === draft.accountId && a.currency === draft.currency
        )
      )
        throw new ApplicationError("RESOURCE_NOT_VERIFIED");
      integerMoney(draft.dailyBudgetMinor);
      integerMoney(draft.reservedBudgetMinor ?? draft.dailyBudgetMinor);
      if (
        BigInt(draft.reservedBudgetMinor ?? draft.dailyBudgetMinor) <
        BigInt(draft.dailyBudgetMinor)
      )
        throw new ApplicationError("INVALID_INPUT");
      const id = randomUUID(),
        r = (
          await t.client.query<Destination>(
            "INSERT INTO gaia_business.native_destinations(workspace_id,id,integration_id,provider,realm,account_id,name,currency,draft,nominal_minor,reserved_budget_minor) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *",
            [
              t.workspaceId,
              id,
              connection.id,
              draft.provider,
              draft.provider === "amazon_ads"
                ? String(connection.settings.region ?? "na")
                : "global",
              draft.accountId,
              draft.name,
              draft.currency,
              draft,
              draft.dailyBudgetMinor,
              draft.reservedBudgetMinor ?? draft.dailyBudgetMinor,
            ]
          )
        ).rows[0]!;
      await this.workspaces.audit.append(t, "native.created", id, {
        provider: draft.provider,
      });
      return dto(r);
    });
  }
  async job(t: Tenant, id: string) {
    const r = (
      await t.client.query<Job>(
        "SELECT * FROM gaia_business.native_jobs WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!r) throw new ApplicationError("NOT_FOUND");
    const steps = (
      await t.client.query<{
        key: string;
        state: string;
        receipt: NativeReceipt | null;
      }>(
        "SELECT key,state,receipt FROM gaia_business.native_steps WHERE workspace_id=$1 AND job_id=$2 ORDER BY created_at,key",
        [t.workspaceId, id]
      )
    ).rows;
    return {
      id: r.id,
      destinationId: r.destination_id,
      action: r.action,
      state: r.state,
      code: r.code,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
      steps,
      reportRequested:
        r.action === "sync_metrics" &&
        steps.some(s => s.receipt?.kind === "report"),
      nextAttemptAt:
        r.state === "queued" && r.report_deadline_at
          ? r.available_at.toISOString()
          : null,
    };
  }
  async list(t: Tenant) {
    const rows = (
      await t.client.query<Destination>(
        "SELECT * FROM gaia_business.native_destinations WHERE workspace_id=$1 ORDER BY created_at DESC,id LIMIT 100",
        [t.workspaceId]
      )
    ).rows;
    const ids = (
      await t.client.query<{ id: string }>(
        "SELECT id FROM gaia_business.native_jobs WHERE workspace_id=$1 ORDER BY created_at DESC,id LIMIT 100",
        [t.workspaceId]
      )
    ).rows;
    const jobs = [];
    for (const r of ids) jobs.push(await this.job(t, r.id));
    const observations = (
      await t.client.query<{
        id: string;
        destination_id: string;
        kind: string;
        context: Record<string, unknown>;
        observation: Record<string, unknown>;
        collected_at: Date;
      }>(
        "SELECT * FROM gaia_business.native_observations WHERE workspace_id=$1 ORDER BY collected_at DESC,id LIMIT 100",
        [t.workspaceId]
      )
    ).rows.map(o => ({
      id: o.id,
      destinationId: o.destination_id,
      kind: o.kind,
      context: o.context,
      observation: o.observation,
      collectedAt: o.collected_at.toISOString(),
    }));
    return {
      items: rows.map(dto),
      jobs,
      catalog: this.registry.catalog(),
      observations,
    };
  }
  private async check(
    t: Tenant,
    d: Destination,
    p: Payload,
    reportPoll = false
  ) {
    await this.active(t.actor);
    if (
      p.action === "publish" ||
      p.action === "resume" ||
      (p.action === "change_budget" &&
        BigInt(p.budgetMinor ?? p.draft.dailyBudgetMinor) >
          BigInt(d.nominal_minor))
    )
      await requireBillingAccess(t);
    const c = await this.connections.row(t, d.integration_id),
      policy = await this.policies.get(t);
    if (
      d.version !== p.version ||
      policy.version !== p.policyVersion ||
      c.version !== p.integrationVersion ||
      c.credential_version !== p.credentialVersion ||
      c.status !== "connected" ||
      c.provider !== d.provider ||
      !c.accounts.some(a => a.id === d.account_id && a.currency === d.currency)
    )
      throw new ApplicationError("CONFLICT");
    if (
      Date.parse(p.expiresAt) <= Date.now() &&
      !(reportPoll && p.action === "sync_metrics")
    )
      throw new ApplicationError("APPROVAL_EXPIRED");
    if (p.action === "pause" || p.action === "sync_metrics") return;
    if (
      policy.killSwitch ||
      policy.globalKillSwitch ||
      policy.currency !== d.currency
    )
      throw new ApplicationError("POLICY_BLOCKED");
    const own = (
      await t.client.query<{ amount: string }>(
        "SELECT amount::text FROM gaia_business.native_exposure WHERE workspace_id=$1 AND plan_id=$2",
        [t.workspaceId, d.id]
      )
    ).rows[0];
    const desired = integerMoney(
        p.draft.reservedBudgetMinor ?? p.draft.dailyBudgetMinor
      ),
      reserve =
        BigInt(own?.amount ?? "0") > desired ? BigInt(own!.amount) : desired;
    if (reserve === 0n || reserve > integerMoney(policy.campaignDailyCapMinor))
      throw new ApplicationError("POLICY_BLOCKED");
    const exposure = await financialExposure(t);
    if (
      exposure.some(x => x.currency !== d.currency) ||
      exposure
        .filter(x => x.plan_id !== d.id)
        .reduce((n, x) => n + BigInt(x.amount), 0n) +
        reserve >
        integerMoney(policy.workspaceDailyCapMinor)
    )
      throw new ApplicationError("POLICY_BLOCKED");
    const cap = (policy.accountDailyCaps ?? []).find(
      c =>
        c.provider === d.provider &&
        c.accountId === d.account_id &&
        c.currency === d.currency
    );
    if (!cap) throw new ApplicationError("ACCOUNT_LIMIT_REQUIRED");
    const all = await accountExposure(t, d.id),
      used = all.find(
        a =>
          a.provider === d.provider &&
          a.account_id === d.account_id &&
          a.currency === d.currency
      );
    if (BigInt(used?.amount ?? "0") + reserve > integerMoney(cap.dailyCapMinor))
      throw new ApplicationError("POLICY_BLOCKED");
  }
  async review(
    actor: Actor,
    workspace: string,
    id: string,
    body: NativeActionRequest
  ) {
    await this.active(actor);
    const snapshot = await this.store.run(
      actor,
      workspace,
      "editor",
      async t => {
        const d = await this.row(t, id),
          c = await this.connections.row(t, d.integration_id),
          policy = await this.policies.get(t);
        if (d.version !== body.version) throw new ApplicationError("CONFLICT");
        this.registry.get(d.provider, d.draft.format, body.action);
        if (
          body.action === "publish"
            ? d.publication !== null ||
              !!(
                await t.client.query(
                  "SELECT 1 FROM gaia_business.native_steps s JOIN gaia_business.native_jobs j ON j.workspace_id=s.workspace_id AND j.id=s.job_id WHERE j.workspace_id=$1 AND j.destination_id=$2 AND j.action='publish' LIMIT 1",
                  [workspace, id]
                )
              ).rowCount
            : !d.publication
        )
          throw new ApplicationError("ACTION_NOT_ALLOWED");
        if (
          body.action === "change_budget"
            ? !body.budgetMinor
            : body.budgetMinor !== null
        )
          throw new ApplicationError("INVALID_INPUT");
        if (body.action === "sync_metrics") {
          if (!body.from || !body.to)
            throw new ApplicationError("INVALID_INPUT");
          dateRange(body.from, body.to, 90);
          this.registry
            .get(d.provider, d.draft.format, body.action)
            .validateReportWindow?.(body.from, body.to);
        } else if (body.from || body.to)
          throw new ApplicationError("INVALID_INPUT");
        return { d, c, policy, secret: await this.connections.secret(t, c.id) };
      }
    );
    const publisher = this.registry.get(
        snapshot.d.provider,
        snapshot.d.draft.format,
        body.action
      ),
      draft = structuredClone(snapshot.d.draft);
    if (body.action === "change_budget") integerMoney(body.budgetMinor!);
    const account = await publisher.preflight(
      snapshot.secret,
      draft,
      body.action
    );
    if (
      account.id !== draft.accountId ||
      account.currency !== draft.currency ||
      !account.timeZone
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return this.store.run(actor, workspace, "editor", async t => {
      const d = await this.row(t, id),
        idReview = randomUUID(),
        confirmation = "CONFIRMAR " + randomBytes(24).toString("base64url"),
        expiresAt = new Date(Date.now() + 10 * 60000).toISOString();
      const p: Payload = {
        draft,
        publication: d.publication,
        account,
        version: snapshot.d.version,
        integrationVersion: snapshot.c.version,
        credentialVersion: snapshot.c.credential_version!,
        policyVersion: snapshot.policy.version,
        expiresAt,
        action: body.action,
        budgetMinor: body.budgetMinor,
        from: body.from,
        to: body.to,
      };
      // Budget controls reserve the larger amount conservatively until observed.
      if (body.action === "change_budget") {
        const configuration = { ...p.draft.configuration };
        if (
          ["pinterest_ads", "spotify_ads", "snapchat_ads"].includes(d.provider)
        )
          configuration.dailyBudgetMicros = (
            BigInt(body.budgetMinor!) * 10000n
          ).toString();
        else if (
          ["microsoft_ads", "linkedin_ads", "tiktok_ads"].includes(d.provider)
        )
          configuration.dailyBudgetMinor = body.budgetMinor!;
        else if (d.provider === "amazon_ads")
          configuration.dailyBudget =
            d.currency === "JPY"
              ? body.budgetMinor!
              : (BigInt(body.budgetMinor!) / 100n).toString() +
                "." +
                (BigInt(body.budgetMinor!) % 100n).toString().padStart(2, "0");
        else throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
        p.draft = publisher.validate({
          provider: d.provider,
          format: d.draft.format,
          accountId: d.account_id,
          name: d.name,
          currency: d.currency,
          configuration,
        });
      }
      await this.check(t, d, p);
      await t.client.query(
        "INSERT INTO gaia_business.native_reviews(workspace_id,id,destination_id,actor_id,session_id,envelope,confirmation_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
        [
          workspace,
          idReview,
          id,
          actor.userId,
          actor.sessionId,
          this.vault.seal(
            "native-review",
            this.context(t, idReview),
            JSON.stringify(p)
          ),
          this.vault.hash("native-confirmation", confirmation),
          expiresAt,
        ]
      );
      await this.workspaces.audit.append(t, "native.reviewed", id, {
        action: body.action,
        approvalId: idReview,
      });
      return {
        approvalId: idReview,
        confirmation,
        expiresAt,
        account,
        summary:
          body.action === "sync_metrics"
            ? `Coletar métricas de ${d.name}; ${d.provider}; conta ${d.account_id}; janela ${body.from} a ${body.to}; ${d.currency}. Fuso do relatório: ${publisher.reportingTimeZone ?? "não confirmado"}. A revisão autoriza solicitar e acompanhar o relatório; o processamento pode levar tempo.`
            : `${body.action}: ${d.name}; ${d.provider}; conta ${d.account_id}; ${d.currency}; orçamento nominal ${p.draft.dailyBudgetMinor} unidades menores. Publicação inicialmente pausada; retomar pode gerar cobrança. Reserva conservadora ${p.draft.reservedBudgetMinor ?? p.draft.dailyBudgetMinor}.`,
      };
    });
  }
  async approve(
    t: Tenant,
    id: string,
    body: { approvalId: string; confirmation: string },
    key: string
  ) {
    await this.active(t.actor);
    return this.workspaces.mutation(
      t,
      "native.approve:" + id,
      key,
      body,
      async () => {
        const r = (
          await t.client.query<{
            id: string;
            actor_id: string;
            session_id: string;
            confirmation_hash: string;
            envelope: Envelope;
          }>(
            "SELECT * FROM gaia_business.native_reviews WHERE workspace_id=$1 AND id=$2 AND destination_id=$3 AND consumed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE",
            [t.workspaceId, body.approvalId, id]
          )
        ).rows[0];
        if (
          !r ||
          r.actor_id !== t.actor.userId ||
          r.session_id !== t.actor.sessionId ||
          r.confirmation_hash !==
            this.vault.hash("native-confirmation", body.confirmation)
        )
          throw new ApplicationError("APPROVAL_EXPIRED");
        const payload = JSON.parse(
            this.vault.open("native-review", this.context(t, r.id), r.envelope)
          ) as Payload,
          d = await this.row(t, id);
        await this.check(t, d, payload);
        this.registry.get(d.provider, d.draft.format, payload.action);
        await t.client.query(
          "UPDATE gaia_business.native_reviews SET consumed_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, r.id]
        );
        const jobId = randomUUID();
        await t.client.query(
          "INSERT INTO gaia_business.native_jobs(workspace_id,id,destination_id,review_id,actor_id,session_id,action,payload,reservation_minor) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
          [
            t.workspaceId,
            jobId,
            id,
            r.id,
            t.actor.userId,
            t.actor.sessionId,
            payload.action,
            payload,
            ["publish", "resume", "change_budget"].includes(payload.action)
              ? BigInt(d.reserved_budget_minor) >
                BigInt(
                  payload.draft.reservedBudgetMinor ??
                    payload.draft.dailyBudgetMinor
                )
                ? d.reserved_budget_minor
                : (payload.draft.reservedBudgetMinor ??
                  payload.draft.dailyBudgetMinor)
              : "0",
          ]
        );
        await this.workspaces.audit.append(t, "native.enqueued", id, {
          jobId,
          action: payload.action,
        });
        return this.job(t, jobId);
      }
    );
  }
  async cancel(t: Tenant, id: string, key: string) {
    return this.workspaces.mutation(
      t,
      "native.cancel",
      key,
      { id },
      async () => {
        await this.active(t.actor);
        const j = (
          await t.client.query<Job>(
            "SELECT * FROM gaia_business.native_jobs WHERE workspace_id=$1 AND id=$2 FOR UPDATE",
            [t.workspaceId, id]
          )
        ).rows[0];
        if (!j) throw new ApplicationError("NOT_FOUND");
        if (j.state === "cancelled") return this.job(t, id);
        const report = j.action === "sync_metrics";
        if (j.state !== "queued" && !(report && j.state === "uncertain"))
          throw new ApplicationError("JOB_ALREADY_STARTED");
        if (
          !report &&
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.native_steps WHERE workspace_id=$1 AND job_id=$2 LIMIT 1",
              [t.workspaceId, id]
            )
          ).rowCount
        )
          throw new ApplicationError("JOB_ALREADY_STARTED");
        await t.client.query(
          "UPDATE gaia_business.native_jobs SET state='cancelled',code=CASE WHEN action='sync_metrics' THEN NULL ELSE 'CANCELLED_BEFORE_SEND' END,updated_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, id]
        );
        await this.workspaces.audit.append(
          t,
          "native.cancelled",
          j.destination_id,
          { jobId: id }
        );
        return this.job(t, id);
      }
    );
  }
  private async fenced(t: Tenant, j: Job) {
    if (
      !(
        await t.client.query(
          "SELECT 1 FROM gaia_business.native_jobs WHERE workspace_id=$1 AND id=$2 AND state='running' AND lease_token=$3 AND lease_until>clock_timestamp() FOR UPDATE",
          [j.workspace_id, j.id, j.lease_token]
        )
      ).rowCount
    )
      throw new ApplicationError("CONFLICT");
  }
  private async process(j: Job) {
    const actor = { userId: j.actor_id, sessionId: j.session_id },
      run = <T>(fn: (t: Tenant) => Promise<T>) =>
        this.store.run(actor, j.workspace_id, "editor", fn);
    const reportKnown = async (t: Tenant) =>
      j.action === "sync_metrics" &&
      !!(
        await t.client.query(
          "SELECT 1 FROM gaia_business.native_steps WHERE workspace_id=$1 AND job_id=$2 AND state='confirmed' AND receipt->>'kind'='report' LIMIT 1",
          [j.workspace_id, j.id]
        )
      ).rowCount;
    const prepare = () =>
      run(async t => {
        await this.fenced(t, j);
        const d = await this.row(t, j.destination_id);
        await this.check(t, d, j.payload, await reportKnown(t));
        return {
          d,
          secret: await this.connections.secret(t, d.integration_id),
        };
      });
    const snapshot = await prepare(),
      publisher = this.registry.get(
        snapshot.d.provider,
        snapshot.d.draft.format,
        j.action
      ),
      p = j.payload,
      account = await publisher.preflight(snapshot.secret, p.draft, j.action);
    if (
      account.id !== p.account.id ||
      account.currency !== p.account.currency ||
      account.timeZone !== p.account.timeZone
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    await prepare();
    const send: NativeSend = async (
      intent: NativeIntent,
      dispatch: (
        acknowledge?: (receipt: NativeReceipt) => Promise<void>
      ) => Promise<NativeReceipt>
    ) => {
      if (!/^[A-Za-z0-9:_-]{1,200}$/.test(intent.key))
        throw new ApplicationError("INVALID_INPUT");
      const hash = this.vault.hash("native-intent", {
        provider: snapshot.d.provider,
        realm: snapshot.d.realm,
        account: p.account,
        credentialVersion: p.credentialVersion,
        version: p.version,
        job: j.id,
        ...intent,
      });
      const replay = await run(async t => {
        await this.fenced(t, j);
        const d = await this.row(t, j.destination_id);
        const prior = (
          await t.client.query<{
            request_hash: string;
            state: string;
            receipt: NativeReceipt | null;
          }>(
            "SELECT request_hash,state,receipt FROM gaia_business.native_steps WHERE workspace_id=$1 AND job_id=$2 AND key=$3",
            [j.workspace_id, j.id, intent.key]
          )
        ).rows[0];
        await this.check(t, d, p, await reportKnown(t));
        if (prior) {
          if (
            j.action === "sync_metrics" &&
            prior.request_hash === hash &&
            prior.state === "confirmed" &&
            prior.receipt?.kind === "report"
          )
            return prior.receipt;
          throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
        }
        // An expired confirmation can only poll a recorded ticket, never submit a new request.
        await this.check(t, d, p);
        await t.client.query(
          "INSERT INTO gaia_business.native_steps(workspace_id,job_id,key,request_hash,intent,state) VALUES($1,$2,$3,$4,$5,'sending')",
          [j.workspace_id, j.id, intent.key, hash, intent.request]
        );
        return null;
      });
      if (replay) return replay;
      let acknowledged: NativeReceipt | undefined;
      const persist = async (receipt: NativeReceipt) => {
        if (
          typeof receipt.externalId !== "string" ||
          !receipt.externalId ||
          receipt.externalId.length > 500 ||
          typeof receipt.kind !== "string" ||
          !receipt.kind ||
          receipt.kind.length > 100
        )
          throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
        if (acknowledged) {
          if (
            receipt.externalId !== acknowledged.externalId ||
            receipt.kind !== acknowledged.kind ||
            receipt.parentId !== acknowledged.parentId
          )
            throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
          return;
        }
        // Persist the provider ACK before any subsequent verification read.
        // This privileged append survives revoked sessions and expired leases.
        await this.authPool.query(
          "SELECT gaia_business.native_receipt($1,$2,$3,$4,$5,$6)",
          [j.workspace_id, j.id, intent.key, hash, receipt, j.lease_token]
        );
        acknowledged = receipt;
        await prepare();
      };
      const receipt = await dispatch(persist);
      await persist(receipt);
      await prepare();
      return receipt;
    };
    let publication = p.publication;
    if (j.action === "publish")
      publication = await publisher.publish(snapshot.secret, p.draft, send);
    else if (j.action !== "sync_metrics")
      await publisher.control(
        snapshot.secret,
        p.draft,
        publication!,
        j.action,
        p.budgetMinor,
        send
      );
    let observation: NativeMetrics | NativeObservation;
    let reportId: string | null = null;
    if (
      j.action === "sync_metrics" &&
      publisher.requestReport &&
      publisher.collectReport
    ) {
      const deadline =
        j.report_deadline_at ??
        new Date(j.created_at.getTime() + 24 * 60 * 60000);
      if (deadline.getTime() <= Date.now() || j.report_polls >= 2880)
        throw new ApplicationError("PROVIDER_UNAVAILABLE");
      await run(async t => {
        await this.fenced(t, j);
        await this.check(
          t,
          await this.row(t, j.destination_id),
          p,
          await reportKnown(t)
        );
        await t.client.query(
          "UPDATE gaia_business.native_jobs SET report_deadline_at=$3 WHERE workspace_id=$1 AND id=$2",
          [j.workspace_id, j.id, deadline]
        );
      });
      // A deployed adapter may change its request hash/schema. A recorded report
      // ticket still belongs to this job: never submit a replacement implicitly.
      const recorded = await run(async t => {
        await this.fenced(t, j);
        const receipts = (
          await t.client.query<{ receipt: NativeReceipt }>(
            "SELECT receipt FROM gaia_business.native_steps WHERE workspace_id=$1 AND job_id=$2 AND state='confirmed' AND receipt->>'kind'='report' LIMIT 2",
            [j.workspace_id, j.id]
          )
        ).rows;
        if (receipts.length > 1)
          throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
        return receipts[0]?.receipt;
      });
      const ticket =
        recorded ??
        (await publisher.requestReport(
          snapshot.secret,
          p.draft,
          publication!,
          p.from!,
          p.to!,
          send
        ));
      reportId = ticket.externalId;
      await prepare();
      const defer = async (failed: boolean, retryAfterSeconds = 0) =>
        run(async t => {
          await this.fenced(t, j);
          await this.check(
            t,
            await this.row(t, j.destination_id),
            p,
            await reportKnown(t)
          );
          const delay = Math.max(
            Math.min(300, 30 * 2 ** Math.min(j.report_polls, 4)),
            retryAfterSeconds
          );
          if (Date.now() + delay * 1000 >= deadline.getTime())
            throw new ApplicationError("PROVIDER_UNAVAILABLE");
          await t.client.query(
            "UPDATE gaia_business.native_jobs SET state='queued',code='REPORT_PENDING',available_at=clock_timestamp()+$3*interval '1 second',report_polls=report_polls+1,report_failures=$4,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
            [j.workspace_id, j.id, delay, failed ? j.report_failures + 1 : 0]
          );
        });
      try {
        const result = await publisher.collectReport(
          snapshot.secret,
          p.draft,
          publication!,
          ticket,
          p.from!,
          p.to!,
          account
        );
        if (result.state === "pending") {
          await defer(false);
          return;
        }
        observation = result.metrics;
      } catch (error) {
        if (
          error instanceof ApplicationError &&
          [
            "PROVIDER_UNAVAILABLE",
            "PROVIDER_RATE_LIMITED",
            "RATE_LIMITED",
          ].includes(error.code) &&
          j.report_failures < 5
        ) {
          await defer(true, error.retryAfterSeconds ?? 0);
          return;
        }
        throw error;
      }
    } else
      observation =
        j.action === "sync_metrics"
          ? await publisher.metrics(
              snapshot.secret,
              p.draft,
              publication!,
              p.from!,
              p.to!
            )
          : await publisher.observe(snapshot.secret, p.draft, publication!);
    await run(async t => {
      await this.fenced(t, j);
      const d = await this.row(t, j.destination_id);
      await this.check(t, d, p, await reportKnown(t));
      await t.client.query(
        "INSERT INTO gaia_business.native_observations(workspace_id,id,job_id,destination_id,kind,provider,account_id,context,observation) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [
          j.workspace_id,
          randomUUID(),
          j.id,
          j.destination_id,
          j.action === "sync_metrics" ? "metrics" : "configuration",
          d.provider,
          d.account_id,
          {
            account,
            from: p.from,
            to: p.to,
            credentialVersion: p.credentialVersion,
            reportId,
            collectionStartedAt: j.created_at.toISOString(),
          },
          observation,
        ]
      );
      if (j.action !== "sync_metrics") {
        const state = (observation as { configuration: string }).configuration;
        const expected =
          j.action === "pause" || j.action === "publish"
            ? "paused"
            : j.action === "resume"
              ? "active"
              : null;
        if (expected && state !== expected)
          throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
        // Retain the original native configuration; nominal controls are stored separately.
        if (
          j.action === "change_budget" &&
          (observation as { dailyBudgetMinor: string | null })
            .dailyBudgetMinor !== p.draft.dailyBudgetMinor
        )
          throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
        await t.client.query(
          "UPDATE gaia_business.native_destinations SET publication=$3,configuration=$4,nominal_minor=$5,reserved_budget_minor=$6,draft=$7,version=version+1,observed_at=clock_timestamp(),updated_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
          [
            j.workspace_id,
            d.id,
            publication,
            state,
            p.draft.dailyBudgetMinor,
            p.draft.reservedBudgetMinor ?? p.draft.dailyBudgetMinor,
            p.draft,
          ]
        );
      }
      await t.client.query(
        "UPDATE gaia_business.native_jobs SET state='complete',code=NULL,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
        [j.workspace_id, j.id]
      );
      await this.workspaces.audit.append(t, "native.completed", d.id, {
        jobId: j.id,
        action: j.action,
      });
    });
  }
  async tick() {
    const j = (
      await this.authPool.query<Job>(
        "SELECT * FROM gaia_business.claim_native_job()"
      )
    ).rows[0];
    if (!j) return;
    try {
      await this.process(j);
    } catch (error) {
      const code =
        error instanceof ApplicationError
          ? j.action === "sync_metrics" && error.code === "RATE_LIMITED"
            ? "PROVIDER_UNAVAILABLE"
            : error.code
          : "REMOTE_OUTCOME_UNKNOWN";
      await this.authPool.query(
        "SELECT gaia_business.finish_native_failure($1,$2,$3,$4)",
        [j.workspace_id, j.id, j.lease_token, code]
      );
    }
  }
}
export class NativeWorker {
  private stopped = true;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private current: Promise<void> | undefined;
  constructor(private readonly execution: NativeExecution) {}
  start() {
    if (!this.stopped) return;
    this.stopped = false;
    const loop = () => {
      if (this.stopped) return;
      this.current = this.execution
        .tick()
        .catch(() => {})
        .finally(() => {
          if (!this.stopped) this.timer = setTimeout(loop, 1000);
        });
    };
    this.timer = setTimeout(loop, 1000);
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.current;
  }
}
