import {randomUUID} from "node:crypto";
import {planAmount} from "./catalog.mjs";

// Server-only, staging-only orchestration. No HTTP listener and NO direct
// connection to the GAIA desktop. The provider owns renewal scheduling.
// GAIA never charges the same renewal independently or grants a license
// until a separate verified charge/entitlement reconciler is approved.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const policy=/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/;

export function checkoutRecurrenceWorkflow({
  store,provider,providerPlanIds,
  approvedTermsVersion=null,approvedPrivacyVersion=null,
  sandboxWritesApproved=false
}) {
  if(!store || typeof store.registerIntent!=="function" ||
     typeof store.claimCreateAttempt!=="function" ||
     typeof store.markProviderCreated!=="function" ||
     typeof store.markUncertain!=="function" ||
     typeof store.readTenantSubscription!=="function" ||
     typeof store.claimCancellation!=="function" ||
     typeof store.markCancellationConfirmed!=="function" ||
     typeof provider?.createSubscription!=="function" ||
     typeof provider?.cancelSubscription!=="function" ||
     !providerPlanIds || typeof providerPlanIds!=="object")
    throw new Error("RECURRING_WORKFLOW_NOT_CONFIGURED");

  function verified(identity,{mfa=false}={}) {
    return identity?.verified===true && identity.emailVerified===true &&
      identity.tenantMembershipVerified===true &&
      ["owner","billing_admin"].includes(identity.tenantRole) &&
      uuid.test(identity.tenantId??"") && uuid.test(identity.userId??"") &&
      (!mfa || identity.recentMfaVerified===true);
  }
  function enabled() {
    if(sandboxWritesApproved!==true)throw new Error("RECURRING_BILLING_DISABLED");
  }
  async function subscribe({identity,planCode,customer,temporaryCardToken,
    acceptedTermsVersion,acceptedPrivacyVersion,consentToRecurringCharges}) {
    enabled();
    if(!verified(identity) || consentToRecurringCharges!==true)
      throw new Error("RECURRING_CONSENT_OR_IDENTITY_REQUIRED");
    if(!policy.test(approvedTermsVersion??"") ||
       !policy.test(approvedPrivacyVersion??"") ||
       acceptedTermsVersion!==approvedTermsVersion ||
       acceptedPrivacyVersion!==approvedPrivacyVersion)
      throw new Error("RECURRING_POLICY_APPROVAL_REQUIRED");
    const amountMinor=planAmount(planCode);
    const planId=providerPlanIds[planCode];
    if(!uuid.test(planId??""))throw new Error("RECURRING_PROVIDER_PLAN_NOT_APPROVED");
    const merchantSubscriptionId=randomUUID();
    // Persist id + immutable server-derived price BEFORE any provider request.
    await store.registerIntent({merchantSubscriptionId,
      tenantId:identity.tenantId,buyerId:identity.userId,
      planCode,providerPlanId:planId,amountMinor,
      termsVersion:approvedTermsVersion,privacyVersion:approvedPrivacyVersion
    });
    if(!(await store.claimCreateAttempt(merchantSubscriptionId)))
      throw new Error("RECURRING_CREATE_CLAIM_FAILED");
    try {
      const result=await provider.createSubscription({
        customer,temporaryCardToken,planId,merchantSubscriptionId
      });
      await store.markProviderCreated(merchantSubscriptionId,{
        providerSubscriptionId:result.subscriptionId,
        nextBillingAt:result.nextBillingDate
      });
      return Object.freeze({merchantSubscriptionId,
        providerSubscriptionId:result.subscriptionId,
        status:"pending_reconciliation",licenseActivated:false});
    } catch {
      // Provider might have accepted this request before the network failed.
      // Never re-run POST automatically with the same or another id.
      await store.markUncertain(merchantSubscriptionId);
      return Object.freeze({merchantSubscriptionId,
        status:"manual_reconciliation_required",licenseActivated:false});
    }
  }
  async function cancel({identity,merchantSubscriptionId}) {
    enabled();
    if(!verified(identity,{mfa:true}) || !uuid.test(merchantSubscriptionId??""))
      throw new Error("RECURRING_CANCELLATION_NOT_AUTHORIZED");
    const current=await store.readTenantSubscription({
      tenantId:identity.tenantId,merchantSubscriptionId
    });
    if(!current || !uuid.test(current.providerSubscriptionId??""))
      throw new Error("RECURRING_SUBSCRIPTION_NOT_FOUND");
    if(!(await store.claimCancellation({
      tenantId:identity.tenantId,merchantSubscriptionId
    })))throw new Error("RECURRING_CANCELLATION_ALREADY_REQUESTED");
    try {
      await provider.cancelSubscription(current.providerSubscriptionId);
      await store.markCancellationConfirmed(merchantSubscriptionId);
      return Object.freeze({merchantSubscriptionId,
        status:"cancelled_at_provider",licenseActivated:false});
    }catch{
      return Object.freeze({merchantSubscriptionId,
        status:"cancellation_requires_reconciliation",licenseActivated:false});
    }
  }
  return Object.freeze({subscribe,cancel});
}
