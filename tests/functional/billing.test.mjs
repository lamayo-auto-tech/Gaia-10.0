import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { billingConfig, stripeFixture } from "./billing-fixture.mjs";
import { requireBillingAccess } from "../../server/dist/modules/billing/guard.js";
import { conforms } from "../../server/dist/http/contracts.js";
const fixture = async () => {
  const stripe = stripeFixture(),
    f = await commercialFixture(undefined, {
      config: billingConfig,
      required: true,
      fetcher: stripe.fetcher,
    });
  return { ...f, stripe };
};
const snapshot = f => f.product.billing.snapshot(f.actor, f.workspace);
const guard = f =>
  f.product.store.run(f.actor, f.workspace, "editor", requireBillingAccess);
const customer = async f =>
  (
    await f.admin.query(
      "SELECT customer_id FROM gaia_business.billing_accounts WHERE workspace_id=$1 AND mode=$2",
      [f.workspace, "test"]
    )
  ).rows[0]?.customer_id;
const sync = async f => {
  await f.product.billing.sync(f.actor, f.workspace);
  await f.product.billing.reconcileNext();
  return snapshot(f);
};
const event = async (f, type, object, id) => {
  const e = f.stripe.signed(type, object, id);
  await f.product.billing.webhook(e.raw, e.signature);
  await f.product.billing.processEvent();
  await f.product.billing.reconcileNext();
  return snapshot(f);
};

test(
  "web subscription is monthly7990, hosted/card-only, server-priced and remains unpaid on checkout return",
  { timeout: 90000 },
  async () => {
    const f = await fixture();
    try {
      const initial = await snapshot(f);
      assert.equal(initial.amountMinor, "7990");
      assert.equal(initial.interval, "month");
      assert(initial.includesAdvertising);
      assert(!initial.publishingAllowed);
      assert(conforms("BillingSnapshot", initial));
      await assert.rejects(guard(f), { code: "BILLING_SYNC_PENDING" });
      const key = randomUUID(),
        a = await f.product.billing.checkout(f.actor, f.workspace, key),
        b = await f.product.billing.checkout(
          f.actor,
          f.workspace,
          randomUUID()
        );
      assert.equal(a.url, b.url);
      assert(conforms("BillingLink", a));
      assert.equal(f.stripe.customers.size, 1);
      assert.equal(f.stripe.sessions.size, 1);
      assert(!(await snapshot(f)).paid);
      const write = f.stripe.calls.find(
        c => c.path === "/v1/checkout/sessions" && c.method === "POST"
      );
      assert.equal(
        write.body.get("line_items[0][price]"),
        billingConfig.priceId
      );
      assert.equal(write.body.get("line_items[0][quantity]"), "1");
      assert.equal(write.body.get("allowed_payment_method_types[0]"), "card");
      assert.equal(write.body.get("mode"), "subscription");
      assert(!write.body.has("amount"));
      assert(!write.body.has("email"));
      assert(!write.body.has("payment_method_types[0]"));
      assert.equal(
        write.body.get("success_url"),
        billingConfig.publicOrigin + "/?billing=success"
      );
      const c = await customer(f),
        sub = f.stripe.active(c);
      // No webhook has run. Success URL and a newly created remote subscription do not change persisted access.
      assert(!(await snapshot(f)).paid);
      const paid = await event(f, "invoice.paid", {
        id: "in_fixture",
        customer: c,
      });
      assert(paid.paid && paid.publishingAllowed);
      await guard(f);
      assert.equal(paid.status, "active");
      await assert.rejects(
        f.product.billing.checkout(f.actor, f.workspace, randomUUID()),
        { code: "BILLING_SUBSCRIPTION_EXISTS" }
      );
      assert.equal(f.stripe.sessions.size, 1);
      const portal = await f.product.billing.portal(
        f.actor,
        f.workspace,
        randomUUID()
      );
      assert(conforms("BillingLink", portal));
      const invoices = await f.product.billing.invoices(f.actor, f.workspace);
      assert(conforms("BillingInvoices", invoices));
      assert.equal(invoices.items[0].amountDueMinor, "7990");
      assert.deepEqual(
        await f.product.billing.profile(f.actor, f.workspace, "company"),
        { personType: "company", verified: false }
      );
      assert.deepEqual(
        await f.product.billing.getProfile(f.actor, f.workspace),
        { personType: "company", verified: false }
      );
      sub.cancel_at_period_end = true;
      assert((await sync(f)).paid);
      assert((await snapshot(f)).cancelAtPeriodEnd);
    } finally {
      await f.close();
    }
  }
);

test(
  "signed duplicate/out-of-order webhooks never roll back current subscription or grant a paid snapshot",
  { timeout: 90000 },
  async () => {
    const f = await fixture();
    try {
      await f.product.billing.checkout(f.actor, f.workspace, randomUUID());
      const c = await customer(f),
        sub = f.stripe.active(c),
        e = f.stripe.signed("invoice.paid", { id: "in_fixture", customer: c });
      await assert.rejects(f.product.billing.webhook(e.raw, "t=0,v1=bad"), {
        code: "BILLING_WEBHOOK_INVALID",
      });
      assert.equal(
        (
          await f.admin.query(
            "SELECT count(*)::int n FROM gaia_business.billing_events"
          )
        ).rows[0].n,
        0
      );
      await f.product.billing.webhook(e.raw, e.signature);
      await f.product.billing.webhook(e.raw, e.signature);
      assert.equal(
        (
          await f.admin.query(
            "SELECT count(*)::int n FROM gaia_business.billing_events"
          )
        ).rows[0].n,
        1
      );
      await f.product.billing.processEvent();
      await f.product.billing.reconcileNext();
      assert((await snapshot(f)).paid);
      await f.product.billing.webhook(e.raw, e.signature);
      assert((await snapshot(f)).paid);
      const changed = f.stripe.signed(
        "invoice.payment_failed",
        { id: "in_fixture", customer: c },
        e.id
      );
      await assert.rejects(
        f.product.billing.webhook(changed.raw, changed.signature),
        { code: "BILLING_WEBHOOK_INVALID" }
      );
      sub.status = "canceled";
      await event(f, "customer.subscription.deleted", {
        id: sub.id,
        customer: c,
      });
      assert(!(await snapshot(f)).paid);
      await event(f, "invoice.paid", { id: "in_fixture", customer: c });
      assert.equal((await snapshot(f)).status, "canceled");
      assert(!(await snapshot(f)).publishingAllowed);
      sub.status = "active";
      f.stripe.state.payment = "pending";
      assert(!(await sync(f)).paid);
      for (const status of [
        "past_due",
        "unpaid",
        "paused",
        "incomplete",
        "trialing",
        "incomplete_expired",
      ]) {
        sub.status = status;
        assert(!(await sync(f)).paid, status);
      }
    } finally {
      await f.close();
    }
  }
);

test(
  "refund/dispute/current invoice verification revokes access, rejects wrong plan and preserves workspace isolation",
  { timeout: 90000 },
  async () => {
    const f = await fixture();
    try {
      await f.product.billing.checkout(f.actor, f.workspace, randomUUID());
      const c = await customer(f),
        sub = f.stripe.active(c);
      assert((await sync(f)).paid);
      f.stripe.state.refunded = 7990;
      const refunded = await event(f, "charge.refunded", {
        id: "ch_fixture",
        customer: c,
      });
      assert.equal(refunded.reason, "refunded");
      await assert.rejects(guard(f), { code: "BILLING_ACCESS_REQUIRED" });
      f.stripe.state.refunded = 0;
      f.stripe.state.disputed = true;
      assert.equal(
        (await event(f, "charge.dispute.created", { id: "dp_fixture" })).reason,
        "disputed"
      );
      f.stripe.state.disputeStatus = "won";
      assert(
        (await event(f, "charge.dispute.closed", { id: "dp_fixture" })).paid
      );
      sub.items.data[0].price.id = "price_unapproved";
      const bad = await sync(f);
      assert(!bad.paid);
      assert.equal(bad.reason, "reconciliation_required");
      await assert.rejects(
        f.product.billing.checkout(f.actor, f.workspace, randomUUID()),
        { code: "BILLING_RECONCILIATION_REQUIRED" }
      );
      const other = await f.product.workspaces.create(
        f.actor,
        "Unpaid separate space",
        randomUUID()
      );
      assert(!(await f.product.billing.snapshot(f.actor, other.id)).paid);
      assert.notEqual(other.id, f.workspace);
      await assert.rejects(f.product.billing.snapshot(f.actor, randomUUID()), {
        code: "NOT_FOUND",
      });
      await assert.rejects(
        f.app.query("UPDATE gaia_business.billing_accounts SET financial=$1", [
          JSON.stringify({ status: "active" }),
        ]),
        e => e.code === "42501"
      );
      await assert.rejects(
        f.app.query("SELECT * FROM gaia_business.billing_events"),
        e => e.code === "42501"
      );
    } finally {
      await f.close();
    }
  }
);

test(
  "uncertain customer/checkout responses reuse persisted intent and never create a replacement after the safe Stripe replay window",
  { timeout: 90000 },
  async () => {
    const f = await fixture();
    try {
      f.stripe.state.timeoutCustomer = true;
      await assert.rejects(
        f.product.billing.checkout(f.actor, f.workspace, randomUUID()),
        { code: "BILLING_PROVIDER_UNAVAILABLE" }
      );
      assert.equal(f.stripe.customers.size, 1);
      assert.equal(await customer(f), null);
      const pending = (
        await f.admin.query(
          "SELECT * FROM gaia_business.billing_operations WHERE kind='customer'"
        )
      ).rows[0];
      assert.equal(pending.state, "uncertain");
      // Signed customer.created recovers the ACK from exact instance/workspace/operation metadata.
      const c = [...f.stripe.customers.values()][0];
      const e = f.stripe.signed("customer.created", { id: c.id });
      await f.product.billing.webhook(e.raw, e.signature);
      await f.product.billing.processEvent();
      assert.equal(await customer(f), c.id);
      f.stripe.state.timeoutCheckout = true;
      await assert.rejects(
        f.product.billing.checkout(f.actor, f.workspace, randomUUID()),
        { code: "BILLING_PROVIDER_UNAVAILABLE" }
      );
      assert.equal(f.stripe.sessions.size, 1);
      await f.product.billing.checkout(f.actor, f.workspace, randomUUID());
      assert.equal(f.stripe.sessions.size, 1);
      const writes = f.stripe.calls.filter(
        c => c.method === "POST" && c.path === "/v1/checkout/sessions"
      );
      assert.equal(writes.length, 2);
      assert.equal(writes[0].key, writes[1].key);
      assert.equal(writes[0].body.toString(), writes[1].body.toString());
      await f.admin.query(
        "UPDATE gaia_business.billing_operations SET state='uncertain',stripe_id=NULL,created_at=clock_timestamp()-interval '25 hours' WHERE kind='checkout'"
      );
      const count = f.stripe.calls.length;
      await assert.rejects(
        f.product.billing.checkout(f.actor, f.workspace, randomUUID()),
        { code: "BILLING_RECONCILIATION_REQUIRED" }
      );
      assert.equal(f.stripe.sessions.size, 1);
      assert(!f.stripe.calls.slice(count).some(c => c.method === "POST"));
    } finally {
      await f.close();
    }
  }
);

test(
  "billing outage, expired freshness and stale reconciliation generations fail closed; local Windows remains usable",
  { timeout: 90000 },
  async () => {
    const f = await fixture();
    try {
      await f.product.billing.checkout(f.actor, f.workspace, randomUUID());
      f.stripe.active(await customer(f));
      assert((await sync(f)).paid);
      await f.admin.query(
        "UPDATE gaia_business.billing_accounts SET verified_at=clock_timestamp()-interval '10 minutes'"
      );
      assert.equal((await snapshot(f)).reason, "sync_pending");
      await assert.rejects(guard(f), { code: "BILLING_SYNC_PENDING" });
      f.stripe.state.fail = "all";
      assert(!(await sync(f)).paid);
      assert.equal((await snapshot(f)).reason, "sync_pending");
      f.stripe.state.fail = null;
      assert((await sync(f)).paid);
      await f.admin.query(
        "UPDATE gaia_business.billing_installation SET epoch=gen_random_uuid()"
      );
      assert(!(await snapshot(f)).paid);
      await sync(f);
      assert(!(await snapshot(f)).paid); // This old worker cannot sign a new epoch.
    } finally {
      await f.close();
    }
    const local = await commercialFixture();
    try {
      assert.equal((await snapshot(local)).mode, "disabled");
      await guard(local);
      await assert.rejects(
        local.product.billing.checkout(
          local.actor,
          local.workspace,
          randomUUID()
        ),
        { code: "BILLING_NOT_CONFIGURED" }
      );
    } finally {
      await local.close();
    }
  }
);

test("canonical payment dates, freshness and paid flags bound access; a restored or malformed projection never grants a month", async () => {
  const { billingAccess } =
      await import("../../server/dist/modules/billing/domain.js"),
    now = Date.now(),
    future = new Date(now + 60000).toISOString();
  const p = {
    mode: "test",
    configuredPriceId: billingConfig.priceId,
    accessIncludesAdvertising: true,
    epoch: "same",
    snapshotEpoch: "same",
    needsSync: false,
    verifiedAt: new Date(now).toISOString(),
    freshnessSeconds: 300,
    financial: {
      status: "active",
      priceId: billingConfig.priceId,
      paidThrough: future,
      periodEnd: future,
      paymentState: "paid",
      conflict: false,
    },
  };
  assert(billingAccess(p, now).publishing);
  for (const change of [
    { needsSync: true },
    { snapshotEpoch: "old" },
    { epoch: null },
    { verifiedAt: "invalid" },
    { verifiedAt: new Date(now + 61000).toISOString() },
    { verifiedAt: new Date(now - 301000).toISOString() },
    { financial: null },
  ])
    assert(!billingAccess({ ...p, ...change }, now).publishing);
  for (const change of [
    { paymentState: "pending" },
    { paymentState: "unverified" },
    { paymentState: "refunded" },
    { paymentState: "disputed" },
    { status: "canceled" },
    { status: "past_due" },
    { priceId: "price_unknown" },
    { paidThrough: new Date(now - 1).toISOString() },
    { periodEnd: "invalid" },
    { conflict: true },
  ])
    assert(
      !billingAccess({ ...p, financial: { ...p.financial, ...change } }, now)
        .publishing
    );
  assert(
    !billingAccess({ ...p, accessIncludesAdvertising: false }, now).publishing
  );
  assert(!billingAccess({ ...p, mode: "unconfigured" }, now).publishing);
  assert(billingAccess({ ...p, mode: "disabled" }, now).publishing);
});

test(
  "native premium checks run before queueing or sending while manual pause and budget reduction remain available",
  { timeout: 90000 },
  async () => {
    const { fixture } = await import("./native-execution-fixture.mjs");
    const f = await fixture();
    try {
      const d = await f.create();
      await f.approve(d, await f.review(d));
      await f.product.nativeExecution.tick();
      const published = await f.destination(d.id),
        entry = { id: published.id, version: published.version };
      await f.admin.query(
        "UPDATE gaia_business.billing_installation SET mode='unconfigured'"
      );
      const writes = f.writes();
      await assert.rejects(f.create(), { code: "BILLING_NOT_CONFIGURED" });
      await assert.rejects(f.review(entry, "resume"), {
        code: "BILLING_NOT_CONFIGURED",
      });
      await assert.rejects(
        f.review(entry, "change_budget", { budgetMinor: "13000" }),
        { code: "BILLING_NOT_CONFIGURED" }
      );
      assert.equal(f.writes(), writes);
      const pause = await f.approve(entry, await f.review(entry, "pause"));
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(pause.id)).state, "complete");
      const changed = await f.destination(d.id),
        current = { id: d.id, version: changed.version };
      const lower = await f.approve(
        current,
        await f.review(current, "change_budget", { budgetMinor: "12000" })
      );
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(lower.id)).state, "complete");
    } finally {
      await f.close();
    }
  }
);

test(
  "a financial restore keeps receipts, invalidates entitlement/session caches and reconciles current Stripe state before paid access",
  { timeout: 90000 },
  async () => {
    const f = await fixture();
    let restoredProduct, restoredApp, restoredAdmin;
    try {
      await f.product.billing.checkout(f.actor, f.workspace, randomUUID());
      f.stripe.active(await customer(f));
      assert((await sync(f)).paid);
      const { portableRecovery } =
          await import("../../desktop/portable-backup.mjs"),
        { join } = await import("node:path"),
        { readFile } = await import("node:fs/promises"),
        { default: pg } = await import("pg"),
        { createProduct } =
          await import("../../server/dist/bootstrap/product.js");
      const pending = randomUUID();
      await f.admin.query(
        "INSERT INTO gaia_business.billing_operations(workspace_id,mode,id,actor_id,kind,request_key,body_hash,state,lease_token,lease_until) VALUES($1,'test',$2,$3,'checkout',$4,$5,'sending',$6,clock_timestamp()+interval '1 minute')",
        [
          f.workspace,
          pending,
          f.actor.userId,
          randomUUID(),
          "0".repeat(64),
          randomUUID(),
        ]
      );
      const recovery = portableRecovery({
          connectionString: f.native.adminUrl,
          root: join(f.native.root, "billing-recovered"),
          profileRoot: f.native.dataRoot,
          security: f.security,
          secretStore: f.native.secretStore,
          appPassword: f.native.credentials.app,
        }),
        password = "A-financial-backup-isolated-password-2026!";
      const bytes = await recovery.export(password);
      await recovery.restore(bytes, password);
      const profile = JSON.parse(
          await readFile(
            join(f.native.root, "billing-recovered", "active-profile.json"),
            "utf8"
          )
        ),
        url = new URL(f.native.adminUrl);
      url.pathname = "/" + profile.database;
      restoredAdmin = new pg.Pool({ connectionString: url.href });
      const account = (
        await restoredAdmin.query(
          "SELECT * FROM gaia_business.billing_accounts"
        )
      ).rows[0];
      assert.equal(account.financial.paymentState, "paid");
      assert.equal(account.snapshot_epoch, null);
      assert.equal(account.verified_at, null);
      assert(account.needs_sync);
      const unknown = (
        await restoredAdmin.query(
          "SELECT * FROM gaia_business.billing_operations WHERE id=$1",
          [pending]
        )
      ).rows[0];
      assert.equal(unknown.state, "uncertain");
      assert.equal(unknown.lease_token, null);
      assert.equal(
        (
          await restoredAdmin.query(
            "SELECT count(*)::int n FROM gaia_business.billing_operations WHERE state='confirmed' AND stripe_id IS NOT NULL"
          )
        ).rows[0].n,
        2
      );
      const appUrl = new URL(url);
      appUrl.username = "gaia_app";
      appUrl.password = f.native.credentials.app;
      const authUrl = new URL(url);
      authUrl.username = "gaia_auth";
      authUrl.password = f.security.authPassword;
      restoredApp = new pg.Pool({ connectionString: appUrl.href });
      restoredProduct = await createProduct(
        restoredApp,
        authUrl.href,
        f.security,
        undefined,
        join(f.native.root, "billing-recovered", "media"),
        undefined,
        false,
        { required: true, config: billingConfig, fetcher: f.stripe.fetcher }
      );
      await restoredProduct.billing.stop();
      await restoredProduct.nativeWorker.stop();
      await restoredProduct.worker.stop();
      await restoredProduct.inventoryWorker.stop();
      await assert.rejects(
        restoredProduct.auth.authenticate(f.login.body.accessToken),
        { code: "SESSION_EXPIRED" }
      );
      const login = await restoredProduct.auth.login(
          "fixture@example.invalid",
          f.password,
          "local"
        ),
        actor = await restoredProduct.auth.authenticate(login.body.accessToken);
      assert(
        !(await restoredProduct.billing.snapshot(actor, f.workspace)).paid
      );
      await restoredProduct.billing.reconcileNext();
      assert((await restoredProduct.billing.snapshot(actor, f.workspace)).paid);
      assert((await snapshot(f)).paid);
    } finally {
      await restoredProduct?.close();
      await restoredApp?.end();
      await restoredAdmin?.end();
      await f.close();
    }
  }
);

test(
  "a customer surviving an older snapshot blocks replacement unless its metadata matches the exact persisted intent",
  { timeout: 90000 },
  async () => {
    const f = await fixture();
    try {
      const instance = (
        await f.admin.query(
          "SELECT instance_id FROM gaia_business.billing_installation"
        )
      ).rows[0].instance_id;
      await f.product.billing.gateway.createCustomer(
        instance,
        f.workspace,
        randomUUID()
      );
      await assert.rejects(
        f.product.billing.checkout(f.actor, f.workspace, randomUUID()),
        { code: "BILLING_RECONCILIATION_REQUIRED" }
      );
      assert.equal(f.stripe.customers.size, 1);
      assert.equal(f.stripe.sessions.size, 0);
      const other = await f.product.workspaces.create(
        f.actor,
        "Recover lost ACK by list",
        randomUUID()
      );
      f.stripe.state.timeoutCustomer = true;
      await assert.rejects(
        f.product.billing.checkout(f.actor, other.id, randomUUID()),
        { code: "BILLING_PROVIDER_UNAVAILABLE" }
      );
      const count = f.stripe.customers.size;
      await f.product.billing.checkout(f.actor, other.id, randomUUID());
      assert.equal(f.stripe.customers.size, count);
      assert.equal(f.stripe.sessions.size, 1);
    } finally {
      await f.close();
    }
  }
);
