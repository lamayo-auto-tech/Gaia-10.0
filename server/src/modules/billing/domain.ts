export const STRIPE_API_VERSION = "2026-10-28.endive" as const;
export const ACCESS_AMOUNT_MINOR = 7990;
export type BillingMode = "disabled" | "unconfigured" | "test" | "live";
export interface StripeBillingConfig {
  mode: "test" | "live";
  secretKey: string;
  webhookSecret: string;
  priceId: string;
  interval: "month" | "year";
  portalConfigurationId: string;
  publicOrigin: string;
  accessIncludesAdvertising: boolean;
  entitlementFreshSeconds: number;
}
export interface BillingFinancialState {
  customerId: string;
  subscriptionId: string | null;
  priceId: string | null;
  status: string;
  periodEnd: string | null;
  paidThrough: string | null;
  cancelAtPeriodEnd: boolean;
  invoiceId: string | null;
  paymentState:
    | "paid"
    | "pending"
    | "action_required"
    | "refunded"
    | "disputed"
    | "unverified";
  conflict: boolean;
}
export interface BillingProjection {
  mode: BillingMode;
  configuredPriceId: string | null;
  accessIncludesAdvertising: boolean;
  epoch: string | null;
  snapshotEpoch: string | null;
  needsSync: boolean;
  verifiedAt: string | null;
  freshnessSeconds: number;
  financial: BillingFinancialState | null;
  hasCustomer?: boolean;
}
export function billingAccess(p: BillingProjection, now = Date.now()) {
  if (p.mode === "disabled")
    return {
      paid: false,
      publishing: true,
      autonomy: true,
      reason: "billing_disabled",
    };
  if (p.mode === "unconfigured")
    return {
      paid: false,
      publishing: false,
      autonomy: false,
      reason: "not_configured",
    };
  const f = p.financial;
  let reason = "subscription_required";
  const verified = p.verifiedAt ? Date.parse(p.verifiedAt) : NaN;
  if (
    p.needsSync ||
    !p.epoch ||
    p.epoch !== p.snapshotEpoch ||
    !Number.isFinite(verified) ||
    now - verified > p.freshnessSeconds * 1000 ||
    verified > now + 60000
  )
    reason = "sync_pending";
  else if (f?.conflict) reason = "reconciliation_required";
  else if (f?.paymentState === "refunded" || f?.paymentState === "disputed")
    reason = f.paymentState;
  else if (f?.paymentState === "action_required") reason = "action_required";
  else if (
    f?.status === "active" &&
    f.paymentState === "paid" &&
    f.priceId === p.configuredPriceId &&
    f.paidThrough &&
    Date.parse(f.paidThrough) > now &&
    f.periodEnd &&
    Date.parse(f.periodEnd) > now
  )
    reason = "active";
  else if (f) reason = f.status === "active" ? "payment_pending" : f.status;
  const paid = reason === "active";
  return {
    paid,
    publishing: paid && p.accessIncludesAdvertising,
    autonomy: paid && p.accessIncludesAdvertising,
    reason,
  };
}
export const billingEventTypes = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "customer.created",
  "customer.updated",
  "customer.deleted",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_succeeded",
  "invoice.payment_failed",
  "invoice.payment_action_required",
  "invoice.finalization_failed",
  "invoice_payment.paid",
  "charge.refunded",
  "refund.created",
  "refund.updated",
  "refund.failed",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
]);
