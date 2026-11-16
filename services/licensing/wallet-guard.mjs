import { createHash, timingSafeEqual } from "node:crypto";

/**
 * PicPay Wallet E-commerce V2 validation helpers.
 * Pure and offline: no HTTP listener, no payments, no credentials, no license issuance.
 * A validated callback is ONLY a hint to reconcile against the authenticated API.
 */
const referencePattern = /^[A-Za-z0-9_-]{1,64}$/;
const authorizationPattern = /^[A-Za-z0-9_-]{1,128}$/;

function secureEqual(received, expected) {
  if (typeof received !== "string" || typeof expected !== "string" ||
      expected.length < 16 || expected.length > 2048 ||
      received.length < 16 || received.length > 2048) return false;
  const digest = value => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

export function parseWalletCallback({ sellerToken, expectedSellerToken, payload }) {
  if (!secureEqual(sellerToken, expectedSellerToken)) throw new Error("WALLET_CALLBACK_UNAUTHORIZED");
  if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
      typeof payload.referenceId !== "string" || !referencePattern.test(payload.referenceId) ||
      typeof payload.authorizationId !== "string" || !authorizationPattern.test(payload.authorizationId))
    throw new Error("WALLET_CALLBACK_INVALID");
  return Object.freeze({
    referenceId: payload.referenceId,
    authorizationId: payload.authorizationId,
    // Not a payment receipt. No 'paid' or 'licensed' here.
    requiresAuthenticatedLookup: true
  });
}

const pendingStatuses = new Set(["created", "analysis", "authorized"]);
const reversedStatuses = new Set(["refunded", "chargeback"]);
/**
 * Decide what a *previously authenticated* Wallet status read means.
 * Never issue a license based on a status string alone.
 * Verify binding to persisted order, tenant, currency, amount and period separately.
 */
export function classifyWalletStatus({referenceId, statusResponse, expectedReferenceId}) {
  if (typeof referenceId !== "string" || !referencePattern.test(referenceId) ||
      referenceId !== expectedReferenceId ||
      !statusResponse || typeof statusResponse !== "object" || Array.isArray(statusResponse) ||
      typeof statusResponse.status !== "string") return "review";
  const status = statusResponse.status.toLowerCase();
  if (status === "paid") return "verify_order_binding";
  if (reversedStatuses.has(status)) return "revoke_after_order_binding";
  if (pendingStatuses.has(status) || status === "expired") return "not_paid";
  return "review";
}

/**
 * Block entitlement until the stored order has been checked against the provider
 * on the backend and the expected amount, currency, owner and billing period match.
 */
export function mayIssueWalletLicense({decision, order, verified}) {
  return decision === "verify_order_binding" &&
    verified === true &&
    order != null && typeof order === "object" &&
    order.provider === "picpay_wallet" &&
    order.paymentStatus === "paid" &&
    order.tenantVerified === true &&
    order.periodVerified === true &&
    Number.isSafeInteger(order.amountMinor) && order.amountMinor > 0 &&
    Number.isSafeInteger(order.expectedAmountMinor) &&
    order.amountMinor === order.expectedAmountMinor &&
    order.currency === "BRL";
}
