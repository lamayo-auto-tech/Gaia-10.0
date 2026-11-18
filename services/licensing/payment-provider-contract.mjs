import {CATALOG} from "./catalog.mjs";

// P0-C: provider-neutral, PRE-INTEGRATION contracts for GAIA Windows.
// This module does not create charges, accept webhooks or issue entitlements.
// Provider snapshots MUST originate from independently authenticated server
// calls; a structural check cannot establish authenticity or settlement.
export const NEW_WINDOWS_PAYMENT_PROVIDERS=Object.freeze(["stripe","pix_cnpj"]);
export const LEGACY_PAYMENT_PROVIDER="picpay_legacy";
export const WINDOWS_PREPAID_DAYS=30;

/**
 * @typedef {object} PaymentProvider
 * @property {(order:object) => Promise<object>} createCheckout
 * @property {(providerReference:string) => Promise<object>} retrieveSettlement
 * @property {(rawBody:Uint8Array,headers:object) => Promise<object>} authenticateWebhook
 * These methods must be implemented server-side with isolated test/live credentials.
 */

/** Server-authoritative Windows quote. Never price a purchase from client input. */
export function windowsPrepaidQuote(planCode,provider) {
  if(!NEW_WINDOWS_PAYMENT_PROVIDERS.includes(provider))
    throw new Error("PAYMENT_PROVIDER_NOT_AVAILABLE_FOR_NEW_PURCHASE");
  if(!Object.hasOwn(CATALOG,planCode)||planCode==="free")
    throw new Error("WINDOWS_PREPAID_PLAN_UNAVAILABLE");
  const amountMinor=CATALOG[planCode].amountMinor;
  if(!Number.isSafeInteger(amountMinor)||amountMinor<=0)
    throw new Error("WINDOWS_PREPAID_PRICE_INVALID");
  return Object.freeze({
    provider,planCode,amountMinor,currency:"BRL",
    periodDays:WINDOWS_PREPAID_DAYS,renewal:"manual",
    // The operational checkout flag belongs to the authenticated backend.
    // This quote NEVER means a commercial checkout is available.
    checkoutEnabled:false
  });
}

const fail=reason=>Object.freeze({consistent:false,reason});

/**
 * Compares an independently authenticated, normalized provider observation
 * against a durable SERVER order. A consistent result is NOT authorization
 * to grant Premium: the ledger must atomically deduplicate a receipt and
 * the licensing service must separately validate buyer/device/period.
 */
export function assessProviderSettlement(order,observation) {
  if(!order||typeof order!=="object"||!observation||typeof observation!=="object")
    return fail("MISSING_FINANCIAL_EVIDENCE");
  let quote;
  try {quote=windowsPrepaidQuote(order.planCode,order.provider);}
  catch {return fail("INVALID_ORDER_CATALOG");}
  if(order.currency!==quote.currency||order.amountMinor!==quote.amountMinor||
     order.periodDays!==quote.periodDays)
    return fail("ORDER_CATALOG_MISMATCH");
  if(!["test","live"].includes(order.environment)||
     order.environment!==observation.environment)
    return fail("PAYMENT_ENVIRONMENT_MISMATCH");
  for(const field of ["orderId","ownerId","providerReference"]) {
    if(typeof order[field]!=="string"||order[field].length===0||
       observation[field]!==order[field])
      return fail("PAYMENT_BINDING_MISMATCH");
  }
  if(observation.provider!==order.provider||observation.planCode!==order.planCode)
    return fail("PAYMENT_PLAN_OR_PROVIDER_MISMATCH");
  if(observation.currency!==quote.currency||
     !Number.isSafeInteger(observation.amountMinor)||
     observation.amountMinor!==quote.amountMinor)
    return fail("PAYMENT_AMOUNT_MISMATCH");
  if(observation.status!=="settled")return fail("PAYMENT_NOT_SETTLED");
  if(!Number.isSafeInteger(observation.refundedMinor)||
     observation.refundedMinor!==0||observation.disputed!==false)
    return fail("PAYMENT_REVERSAL_OR_DISPUTE");
  if(typeof observation.providerPaymentId!=="string"||
     observation.providerPaymentId.length===0)
    return fail("PAYMENT_PROVIDER_ID_MISSING");
  if(typeof observation.settledAt!=="string"||
     !Number.isFinite(Date.parse(observation.settledAt)))
    return fail("PAYMENT_SETTLEMENT_TIME_INVALID");
  return Object.freeze({
    consistent:true,reason:"SETTLEMENT_FIELDS_CONSISTENT",
    // Use as a uniqueness scope only AFTER provider authentication and
    // database uniqueness checks. This is never a license token.
    deduplicationKey:order.provider+":"+observation.providerPaymentId
  });
}
