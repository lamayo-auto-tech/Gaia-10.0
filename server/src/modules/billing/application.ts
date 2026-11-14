import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import { StripeBillingGateway } from "../../adapters/providers/stripe-billing.js";
import {
  TenantStore,
  transaction,
  type Actor,
} from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
import { uuid } from "../auth/domain.js";
import {
  ACCESS_AMOUNT_MINOR,
  billingAccess,
  billingEventTypes,
  type BillingFinancialState,
  type BillingProjection,
  type StripeBillingConfig,
} from "./domain.js";

interface Account {
  workspace_id: string;
  mode: string;
  customer_id: string | null;
  customer_operation: string | null;
  checkout_operation: string | null;
  financial: BillingFinancialState | null;
  person_type: "individual" | "company";
  generation: string;
  lease_token: string | null;
  last_error: string | null;
}
interface Operation {
  id: string;
  state: "pending" | "sending" | "confirmed" | "uncertain" | "expired";
  stripe_id: string | null;
  body_hash: string;
  created_at: Date;
  lease_token: string | null;
  lease_until: Date | null;
  actor_id: string;
}
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const safeError = (e: unknown) =>
  e instanceof ApplicationError ? e.code : "BILLING_PROVIDER_UNAVAILABLE";
/** Durable financial state is private to the trusted web backend, with explicit tenant/owner admission. */
export class Billing {
  readonly gateway?: StripeBillingGateway;
  private readonly privateStore: TenantStore;
  private instance = "";
  private epoch = "";
  private timer?: NodeJS.Timeout;
  private pending?: Promise<void>;
  private stopping = false;
  constructor(
    private readonly pool: Pool,
    private readonly store: TenantStore,
    readonly config?: StripeBillingConfig,
    private readonly required = false,
    fetcher?: typeof fetch
  ) {
    this.privateStore = new TenantStore(pool);
    if (config) this.gateway = new StripeBillingGateway(config, fetcher);
  }
  async initialize() {
    await transaction(this.pool, async c => {
      const r = await c.query<{ instance_id: string; epoch: string }>(
        "UPDATE gaia_business.billing_installation SET mode=$1,price_id=$2,includes_advertising=$3,freshness_seconds=$4,epoch=gen_random_uuid() WHERE id=1 RETURNING instance_id,epoch",
        [
          this.config?.mode ?? (this.required ? "unconfigured" : "disabled"),
          this.config?.priceId ?? null,
          this.config?.accessIncludesAdvertising ?? true,
          this.config?.entitlementFreshSeconds ?? 300,
        ]
      );
      if (r.rowCount !== 1)
        throw new ApplicationError("DEPENDENCY_UNAVAILABLE");
      this.instance = r.rows[0]!.instance_id;
      this.epoch = r.rows[0]!.epoch;
      if (this.config)
        await c.query(
          "UPDATE gaia_business.billing_accounts SET needs_sync=true,generation=generation+1,next_sync_at=clock_timestamp(),lease_token=NULL,lease_until=NULL WHERE mode=$1",
          [this.config.mode]
        );
    });
  }
  private enabled() {
    if (!this.config || !this.gateway)
      throw new ApplicationError("BILLING_NOT_CONFIGURED");
    return { config: this.config, gateway: this.gateway };
  }
  private owner<T>(
    actor: Actor,
    workspace: string,
    fn: (client: PoolClient) => Promise<T>
  ) {
    return this.privateStore.run(actor, uuid(workspace), "owner", async t => {
      const active = (
        await t.client.query<{ active: boolean }>(
          "SELECT EXISTS(SELECT 1 FROM gaia_identity.sessions s JOIN gaia_identity.users u ON u.id=s.user_id WHERE s.id=$1 AND s.user_id=$2 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND u.disabled_at IS NULL) AS active",
          [actor.sessionId, actor.userId]
        )
      ).rows[0]?.active;
      if (!active) throw new ApplicationError("SESSION_EXPIRED");
      return fn(t.client);
    });
  }
  private async rate(actor: Actor, workspace: string) {
    const key = hash(["billing", actor.userId, workspace]);
    const r = await this.pool.query<{ attempts: number }>(
      "INSERT INTO gaia_identity.rate_limits(key_hash,attempts,reset_at) VALUES($1,1,clock_timestamp()+interval '1 minute') ON CONFLICT(key_hash) DO UPDATE SET attempts=CASE WHEN gaia_identity.rate_limits.reset_at<=clock_timestamp() THEN 1 ELSE gaia_identity.rate_limits.attempts+1 END,reset_at=CASE WHEN gaia_identity.rate_limits.reset_at<=clock_timestamp() THEN clock_timestamp()+interval '1 minute' ELSE gaia_identity.rate_limits.reset_at END RETURNING attempts",
      [key]
    );
    if (r.rows[0]!.attempts > 12)
      throw new ApplicationError("RATE_LIMITED", undefined, 60);
  }
  async snapshot(actor: Actor, workspace: string) {
    return this.store.run(actor, uuid(workspace), "read", async t => {
      const projection = (
          await t.client.query<{ p: BillingProjection }>(
            "SELECT gaia_business.billing_projection($1) AS p",
            [workspace]
          )
        ).rows[0]!.p,
        access = billingAccess(projection),
        f = projection.financial;
      return {
        mode: projection.mode,
        configured: Boolean(this.config),
        hasCustomer: Boolean(projection.hasCustomer),
        amountMinor: String(ACCESS_AMOUNT_MINOR),
        currency: "BRL" as const,
        interval: "month" as const,
        unit: "workspace" as const,
        includesAdvertising: true,
        status: f?.status ?? "none",
        reason: access.reason,
        paid: access.paid,
        publishingAllowed: access.publishing,
        periodEnd: f?.periodEnd ?? null,
        paidThrough: f?.paidThrough ?? null,
        cancelAtPeriodEnd: f?.cancelAtPeriodEnd ?? false,
        paymentState: f?.paymentState ?? "unverified",
        canManage: t.role === "owner",
        verifiedAt: projection.verifiedAt,
      };
    });
  }
  private async account(c: PoolClient, workspace: string): Promise<Account> {
    const { config } = this.enabled();
    await c.query(
      "INSERT INTO gaia_business.billing_accounts(workspace_id,mode) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [workspace, config.mode]
    );
    return (
      await c.query<Account>(
        "SELECT * FROM gaia_business.billing_accounts WHERE workspace_id=$1 AND mode=$2 FOR UPDATE",
        [workspace, config.mode]
      )
    ).rows[0]!;
  }
  private async begin(
    actor: Actor,
    workspace: string,
    kind: "customer" | "checkout",
    requestKey: string,
    customer: string | null
  ) {
    const { config } = this.enabled();
    return this.owner(actor, workspace, async c => {
      const a = await this.account(c, workspace),
        field =
          kind === "customer" ? "customer_operation" : "checkout_operation";
      const bodyHash = hash([
        kind,
        kind === "checkout" ? "hosted-brl-7990-v1" : "metadata-customer-v1",
        this.instance,
        workspace,
        customer,
        kind === "checkout"
          ? [config.priceId, config.publicOrigin, config.interval]
          : null,
      ]);
      let operationId = a[field];
      if (!operationId) {
        const existing = (
          await c.query<Operation>(
            "SELECT * FROM gaia_business.billing_operations WHERE workspace_id=$1 AND mode=$2 AND kind=$3 AND request_key=$4",
            [workspace, config.mode, kind, requestKey]
          )
        ).rows[0];
        if (existing?.state === "expired")
          throw new ApplicationError("CONFLICT");
        operationId = existing?.id ?? randomUUID();
        if (!existing)
          await c.query(
            "INSERT INTO gaia_business.billing_operations(workspace_id,mode,id,actor_id,kind,request_key,body_hash) VALUES($1,$2,$3,$4,$5,$6,$7)",
            [
              workspace,
              config.mode,
              operationId,
              actor.userId,
              kind,
              requestKey,
              bodyHash,
            ]
          );
        await c.query(
          "UPDATE gaia_business.billing_accounts SET " +
            field +
            "=$3 WHERE workspace_id=$1 AND mode=$2",
          [workspace, config.mode, operationId]
        );
      }
      const op = (
        await c.query<Operation>(
          "SELECT * FROM gaia_business.billing_operations WHERE workspace_id=$1 AND mode=$2 AND id=$3 FOR UPDATE",
          [workspace, config.mode, operationId]
        )
      ).rows[0]!;
      if (op.body_hash !== bodyHash || op.state === "expired")
        throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
      if (op.state === "confirmed" && op.stripe_id)
        return { ...op, sending: false };
      if (Date.now() - op.created_at.getTime() > 23 * 3600000)
        throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
      if (op.lease_until && op.lease_until.getTime() > Date.now())
        throw new ApplicationError("BILLING_SYNC_PENDING");
      const lease = randomUUID();
      await c.query(
        "UPDATE gaia_business.billing_operations SET state='sending',lease_token=$4,lease_until=clock_timestamp()+interval '60 seconds' WHERE workspace_id=$1 AND mode=$2 AND id=$3",
        [workspace, config.mode, operationId, lease]
      );
      return { ...op, lease_token: lease, sending: true };
    });
  }
  private async receipt(
    workspace: string,
    op: Operation,
    stripeId: string,
    customer = false
  ) {
    const { config } = this.enabled();
    await transaction(this.pool, async c => {
      const r = await c.query(
        "UPDATE gaia_business.billing_operations SET state='confirmed',stripe_id=$5,lease_token=NULL,lease_until=NULL WHERE workspace_id=$1 AND mode=$2 AND id=$3 AND lease_token=$4 AND (stripe_id IS NULL OR stripe_id=$5)",
        [workspace, config.mode, op.id, op.lease_token, stripeId]
      );
      if (r.rowCount !== 1)
        throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
      if (customer)
        await c.query(
          "UPDATE gaia_business.billing_accounts SET customer_id=$3,needs_sync=true,generation=generation+1,next_sync_at=clock_timestamp() WHERE workspace_id=$1 AND mode=$2 AND customer_operation=$4 AND (customer_id IS NULL OR customer_id=$3)",
          [workspace, config.mode, stripeId, op.id]
        );
      await c.query(
        "INSERT INTO gaia_business.billing_audit(workspace_id,id,mode,actor_id,event,reference_id,code) VALUES($1,$2,$3,$4,$5,$6,'confirmed')",
        [
          workspace,
          randomUUID(),
          config.mode,
          op.actor_id,
          customer ? "customer_bound" : "checkout_confirmed",
          op.id,
        ]
      );
    });
  }
  private async uncertain(workspace: string, op: Operation) {
    await this.pool.query(
      "UPDATE gaia_business.billing_operations SET state=CASE WHEN stripe_id IS NULL THEN 'uncertain' ELSE state END,lease_token=NULL,lease_until=NULL WHERE workspace_id=$1 AND mode=$2 AND id=$3 AND lease_token=$4",
      [workspace, this.config!.mode, op.id, op.lease_token]
    );
  }
  async checkout(actor: Actor, workspace: string, requestKey: string) {
    uuid(requestKey);
    await this.owner(actor, workspace, async () => {});
    const { config, gateway } = this.enabled();
    await this.rate(actor, workspace);
    await gateway.price();
    let customer = await this.owner(
      actor,
      workspace,
      async c => (await this.account(c, workspace)).customer_id
    );
    if (!customer) {
      const op = await this.begin(
        actor,
        workspace,
        "customer",
        requestKey,
        null
      );
      if (!op.sending && op.stripe_id) customer = op.stripe_id;
      else
        try {
          const existing = await gateway.existingCustomers(
            this.instance,
            workspace
          );
          if (
            existing.length > 1 ||
            (existing.length === 1 && existing[0]!.operation !== op.id)
          )
            throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
          customer =
            existing[0]?.id ??
            (await gateway.createCustomer(this.instance, workspace, op.id));
          await this.receipt(workspace, op, customer, true);
        } catch (e) {
          await this.uncertain(workspace, op);
          throw e;
        }
    }
    const previous = await this.owner(
      actor,
      workspace,
      async c => (await this.account(c, workspace)).financial
    );
    const current = await gateway.reconcile(
      customer!,
      this.instance,
      workspace,
      previous
    );
    if (current.conflict)
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    if (!["none", "canceled", "incomplete_expired"].includes(current.status))
      throw new ApplicationError("BILLING_SUBSCRIPTION_EXISTS");
    const op = await this.begin(
      actor,
      workspace,
      "checkout",
      requestKey,
      customer!
    );
    let sessionId = op.stripe_id;
    if (op.sending)
      try {
        const session = await gateway.createCheckout(
          customer!,
          this.instance,
          workspace,
          op.id
        );
        // Persist receipt before any follow-up network read can fail.
        sessionId = session.id;
        await this.receipt(workspace, op, sessionId);
      } catch (e) {
        await this.uncertain(workspace, op);
        throw e;
      }
    const session = await gateway.checkout(
      sessionId!,
      customer!,
      this.instance,
      workspace,
      op.id
    );
    if (session.status === "expired") {
      await this.owner(actor, workspace, async c => {
        await c.query(
          "UPDATE gaia_business.billing_operations SET state='expired' WHERE workspace_id=$1 AND mode=$2 AND id=$3",
          [workspace, config.mode, op.id]
        );
        await c.query(
          "UPDATE gaia_business.billing_accounts SET checkout_operation=NULL WHERE workspace_id=$1 AND mode=$2 AND checkout_operation=$3",
          [workspace, config.mode, op.id]
        );
      });
      throw new ApplicationError("BILLING_SYNC_PENDING");
    }
    if (!session.url) {
      await this.queueSync(workspace);
      throw new ApplicationError("BILLING_SYNC_PENDING");
    }
    await this.owner(actor, workspace, async () => {});
    return { url: session.url };
  }
  async portal(actor: Actor, workspace: string, requestKey: string) {
    uuid(requestKey);
    const customer = await this.owner(
      actor,
      workspace,
      async c => (await this.account(c, workspace)).customer_id
    );
    const { gateway } = this.enabled();
    if (!customer) throw new ApplicationError("BILLING_SYNC_PENDING");
    await this.rate(actor, workspace);
    await gateway.customer(customer, this.instance, workspace);
    const url = await gateway.portal(
      customer,
      hash([this.instance, workspace, requestKey, "portal"])
    );
    await this.owner(actor, workspace, async c => {
      await c.query(
        "INSERT INTO gaia_business.billing_audit(workspace_id,id,mode,actor_id,event,code) VALUES($1,$2,$3,$4,'portal_opened','confirmed')",
        [workspace, randomUUID(), this.config!.mode, actor.userId]
      );
    });
    return { url };
  }
  async invoices(actor: Actor, workspace: string) {
    const customer = await this.owner(
      actor,
      workspace,
      async c => (await this.account(c, workspace)).customer_id
    );
    const { gateway } = this.enabled();
    if (!customer) return { items: [], hasMore: false };
    await this.rate(actor, workspace);
    await gateway.customer(customer, this.instance, workspace);
    const result = await gateway.invoices(customer);
    await this.owner(actor, workspace, async () => {});
    return result;
  }
  async profile(
    actor: Actor,
    workspace: string,
    personType: "individual" | "company"
  ) {
    await this.owner(actor, workspace, async c => {
      await this.account(c, workspace);
      await c.query(
        "UPDATE gaia_business.billing_accounts SET person_type=$3 WHERE workspace_id=$1 AND mode=$2",
        [workspace, this.config!.mode, personType]
      );
      await c.query(
        "INSERT INTO gaia_business.billing_audit(workspace_id,id,mode,actor_id,event,code) VALUES($1,$2,$3,$4,'profile_changed',$5)",
        [workspace, randomUUID(), this.config!.mode, actor.userId, personType]
      );
    });
    return { personType, verified: false };
  }
  async getProfile(actor: Actor, workspace: string) {
    return this.owner(actor, workspace, async c => ({
      personType: (await this.account(c, workspace)).person_type,
      verified: false,
    }));
  }
  private async queueSync(workspace: string) {
    await this.pool.query(
      "UPDATE gaia_business.billing_accounts SET needs_sync=true,generation=generation+1,next_sync_at=clock_timestamp() WHERE workspace_id=$1 AND mode=$2",
      [workspace, this.config!.mode]
    );
  }
  async sync(actor: Actor, workspace: string) {
    await this.owner(actor, workspace, async c => {
      await this.account(c, workspace);
    });
    await this.rate(actor, workspace);
    await this.queueSync(workspace);
    return this.snapshot(actor, workspace);
  }
  async webhook(raw: Buffer, signature: string) {
    const { gateway, config } = this.enabled(),
      event = gateway.verifySignature(raw, signature);
    if (!billingEventTypes.has(event.type)) return { received: true };
    const object = event.data.object as unknown as Record<string, unknown>;
    const objectId = object.id,
      customer = typeof object.customer === "string" ? object.customer : null;
    if (
      typeof objectId !== "string" ||
      !/^[A-Za-z0-9_]{4,254}$/.test(objectId) ||
      !/^evt_[A-Za-z0-9]+$/.test(event.id)
    )
      throw new ApplicationError("BILLING_WEBHOOK_INVALID");
    const fingerprint = hash([event.type, objectId, customer, event.created]);
    await transaction(this.pool, async c => {
      const r = await c.query<{ fingerprint: string }>(
        "INSERT INTO gaia_business.billing_events(mode,id,type,object_id,customer_hint,fingerprint) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(mode,id) DO NOTHING RETURNING fingerprint",
        [config.mode, event.id, event.type, objectId, customer, fingerprint]
      );
      if (!r.rowCount) {
        const existing = (
          await c.query<{ fingerprint: string }>(
            "SELECT fingerprint FROM gaia_business.billing_events WHERE mode=$1 AND id=$2",
            [config.mode, event.id]
          )
        ).rows[0];
        if (existing?.fingerprint !== fingerprint)
          throw new ApplicationError("BILLING_WEBHOOK_INVALID");
        return;
      }
      // Mark known accounts stale before returning 200; event body can revoke pending writes, never grant access.
      if (customer)
        await c.query(
          "UPDATE gaia_business.billing_accounts SET needs_sync=true,generation=generation+1,next_sync_at=clock_timestamp() WHERE mode=$1 AND customer_id=$2",
          [config.mode, customer]
        );
    });
    return { received: true };
  }
  async processEvent() {
    const { config, gateway } = this.enabled(),
      lease = randomUUID();
    const e = (
      await this.pool.query<{
        id: string;
        type: string;
        object_id: string;
        customer_hint: string | null;
        attempts: number;
      }>(
        "WITH due AS(SELECT mode,id FROM gaia_business.billing_events WHERE mode=$1 AND state='pending' AND next_at<=clock_timestamp() AND (lease_until IS NULL OR lease_until<clock_timestamp()) ORDER BY received_at FOR UPDATE SKIP LOCKED LIMIT 1) UPDATE gaia_business.billing_events e SET lease_token=$2,lease_until=clock_timestamp()+interval '60 seconds' FROM due d WHERE e.mode=d.mode AND e.id=d.id RETURNING e.*",
        [config.mode, lease]
      )
    ).rows[0];
    if (!e) return false;
    try {
      const customer =
        e.customer_hint ?? (await gateway.eventCustomer(e.type, e.object_id));
      let account = customer
        ? (
            await this.pool.query<Account>(
              "SELECT * FROM gaia_business.billing_accounts WHERE mode=$1 AND customer_id=$2",
              [config.mode, customer]
            )
          ).rows[0]
        : undefined;
      if (!account && customer) {
        // Recover a lost createCustomer ACK only from official metadata matching our persisted intent.
        const identity = await gateway.customerIdentity(
          customer,
          this.instance
        );
        const a = identity
          ? (
              await this.pool.query<Account>(
                "SELECT * FROM gaia_business.billing_accounts WHERE mode=$1 AND workspace_id=$2 AND customer_id IS NULL AND customer_operation=$3",
                [config.mode, identity.workspace, identity.operation]
              )
            ).rows[0]
          : undefined;
        if (a) {
          await transaction(this.pool, async db => {
            const bound = await db.query(
              "UPDATE gaia_business.billing_accounts SET customer_id=$3 WHERE workspace_id=$1 AND mode=$2 AND customer_operation=$4 AND customer_id IS NULL",
              [a.workspace_id, config.mode, customer, a.customer_operation]
            );
            if (bound.rowCount !== 1)
              throw new ApplicationError("BILLING_SYNC_PENDING");
            await db.query(
              "UPDATE gaia_business.billing_operations SET state='confirmed',stripe_id=$4,lease_token=NULL,lease_until=NULL WHERE workspace_id=$1 AND mode=$2 AND id=$3 AND kind='customer' AND (stripe_id IS NULL OR stripe_id=$4)",
              [a.workspace_id, config.mode, a.customer_operation, customer]
            );
          });
          account = a;
        }
      }
      if (account) await this.queueSync(account.workspace_id);
      await this.pool.query(
        "UPDATE gaia_business.billing_events SET state=$4,lease_token=NULL,lease_until=NULL WHERE mode=$1 AND id=$2 AND lease_token=$3",
        [config.mode, e.id, lease, account ? "done" : "unmatched"]
      );
    } catch {
      await this.pool.query(
        "UPDATE gaia_business.billing_events SET attempts=attempts+1,next_at=clock_timestamp()+$4*interval '1 second',lease_token=NULL,lease_until=NULL WHERE mode=$1 AND id=$2 AND lease_token=$3",
        [
          config.mode,
          e.id,
          lease,
          Math.min(3600, 15 * 2 ** Math.min(e.attempts, 8)),
        ]
      );
    }
    return true;
  }
  async reconcileNext() {
    const { config, gateway } = this.enabled(),
      lease = randomUUID();
    const a = (
      await this.pool.query<Account & { attempts: number }>(
        "WITH due AS(SELECT workspace_id,mode FROM gaia_business.billing_accounts WHERE mode=$1 AND customer_id IS NOT NULL AND next_sync_at<=clock_timestamp() AND (lease_until IS NULL OR lease_until<clock_timestamp()) ORDER BY next_sync_at FOR UPDATE SKIP LOCKED LIMIT 1) UPDATE gaia_business.billing_accounts a SET lease_token=$2,lease_until=clock_timestamp()+interval '2 minutes' FROM due d WHERE a.workspace_id=d.workspace_id AND a.mode=d.mode RETURNING a.*",
        [config.mode, lease]
      )
    ).rows[0];
    if (!a) return false;
    try {
      const financial = await gateway.reconcile(
        a.customer_id!,
        this.instance,
        a.workspace_id,
        a.financial
      );
      await transaction(this.pool, async c => {
        const applied = await c.query(
          "UPDATE gaia_business.billing_accounts SET financial=$5,needs_sync=false,snapshot_epoch=$6,verified_at=clock_timestamp(),attempts=0,last_error=NULL,next_sync_at=clock_timestamp()+$7*interval '1 second',lease_token=NULL,lease_until=NULL WHERE workspace_id=$1 AND mode=$2 AND lease_token=$3 AND lease_until>clock_timestamp() AND generation=$4 AND EXISTS(SELECT 1 FROM gaia_business.billing_installation WHERE id=1 AND epoch=$6)",
          [
            a.workspace_id,
            config.mode,
            lease,
            a.generation,
            financial,
            this.epoch,
            Math.floor(config.entitlementFreshSeconds / 2),
          ]
        );
        if (
          applied.rowCount === 1 &&
          !isDeepStrictEqual(a.financial, financial)
        ) {
          const status = [
            "active",
            "none",
            "canceled",
            "incomplete_expired",
            "incomplete",
            "past_due",
            "unpaid",
            "paused",
            "trialing",
            "unrecognized_plan",
            "conflict",
          ].includes(financial.status)
            ? financial.status
            : "unrecognized";
          await c.query(
            "INSERT INTO gaia_business.billing_audit(workspace_id,id,mode,event,reference_id,code) VALUES($1,$2,$3,'access_reconciled',$4,$5)",
            [
              a.workspace_id,
              randomUUID(),
              config.mode,
              financial.subscriptionId,
              status + "_" + financial.paymentState,
            ]
          );
        }
      });
      // A notification received during reads invalidates the generation. Release only our own lease and retry current state.
      await this.pool.query(
        "UPDATE gaia_business.billing_accounts SET lease_token=NULL,lease_until=NULL WHERE workspace_id=$1 AND mode=$2 AND lease_token=$3",
        [a.workspace_id, config.mode, lease]
      );
    } catch (error) {
      await transaction(this.pool, async c => {
        const failed = await c.query(
          "UPDATE gaia_business.billing_accounts SET needs_sync=true,last_error=$4,attempts=attempts+1,next_sync_at=clock_timestamp()+$5*interval '1 second',lease_token=NULL,lease_until=NULL WHERE workspace_id=$1 AND mode=$2 AND lease_token=$3",
          [
            a.workspace_id,
            config.mode,
            lease,
            safeError(error),
            Math.min(300, 15 * 2 ** Math.min(a.attempts, 5)),
          ]
        );
        if (failed.rowCount === 1 && a.last_error !== safeError(error))
          await c.query(
            "INSERT INTO gaia_business.billing_audit(workspace_id,id,mode,event,code) VALUES($1,$2,$3,'sync_failed',$4)",
            [a.workspace_id, randomUUID(), config.mode, safeError(error)]
          );
      });
    }
    return true;
  }
  start() {
    if (!this.config || this.timer) return;
    this.stopping = false;
    this.timer = setInterval(() => {
      if (this.pending || this.stopping) return;
      this.pending = (async () => {
        await this.processEvent();
        await this.reconcileNext();
      })()
        .catch(() => {})
        .finally(() => {
          this.pending = undefined;
        });
    }, 1000);
    this.timer.unref();
  }
  async stop() {
    this.stopping = true;
    clearInterval(this.timer);
    this.timer = undefined;
    await this.pending;
  }
}
