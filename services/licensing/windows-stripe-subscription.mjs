import { CATALOG } from "./catalog.mjs";
import { trustedStripeWindowsCheckoutUrl } from "../../desktop/checkout-url.mjs";

// Stripe subscription integration contract for GAIA Windows. TEST ONLY.
// No HTTP routes, secret keys, charges, or license issuance are activated here.
// Only the private, authenticated backend may invoke these helpers.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRICE_ID = /^price_[a-zA-Z0-9]{8,120}$/;
const eventId = /^evt_[A-Za-z0-9_]{5,}$/;
const id = x => typeof x === "string" ? x : x?.id;
const metadata = order => ({
  gaia_product: "windows_subscription",
  gaia_order: order.orderId,
  gaia_tenant: order.tenantId,
  gaia_buyer: order.buyerId,
  gaia_plan: order.planCode,
  gaia_environment: "test",
});
const metaMatches = (got, expected) =>
  Object.entries(expected).every(([key, value]) => got?.[key] === value);
const quote = plan => {
  if (!Object.hasOwn(CATALOG, plan) || plan === "free") {
    throw new Error("STRIPE_SUBSCRIPTION_PLAN_UNAVAILABLE");
  }
  return CATALOG[plan].amountMinor;
};

export function validMonthlyStripePrice(price, planCode) {
  let amount;
  try { amount = quote(planCode); } catch { return false; }
  return PRICE_ID.test(price?.id ?? "") &&
    price.active === true &&
    price.livemode === false &&
    price.currency === "brl" &&
    price.unit_amount === amount &&
    price.type === "recurring" &&
    price.recurring?.interval === "month" &&
    price.recurring?.interval_count === 1 &&
    price.billing_scheme === "per_unit";
}

function returnOrigin(value) {
  if (typeof value !== "string") throw Error("STRIPE_RETURN_ORIGIN_INVALID");
  const u = new URL(value);
  if (u.origin !== value || u.protocol !== "https:" || u.username ||
      u.password || u.port || u.search || u.hash || u.pathname !== "/" ||
      u.hostname === "localhost" || u.hostname === "127.0.0.1") {
    throw Error("STRIPE_RETURN_ORIGIN_INVALID");
  }
  return u.origin;
}
function verifiedOrder(order) {
  return order?.provider === "stripe" && order.environment === "test" &&
    order.ownerAuthenticated === true &&
    order.membershipVerified === true &&
    order.attemptClaimed === true &&
    UUID.test(order.orderId ?? "") &&
    UUID.test(order.tenantId ?? "") && UUID.test(order.buyerId ?? "") &&
    ["starter", "pro", "studio"].includes(order.planCode) &&
    order.amountMinor === quote(order.planCode) &&
    order.currency === "BRL";
}

/** Build params only AFTER a private order is durably reserved and its
 * create attempt atomically claimed, and AFTER a live TEST-mode Price GET.
 * No checkout is actually created until backend uses SDK + idempotency key.
 */
export function stripeWindowsSubscriptionCheckout({order, price, origin}) {
  if (!verifiedOrder(order)) throw Error("STRIPE_SUBSCRIPTION_ORDER_NOT_AUTHORIZED");
  if (!validMonthlyStripePrice(price, order.planCode)) {
    throw Error("STRIPE_SUBSCRIPTION_PRICE_MISMATCH");
  }
  const safe = returnOrigin(origin);
  const tag = metadata(order);
  return Object.freeze({
    params: {
      mode: "subscription",
      ui_mode: "hosted_page",
      client_reference_id: order.orderId,
      line_items: [{price: price.id, quantity: 1}],
      payment_method_types: ["card"],
      allow_promotion_codes: false,
      metadata: tag,
      subscription_data: {metadata: tag},
      success_url: safe + "/?gaia_stripe=returned&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: safe + "/?gaia_stripe=canceled",
    },
    requestOptions: {idempotencyKey: "gaia-windows-sub-test-" + order.orderId},
    grantsPremium: false,
  });
}

/** A raw signature-verified Stripe event is an instruction to RECONCILE,
 * never financial evidence itself. Persist id durably before HTTP 2xx.
 */
export function verifyStripeSubscriptionWebhook({
  stripe, rawBody, signature, webhookSecret
}) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length < 2 ||
      rawBody.length > 262144 || typeof signature !== "string" ||
      signature.length < 10 || signature.length > 4096 ||
      typeof webhookSecret !== "string" ||
      !/^whsec_[A-Za-z0-9_=-]{8,}$/.test(webhookSecret) ||
      typeof stripe?.webhooks?.constructEvent !== "function") {
    throw Error("STRIPE_SUBSCRIPTION_WEBHOOK_INVALID");
  }
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret, 300);
  } catch {
    throw Error("STRIPE_SUBSCRIPTION_WEBHOOK_INVALID_SIGNATURE");
  }
  if (event?.livemode !== false || event.account ||
      !eventId.test(event?.id ?? "") ||
      typeof event.type !== "string" ||
      typeof event.data?.object?.id !== "string") {
    throw Error("STRIPE_SUBSCRIPTION_EVENT_UNTRUSTED");
  }
  const supported = new Set([
    "checkout.session.completed", "invoice.paid", "invoice.payment_failed",
    "customer.subscription.updated", "customer.subscription.deleted",
    "charge.refunded", "charge.dispute.created"
  ]);
  return Object.freeze({
    eventId: event.id,
    kind: supported.has(event.type) ? event.type : "ignored",
    objectId: event.data.object.id,
    environment: "test",
    reconcileRequired: supported.has(event.type),
    grantsPremium: false,
  });
}

/** A snapshot produced by independent, authenticated Stripe TEST GETs.
 * A settled invoice alone is NOT sufficient to activate Windows Premium:
 * persistent idempotent ledger, device proof and signed token remain mandatory.
 */
export function assessStripeSubscriptionPayment({
  order, price, session, subscription, invoice, lineItems, paymentIntent, charge, invoicePayments
}) {
  const reject = reason => Object.freeze({verified: false, reason, grantsPremium: false});
  if (!verifiedOrder(order) || !validMonthlyStripePrice(price, order?.planCode)) {
    return reject("ORDER_OR_PRICE_UNTRUSTED");
  }
  const tag = metadata(order);
  if (session?.livemode !== false || session.mode !== "subscription" ||
      session.status !== "complete" || session.payment_status !== "paid" ||
      session.client_reference_id !== order.orderId ||
      !metaMatches(session.metadata, tag) ||
      id(session.subscription) !== subscription?.id ||
      id(session.customer) !== id(subscription?.customer)) {
    return reject("CHECKOUT_NOT_SETTLED_OR_MISMATCH");
  }
  // A completed Checkout Session may return url=null. The URL is checked
  // before showing checkout, not during post-payment reconciliation.
  if (subscription?.livemode !== false ||
      subscription.status !== "active" ||
      !metaMatches(subscription.metadata, tag) ||
      subscription.items?.data?.length !== 1 ||
      id(subscription.items.data[0].price) !== price.id ||
      subscription.items.data[0].quantity !== 1) {
    return reject("SUBSCRIPTION_NOT_ACTIVE_OR_MISMATCH");
  }
  if (lineItems?.has_more !== false || lineItems?.data?.length !== 1 ||
      id(lineItems.data[0].price) !== price.id ||
      lineItems.data[0].quantity !== 1) {
    return reject("CHECKOUT_LINE_ITEMS_MISMATCH");
  }
  // From Stripe API 2025-03-31.basil onward, Invoice no longer
  // necessarily exposes paid, subscription or payment_intent directly.
  // InvoicePayment records are retrieved separately from the Stripe API.
  if (invoice?.livemode !== false || invoice.status !== "paid" ||
      invoice.paid === false || invoice.currency !== "brl" ||
      invoice.amount_paid !== order.amountMinor ||
      invoice.amount_remaining !== 0 ||
      id(invoice.customer) !== id(subscription.customer) ||
      id(invoice.subscription ?? invoice.parent?.subscription_details?.subscription) !==
        subscription.id) {
    return reject("INVOICE_UNPAID_OR_MISMATCH");
  }
  const legacyPaymentIntentId = id(invoice.payment_intent);
  const modernPaymentsProvided = invoicePayments !== undefined;
  const modernPaymentsValid = modernPaymentsProvided &&
    invoicePayments?.has_more === false &&
    invoicePayments?.data?.length === 1 &&
    invoicePayments.data[0]?.livemode === false &&
    invoicePayments.data[0]?.status === "paid" &&
    id(invoicePayments.data[0].invoice) === invoice.id &&
    invoicePayments.data[0]?.payment?.type === "payment_intent" &&
    id(invoicePayments.data[0].payment.payment_intent) === paymentIntent?.id &&
    invoicePayments.data[0]?.amount_paid === order.amountMinor;
  if ((legacyPaymentIntentId && legacyPaymentIntentId !== paymentIntent?.id) ||
      (modernPaymentsProvided && !modernPaymentsValid) ||
      (!legacyPaymentIntentId && !modernPaymentsValid)) {
    return reject("INVOICE_PAYMENT_INTENT_MISSING_OR_MISMATCH");
  }
  // Fresh Stripe API reads of the PaymentIntent and Charge are mandatory:
  // a paid invoice alone does not prove that the payment was not reversed.
  if (paymentIntent?.livemode !== false ||
      paymentIntent.status !== "succeeded" ||
      paymentIntent.currency !== "brl" ||
      paymentIntent.amount_received !== order.amountMinor ||
      id(paymentIntent.latest_charge) !== charge?.id ||
      charge?.livemode !== false ||
      id(charge.payment_intent) !== paymentIntent.id ||
      charge.currency !== "brl" ||
      charge.amount_captured !== order.amountMinor ||
      charge.paid !== true || charge.captured !== true ||
      charge.amount_refunded !== 0 || charge.disputed !== false) {
    return reject("PAYMENT_NOT_CAPTURED_OR_REVERSED");
  }
  const amountSettled = invoice.amount_paid;
  const paidAt = invoice.status_transitions?.paid_at;
  if (!Number.isSafeInteger(paidAt) || paidAt <= 0 ||
      paidAt * 1000 > Date.now() + 300000) {
    return reject("INVOICE_SETTLEMENT_TIME_INVALID");
  }
  // Do not infer remaining subscription term from the browser's clock or
  // the success redirect. Actual paid-through period is provider-sourced.
  const periodEnd = subscription.items.data[0].current_period_end;
  if (!Number.isSafeInteger(periodEnd) ||
      periodEnd <= Math.floor(Date.now() / 1000)) {
    return reject("SUBSCRIPTION_PERIOD_EXPIRED");
  }
  return Object.freeze({
    verified: true,
    reason: "PROVIDER_FIELDS_CONSISTENT",
    environment: "test",
    providerInvoiceId: invoice.id,
    providerSubscriptionId: subscription.id,
    paidAmountMinor: amountSettled,
    paidAt: new Date(paidAt * 1000).toISOString(),
    paidThrough: new Date(periodEnd * 1000).toISOString(),
    grantsPremium: false,
    requiresDurableLedgerAndDeviceProof: true,
  });
}
