// Manual/read-only PicPay Checkout Recurrence reconciliation (sandbox).
// A subscribed plan at PicPay is NOT itself proof of a settled renewal.
// No service worker is authorized to issue a paid license from this module.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function checkoutRecurrenceReconciliation({provider,store}){
  if(typeof provider?.getSubscriptionForReconciliation!=="function"||
     typeof store?.readForReconciliation!=="function"||
     typeof store?.recordProviderSnapshot!=="function")
    throw new Error("RECURRING_RECONCILIATION_NOT_CONFIGURED");
  return Object.freeze({
    async reconcileOne(merchantSubscriptionId){
      if(typeof merchantSubscriptionId!=="string"||!uuid.test(merchantSubscriptionId))
        throw new Error("RECURRING_RECONCILIATION_ID_INVALID");
      const bound=await store.readForReconciliation(merchantSubscriptionId);
      if(!bound||!uuid.test(bound.providerSubscriptionId??"")||
         !uuid.test(bound.merchantSubscriptionId??"")||
         typeof bound.providerPlanId!=="string"||
         !Number.isSafeInteger(bound.expectedAmountMinor))
        throw new Error("RECURRING_NOT_READY_FOR_RECONCILIATION");
      // Provider GET is read-only, OAuth authenticated and response redacted.
      const snapshot=await provider.getSubscriptionForReconciliation(
        bound.providerSubscriptionId);
      if(snapshot.providerSubscriptionId!==bound.providerSubscriptionId)
        throw new Error("RECURRING_PROVIDER_SUBSCRIPTION_MISMATCH");
      const outcome=await store.recordProviderSnapshot({
        merchantSubscriptionId,snapshot
      });
      return Object.freeze({merchantSubscriptionId,
        status:outcome.status,observedCharges:outcome.observedCharges,
        paymentVerified:false,licenseActivated:false});
    }
  });
}
