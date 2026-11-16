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
  store, authenticatedTenantId, authenticatedUserId, plan, now=new Date()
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
  const periodEnd=new Date(now);
  periodEnd.setUTCMonth(periodEnd.getUTCMonth()+1);
  // Unique reference: no customer PII and no guessable sequential ID.
  const referenceId=randomUUID();
  await store.registerOrder({
    referenceId,
    tenantId:authenticatedTenantId,
    buyerId:authenticatedUserId,
    plan,amountMinor,periodStart,periodEnd
  });
  return Object.freeze({
    referenceId,plan,amountMinor,currency:"BRL",
    periodStart:periodStart.toISOString(),periodEnd:periodEnd.toISOString(),
    providerPaymentCreated:false,checkoutEnabled:false
  });
}
