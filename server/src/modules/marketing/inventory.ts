import type { Workspaces } from "../workspaces/application.js";
import { randomUUID } from "node:crypto";
import type pg from "pg";
import type {
  Actor,
  Tenant,
  TenantStore,
} from "../../adapters/postgres/transactions.js";
import {
  InventoryAdapter,
  inventoryAccountId,
} from "../../adapters/providers/inventory.js";
import type { InventoryProvider } from "../../adapters/providers/inventory.js";
import { ApplicationError } from "../../domain/errors.js";
import type { Integrations } from "../integrations/application.js";
import type { Authentication } from "../auth/application.js";
import { uuid } from "../auth/domain.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
type S = components["schemas"];
interface JobRow {
  workspace_id: string;
  id: string;
  account_id: string;
  integration_id: string;
  provider: InventoryProvider;
  credential_version: number;
  actor_id: string;
  session_id: string;
  state: S["InventoryJob"]["state"];
  code: string | null;
  cursor: string | null;
  seen_cursors: string[];
  pages: number;
  observed_count: number;
  recoveries: number;
  lease_token: string | null;
  lease_until: Date | null;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}
const jobDto = (r: JobRow): S["InventoryJob"] => ({
  id: r.id,
  accountId: r.account_id,
  integrationId: r.integration_id,
  provider: r.provider,
  state: r.state,
  code: r.code,
  pages: r.pages,
  observedCount: r.observed_count,
  scope:
    r.provider === "google_ads" ? "not_removed" : "provider_default_listing",
  complete: r.state === "complete",
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
  completedAt: r.completed_at?.toISOString() ?? null,
});
const readableScopes =
  "A listagem segue o escopo da API: campanhas não removidas no Google e listagem padrão Meta/Pinterest. Ausência não confirma exclusão; leitura não autoriza alterações.";
export class Inventory {
  readonly adapter: InventoryAdapter;
  constructor(
    private readonly workspaces: Workspaces,
    private readonly store: TenantStore,
    private readonly connections: Integrations,
    private readonly auth: Authentication,
    readonly authPool: pg.Pool
  ) {
    this.adapter = new InventoryAdapter(connections.gateway);
  }
  async enqueue(
    t: Tenant,
    input: S["InventorySyncRequest"],
    key: string
  ): Promise<S["InventoryJob"]> {
    if (!(await this.auth.actorActive(t.actor, true)))
      throw new ApplicationError("SESSION_EXPIRED");
    return this.workspaces.mutation(
      t,
      "inventory.sync",
      key,
      input,
      async () => {
        const integration = await this.connections.row(t, input.integrationId);
        const externalId = inventoryAccountId(
          integration.provider,
          input.accountId
        );
        if (
          integration.status !== "connected" ||
          !integration.credential_id ||
          !integration.credential_version
        )
          throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
        const verified = integration.accounts.find(a => a.id === externalId);
        if (!verified) throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        const account = (
          await t.client.query<{ id: string }>(
            `INSERT INTO gaia_business.ad_accounts(workspace_id,id,provider,realm,external_id,name) VALUES($1,$2,$3,'global',$4,$5)
    ON CONFLICT(workspace_id,provider,realm,external_id) DO UPDATE SET external_id=EXCLUDED.external_id RETURNING id`,
            [
              t.workspaceId,
              randomUUID(),
              integration.provider,
              externalId,
              verified.name,
            ]
          )
        ).rows[0]!;
        const active = (
          await t.client.query<JobRow>(
            "SELECT * FROM gaia_business.ad_inventory_jobs WHERE workspace_id=$1 AND account_id=$2 AND state IN ('queued','running') ORDER BY created_at,id LIMIT 1",
            [t.workspaceId, account.id]
          )
        ).rows[0];
        if (active) return jobDto(active);
        await t.client.query(
          `INSERT INTO gaia_business.ad_account_grants(workspace_id,account_id,integration_id,provider,credential_version) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(workspace_id,account_id,integration_id) DO UPDATE SET credential_version=EXCLUDED.credential_version,checked_at=NULL`,
          [
            t.workspaceId,
            account.id,
            integration.id,
            integration.provider,
            integration.credential_version,
          ]
        );
        const r = (
          await t.client.query<JobRow>(
            `INSERT INTO gaia_business.ad_inventory_jobs(workspace_id,id,account_id,integration_id,provider,credential_version,actor_id,session_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
            [
              t.workspaceId,
              randomUUID(),
              account.id,
              integration.id,
              integration.provider,
              integration.credential_version,
              t.actor.userId,
              t.actor.sessionId,
            ]
          )
        ).rows[0]!;
        await this.workspaces.audit.append(t, "inventory.requested", r.id, {
          provider: r.provider,
          accountId: account.id,
        });
        return jobDto(r);
      }
    );
  }
  async job(t: Tenant, id: string): Promise<S["InventoryJob"]> {
    const row = (
      await t.client.query<JobRow>(
        "SELECT * FROM gaia_business.ad_inventory_jobs WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!row) throw new ApplicationError("NOT_FOUND");
    return jobDto(row);
  }
  async list(
    t: Tenant,
    after?: string,
    accountId?: string
  ): Promise<S["InventorySnapshot"]> {
    if (after !== undefined) uuid(after);
    if (accountId !== undefined) uuid(accountId);
    const accounts = (
      await t.client.query<{
        id: string;
        provider: InventoryProvider;
        external_id: string;
        name: string;
        currency: string | null;
        time_zone: string | null;
        context_checked_at: Date | null;
        grants: number;
      }>(
        `SELECT a.*,(SELECT count(*)::int FROM gaia_business.ad_account_grants g JOIN gaia_business.integrations i ON i.workspace_id=g.workspace_id AND i.id=g.integration_id JOIN gaia_business.credentials c ON c.workspace_id=i.workspace_id AND c.id=i.credential_id WHERE g.workspace_id=a.workspace_id AND g.account_id=a.id AND i.status='connected' AND c.version=g.credential_version AND i.accounts @> jsonb_build_array(jsonb_build_object('id',a.external_id))) AS grants FROM gaia_business.ad_accounts a WHERE a.workspace_id=$1 ORDER BY a.created_at,a.id LIMIT 101`,
        [t.workspaceId]
      )
    ).rows;
    const rows = (
      await t.client.query<{
        id: string;
        account_id: string;
        external_id: string;
        name: string;
        configuration: S["InventoryCampaign"]["configuration"];
        native_status: string;
        last_observed_at: Date;
        source_job_id: string;
        source_state: JobRow["state"];
        linked_plan_ids: string[];
      }>(
        `SELECT c.*,j.state AS source_state,ARRAY(SELECT DISTINCT r.plan_id::text FROM gaia_business.remote_campaigns r JOIN gaia_business.ad_accounts a ON a.workspace_id=c.workspace_id AND a.id=c.account_id WHERE r.workspace_id=c.workspace_id AND r.provider=a.provider AND r.account_id=a.external_id AND r.external_id=c.external_id ORDER BY r.plan_id::text) AS linked_plan_ids
   FROM gaia_business.ad_campaign_inventory c JOIN gaia_business.ad_inventory_jobs j ON j.workspace_id=c.workspace_id AND j.id=c.source_job_id
   WHERE c.workspace_id=$1 AND ($2::uuid IS NULL OR c.id>$2) AND ($3::uuid IS NULL OR c.account_id=$3) ORDER BY c.id LIMIT 101`,
        [t.workspaceId, after ?? null, accountId ?? null]
      )
    ).rows;
    const jobs = (
      await t.client.query<JobRow>(
        "SELECT * FROM gaia_business.ad_inventory_jobs WHERE workspace_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100",
        [t.workspaceId]
      )
    ).rows;
    return {
      generatedAt: new Date().toISOString(),
      accounts: accounts.slice(0, 100).map(a => ({
        id: a.id,
        provider: a.provider,
        externalId: a.external_id,
        name: a.name,
        currency: a.currency,
        timeZone: a.time_zone,
        lastCheckedAt: a.context_checked_at?.toISOString() ?? null,
        availableGrants: a.grants,
      })),
      accountsTruncated: accounts.length > 100,
      campaigns: rows.slice(0, 100).map(c => ({
        id: c.id,
        accountId: c.account_id,
        externalId: c.external_id,
        name: c.name,
        configuration: c.configuration,
        nativeStatus: c.native_status,
        lastObservedAt: c.last_observed_at.toISOString(),
        sourceJobId: c.source_job_id,
        sourceComplete: c.source_state === "complete",
        linkedPlanIds: c.linked_plan_ids,
        origin: c.linked_plan_ids.length
          ? "gaia_linked"
          : "external_discovered",
        control: "read_only",
      })),
      nextCursor: rows.length > 100 ? rows[99]!.id : null,
      jobs: jobs.map(jobDto),
      warnings: [
        readableScopes,
        "Valores financeiros e métricas de campanhas externas não são inferidos do inventário.",
        "Contas e operações recentes limitadas a 100 itens; campanhas paginadas por cursor.",
      ],
    };
  }
  private async fenced(t: Tenant, job: JobRow) {
    const row = (
      await t.client.query<JobRow>(
        "SELECT * FROM gaia_business.ad_inventory_jobs WHERE workspace_id=$1 AND id=$2 AND state='running' AND lease_token=$3 AND lease_until>clock_timestamp() FOR UPDATE",
        [t.workspaceId, job.id, job.lease_token]
      )
    ).rows[0];
    if (!row) throw new ApplicationError("CONFLICT");
    return row;
  }
  async process(job: JobRow) {
    const actor: Actor = { userId: job.actor_id, sessionId: job.session_id };
    if (!(await this.auth.actorActive(actor, true)))
      throw new ApplicationError("SESSION_EXPIRED");
    const context = await this.store.run(
      actor,
      job.workspace_id,
      "editor",
      async t => {
        const current = await this.fenced(t, job),
          integration = await this.connections.row(t, job.integration_id);
        if (
          integration.status !== "connected" ||
          !integration.credential_id ||
          integration.credential_version !== job.credential_version ||
          integration.provider !== job.provider
        )
          throw new ApplicationError("CONFLICT");
        const account = (
          await t.client.query<{
            external_id: string;
            currency: string | null;
            time_zone: string | null;
          }>(
            "SELECT external_id,currency,time_zone FROM gaia_business.ad_accounts WHERE workspace_id=$1 AND id=$2 AND provider=$3",
            [t.workspaceId, job.account_id, job.provider]
          )
        ).rows[0];
        if (
          !account ||
          !integration.accounts.some(a => a.id === account.external_id)
        )
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        return {
          current,
          account,
          secret: await this.connections.secret(t, integration.id),
        };
      }
    );
    const account = await this.adapter.account(
      context.secret,
      context.account.external_id
    );
    if (
      context.current.pages > 0 &&
      (account.currency !== context.account.currency ||
        account.timeZone !== context.account.time_zone)
    )
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    if (context.secret.provider !== job.provider)
      throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    if (!(await this.auth.actorActive(actor, true)))
      throw new ApplicationError("SESSION_EXPIRED");
    await this.store.run(actor, job.workspace_id, "editor", async t => {
      await this.fenced(t, job);
      const live = await this.connections.row(t, job.integration_id);
      if (
        live.status !== "connected" ||
        live.credential_version !== job.credential_version ||
        !live.accounts.some(a => a.id === context.account.external_id)
      )
        throw new ApplicationError("CONFLICT");
    });
    const page = await this.adapter.page(
      context.secret,
      context.account.external_id,
      context.current.cursor
    );
    if (!(await this.auth.actorActive(actor, true)))
      throw new ApplicationError("SESSION_EXPIRED");
    await this.store.run(actor, job.workspace_id, "editor", async t => {
      const current = await this.fenced(t, job),
        integration = await this.connections.row(t, job.integration_id);
      if (
        integration.status !== "connected" ||
        !integration.credential_id ||
        integration.credential_version !== job.credential_version
      )
        throw new ApplicationError("CONFLICT");
      if (
        page.nextCursor &&
        (current.seen_cursors.includes(page.nextCursor) ||
          page.nextCursor === current.cursor)
      )
        throw new ApplicationError("PROVIDER_UNAVAILABLE");
      await t.client.query(
        "UPDATE gaia_business.ad_accounts SET name=$3,currency=$4,time_zone=$5,context_checked_at=clock_timestamp(),updated_at=clock_timestamp() WHERE workspace_id=$1 AND id=$2",
        [
          t.workspaceId,
          job.account_id,
          account.name,
          account.currency,
          account.timeZone,
        ]
      );
      await t.client.query(
        "UPDATE gaia_business.ad_account_grants SET checked_at=clock_timestamp() WHERE workspace_id=$1 AND account_id=$2 AND integration_id=$3 AND credential_version=$4",
        [
          t.workspaceId,
          job.account_id,
          job.integration_id,
          job.credential_version,
        ]
      );
      for (const c of page.items)
        await t.client.query(
          `INSERT INTO gaia_business.ad_campaign_inventory(workspace_id,id,account_id,external_id,name,configuration,native_status,source_job_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(workspace_id,account_id,external_id) DO UPDATE SET name=EXCLUDED.name,configuration=EXCLUDED.configuration,native_status=EXCLUDED.native_status,source_job_id=EXCLUDED.source_job_id,last_observed_at=clock_timestamp()`,
          [
            t.workspaceId,
            randomUUID(),
            job.account_id,
            c.externalId,
            c.name,
            c.configuration,
            c.nativeStatus,
            job.id,
          ]
        );
      const count = (
        await t.client.query<{ n: number }>(
          "SELECT count(*)::int AS n FROM gaia_business.ad_campaign_inventory WHERE workspace_id=$1 AND source_job_id=$2",
          [t.workspaceId, job.id]
        )
      ).rows[0]!.n;
      const pages = current.pages + 1,
        state = page.nextCursor
          ? pages >= 50
            ? "limited"
            : "queued"
          : "complete";
      await t.client.query(
        `UPDATE gaia_business.ad_inventory_jobs SET state=$4,code=$5,cursor=$6,seen_cursors=$7,pages=$8,observed_count=$9,updated_at=clock_timestamp(),completed_at=CASE WHEN $4='queued' THEN NULL ELSE clock_timestamp() END,lease_token=NULL,lease_until=NULL WHERE workspace_id=$1 AND id=$2 AND lease_token=$3`,
        [
          t.workspaceId,
          job.id,
          job.lease_token,
          state,
          state === "limited" ? "INVENTORY_LIMIT_REACHED" : null,
          page.nextCursor,
          current.cursor
            ? [...current.seen_cursors, current.cursor]
            : current.seen_cursors,
          pages,
          count,
        ]
      );
    });
  }
  async tick() {
    const job = (
      await this.authPool.query<JobRow>(
        "SELECT * FROM gaia_business.claim_inventory_job()"
      )
    ).rows[0];
    if (!job) return;
    try {
      await this.process(job);
    } catch (error) {
      await this.authPool.query(
        "SELECT gaia_business.fail_inventory_job($1,$2,$3,$4)",
        [
          job.workspace_id,
          job.id,
          job.lease_token,
          error instanceof ApplicationError
            ? error.code
            : "PROVIDER_UNAVAILABLE",
        ]
      );
    }
  }
}
export class InventoryWorker {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopping = false;
  private active: Promise<void> | undefined;
  constructor(private readonly inventory: Inventory) {}
  start() {
    this.stopping = false;
    this.schedule();
  }
  private schedule() {
    if (this.stopping) return;
    this.timer = setTimeout(() => {
      this.active = this.inventory
        .tick()
        .catch(() => {})
        .finally(() => {
          this.active = undefined;
          this.schedule();
        });
    }, 1000);
    this.timer.unref();
  }
  async stop() {
    this.stopping = true;
    if (this.timer) clearTimeout(this.timer);
    await this.active;
  }
}
