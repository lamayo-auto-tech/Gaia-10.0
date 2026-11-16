import { randomUUID } from "node:crypto";
import { planAmount } from "./catalog.mjs";

/**
 * Server-side GAIA Wallet intent preparation.
 *
 * Caller MUST already have verified a customer session and tenant membership.
 * This module never sends a payment to PicPay and never issues a license.
 * Always persist intent before attempting provider payment creation.
 */
export async function prepareWalletOrder({
  store, authenticatedTenantId, authenticatedUserId, plan, termsVersion, privacyVersion, now=new Date()
}) {
  if(!store || typeof store.registerOrder!=="function") throw new Error("ORDER_STORE_REQUIRED");
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if(!uuid.test(authenticatedTenantId??"") || !uuid.test(authenticatedUserId??""))
    throw new Error("AUTHENTICATED_BUYER_REQUIRED");
  // Approved server-side catalog only; no browser supplied currency/amount.
  const amountMinor=planAmount(plan);
  if(!(now instanceof Date) || !Number.isFinite(now.getTime()))
    throw new Error("ORDER_DATE_INVALID");
  const periodStart=new Date(now);
  // Clamp to the last day of the next month (Jan 31 -> Feb 28/29).
  const year=periodStart.getUTCFullYear();
  const month=periodStart.getUTCMonth();
  const day=periodStart.getUTCDate();
  const daysInNextMonth=new Date(Date.UTC(year,month+2,0)).getUTCDate();
  const periodEnd=new Date(periodStart);
  periodEnd.setUTCDate(1);
  periodEnd.setUTCMonth(month+1);
  periodEnd.setUTCDate(Math.min(day,daysInNextMonth));
  // Unique reference: no customer PII and no guessable sequential ID.
  const referenceId=randomUUID();
  await store.registerOrder({
    referenceId,
    tenantId:authenticatedTenantId,
    buyerId:authenticatedUserId,
    plan,amountMinor,periodStart,periodEnd,
    termsVersion,privacyVersion,acceptedPoliciesAt:new Date(now)
  });
  return Object.freeze({
    referenceId,plan,amountMinor,currency:"BRL",
    periodStart:periodStart.toISOString(),periodEnd:periodEnd.toISOString(),
    providerPaymentCreated:false,checkoutEnabled:false
  });
}
