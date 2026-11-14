import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { billingConfig, stripeFixture } from "./billing-fixture.mjs";
import {
  StripeBillingGateway,
  hostedStripeUrl,
} from "../../server/dist/adapters/providers/stripe-billing.js";
const setup = async () => {
  const stripe = stripeFixture(),
    gateway = new StripeBillingGateway(billingConfig, stripe.fetcher),
    instance = randomUUID(),
    workspace = randomUUID(),
    customer = await gateway.createCustomer(instance, workspace, randomUUID()),
    sub = stripe.active(customer);
  return {
    stripe,
    gateway,
    instance,
    workspace,
    customer,
    sub,
    read: previous =>
      gateway.reconcile(customer, instance, workspace, previous ?? null),
  };
};
test("Stripe price must be active monthly licensed7990BRL with an active product; URLs cannot escape hosted Stripe", async () => {
  const f = await setup();
  assert.deepEqual(await f.gateway.price(), {
    amountMinor: 7990,
    currency: "BRL",
    interval: "month",
  });
  const original = structuredClone(f.stripe.state.price);
  for (const patch of [
    { active: false },
    { currency: "usd" },
    { unit_amount: 79.9 },
    { unit_amount: 7991 },
    { unit_amount_decimal: "7990.01" },
    { type: "one_time" },
    { billing_scheme: "tiered" },
    {
      recurring: {
        interval: "year",
        interval_count: 1,
        usage_type: "licensed",
      },
    },
    {
      recurring: {
        interval: "month",
        interval_count: 2,
        usage_type: "licensed",
      },
    },
    {
      recurring: {
        interval: "month",
        interval_count: 1,
        usage_type: "metered",
      },
    },
    { product: "prod_unexpanded" },
    { product: { id: "prod_fixture", deleted: true } },
    { product: { id: "prod_fixture", active: false } },
    { livemode: true },
  ]) {
    f.stripe.state.price = { ...original, ...patch };
    await assert.rejects(f.gateway.price());
  }
  f.stripe.state.price = original;
  assert.equal(
    hostedStripeUrl("https://checkout.stripe.com/c/pay/fixture", "checkout"),
    "https://checkout.stripe.com/c/pay/fixture"
  );
  for (const bad of [
    "http://checkout.stripe.com/c/pay",
    "https://checkout.stripe.com.evil.invalid/c/pay",
    "https://user:password@checkout.stripe.com/c/pay",
    "https://checkout.stripe.com:444/c/pay",
    "javascript:alert(1)",
    "https://billing.stripe.com/c/pay",
    null,
  ])
    assert.throws(() => hostedStripeUrl(bad, "checkout"), {
      code: "BILLING_PROVIDER_UNAVAILABLE",
    });
  f.stripe.state.portal.features.subscription_update.enabled = true;
  await assert.rejects(f.gateway.portal(f.customer, randomUUID()), {
    code: "BILLING_PRICE_UNAVAILABLE",
  });
  f.stripe.state.fail = "all";
  await assert.rejects(
    f.gateway.price(),
    e =>
      e.code === "BILLING_PROVIDER_UNAVAILABLE" &&
      !e.message.includes("PRIVATE_PROVIDER")
  );
});
test("Stripe verifies net captured funds, subscription period, quantity, card action and refund/dispute state before granting access", async () => {
  const f = await setup();
  const paid = await f.read();
  assert.equal(paid.paymentState, "paid");
  assert(paid.paidThrough);
  for (const patch of [
    { quantity: 2 },
    { price: { ...f.sub.items.data[0].price, id: "price_unapproved" } },
    { price: { ...f.sub.items.data[0].price, currency: "usd" } },
  ]) {
    const item = f.sub.items.data[0];
    f.sub.items.data[0] = { ...item, ...patch };
    assert((await f.read()).conflict);
    f.sub.items.data[0] = item;
  }
  f.stripe.state.subs.push(structuredClone(f.sub));
  assert((await f.read()).conflict);
  f.stripe.state.subs.pop();
  const lineOriginal = structuredClone(f.stripe.state.lineOverrides);
  for (const patch of [
    { currency: "usd" },
    { quantity: 2 },
    { amount: 1 },
    {
      parent: {
        type: "subscription_item_details",
        subscription_item_details: { subscription: f.sub.id, proration: true },
      },
    },
    { period: { start: 1, end: 2 } },
    {
      pricing: {
        type: "price_details",
        price_details: { price: "price_unapproved" },
      },
    },
  ]) {
    f.stripe.state.lineOverrides = patch;
    assert.equal((await f.read()).paymentState, "pending");
  }
  f.stripe.state.lineOverrides = lineOriginal;
  f.stripe.state.piOverrides = { status: "requires_action" };
  f.stripe.state.payment = "pending";
  assert.equal((await f.read()).paymentState, "action_required");
  assert.equal((await f.read()).paidThrough, null);
  f.sub.status = "incomplete";
  assert.equal((await f.read()).paymentState, "action_required");
  f.sub.status = "active";
  f.stripe.state.payment = "paid";
  assert.equal((await f.read()).paymentState, "pending");
  f.stripe.state.piOverrides = {};
  f.stripe.state.refunded = 1;
  assert.equal((await f.read()).paymentState, "refunded");
  f.stripe.state.refunded = 0;
  f.stripe.state.chargeOverrides = { captured: false };
  assert.equal((await f.read()).paymentState, "pending");
  f.stripe.state.chargeOverrides = { amount_captured: 7990.5 };
  await assert.rejects(f.read(), { code: "BILLING_RECONCILIATION_REQUIRED" });
  f.stripe.state.chargeOverrides = {};
  f.stripe.state.disputed = true;
  assert.equal((await f.read()).paymentState, "disputed");
  f.stripe.state.disputeStatus = "lost";
  assert.equal((await f.read()).paymentState, "disputed");
  f.stripe.state.disputeStatus = "won";
  assert.equal((await f.read()).paymentState, "paid");
  f.stripe.state.disputed = false;
  f.stripe.state.invoiceOverrides = { customer: "cus_foreign" };
  await assert.rejects(f.read(), { code: "BILLING_RECONCILIATION_REQUIRED" });
  f.stripe.state.invoiceOverrides = {};
  f.stripe.state.paymentOverrides = {
    payment: { type: "payment_record", payment_record: "pyr_offline" },
  };
  await assert.rejects(f.read(), { code: "BILLING_RECONCILIATION_REQUIRED" });
  f.stripe.state.paymentOverrides = {};
  f.stripe.state.subscriptionsHasMore = true;
  await assert.rejects(f.read(), { code: "BILLING_RECONCILIATION_REQUIRED" });
  f.stripe.state.subscriptionsHasMore = false;
  f.stripe.customers.get(f.customer).metadata.gaia_workspace = randomUUID();
  await assert.rejects(f.read(), { code: "BILLING_RECONCILIATION_REQUIRED" });
});
test("Stripe signature verification rejects re-encoded data, wrong environment, stale signature, Connect events and oversized body", async () => {
  const f = await setup(),
    e = f.stripe.signed("invoice.paid", {
      id: "in_fixture",
      customer: f.customer,
    });
  assert.equal(f.gateway.verifySignature(e.raw, e.signature).id, e.id);
  assert.throws(
    () =>
      f.gateway.verifySignature(
        Buffer.concat([e.raw, Buffer.from(" ")]),
        e.signature
      ),
    { code: "BILLING_WEBHOOK_INVALID" }
  );
  const data = JSON.parse(e.raw);
  for (const change of [{ livemode: true }, { account: "acct_connect" }]) {
    const raw = Buffer.from(JSON.stringify({ ...data, ...change })),
      signature = Stripe.webhooks.generateTestHeaderString({
        payload: raw.toString(),
        secret: billingConfig.webhookSecret,
      });
    assert.throws(() => f.gateway.verifySignature(raw, signature), {
      code: "BILLING_WEBHOOK_INVALID",
    });
  }
  const stale = Stripe.webhooks.generateTestHeaderString({
    payload: e.raw.toString(),
    secret: billingConfig.webhookSecret,
    timestamp: Math.floor(Date.now() / 1000) - 1000,
  });
  assert.throws(() => f.gateway.verifySignature(e.raw, stale), {
    code: "BILLING_WEBHOOK_INVALID",
  });
  assert.throws(
    () => f.gateway.verifySignature(Buffer.alloc(262145), e.signature),
    { code: "BILLING_WEBHOOK_INVALID" }
  );
});
test("current Stripe object references route all risk events to the owning customer without trusting a webhook payment status", async () => {
  const f = await setup();
  const session = await f.gateway.createCheckout(
    f.customer,
    f.instance,
    f.workspace,
    randomUUID()
  );
  for (const [type, id] of [
    ["customer.updated", f.customer],
    ["customer.subscription.updated", f.sub.id],
    ["checkout.session.completed", session.id],
    ["invoice.paid", "in_fixture"],
    ["invoice_payment.paid", "inpay_fixture"],
    ["refund.updated", "re_fixture"],
    ["charge.dispute.closed", "dp_fixture"],
    ["charge.refunded", "ch_fixture"],
  ])
    assert.equal(await f.gateway.eventCustomer(type, id), f.customer);
  const other = await f.gateway.createCustomer(
    f.instance,
    randomUUID(),
    randomUUID()
  );
  assert.equal(
    (await f.gateway.existingCustomers(f.instance, f.workspace)).length,
    1
  );
  assert.equal(await f.gateway.customerIdentity(other, randomUUID()), null);
  assert.equal(
    (await f.gateway.customerIdentity(f.customer, f.instance)).workspace,
    f.workspace
  );
});
