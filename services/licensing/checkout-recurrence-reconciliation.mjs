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
    // Reconcile a specific charge using TWO independent authenticated PicPay
    // reads: first the subscription membership/plan/charge list, then GET charge.
    // A webhook never activates paid access, even when its hint says PAID.
    async verifyChargeForSubscription({merchantSubscriptionId,merchantChargeId,providerChargeId}){
      for(const id of [merchantSubscriptionId,merchantChargeId,providerChargeId])
        if(typeof id!=="string"||!uuid.test(id))
          throw new Error("RECURRING_CHARGE_ID_INVALID");
      if(typeof provider.getChargeReceipt!=="function"||
         typeof store.recordVerifiedChargeReceipt!=="function")
        throw new Error("RECURRING_CHARGE_VERIFIER_NOT_CONFIGURED");
      const bound=await store.readForReconciliation(merchantSubscriptionId);
      if(!bound||!uuid.test(bound.providerSubscriptionId??"")||
         !uuid.test(bound.providerPlanId??"")||
         !Number.isSafeInteger(bound.expectedAmountMinor))
        throw new Error("RECURRING_CHARGE_SUBSCRIPTION_NOT_FOUND");
      const snapshot=await provider.getSubscriptionForReconciliation(bound.providerSubscriptionId);
      if(snapshot.providerSubscriptionId!==bound.providerSubscriptionId||
         snapshot.providerPlanId!==bound.providerPlanId||
         snapshot.planAmountMinor!==bound.expectedAmountMinor||
         snapshot.billingCycle!=="MONTHLY" ||
         !snapshot.charges?.some(c=>c.providerChargeId===providerChargeId &&
            c.amountMinor===bound.expectedAmountMinor))
        throw new Error("RECURRING_CHARGE_NOT_BOUND_TO_PLAN");
      await store.recordProviderSnapshot({merchantSubscriptionId,snapshot});
      const receipt=await provider.getChargeReceipt({
        merchantChargeId,expectedProviderChargeId:providerChargeId
      });
      if(receipt.providerChargeId!==providerChargeId||
         receipt.merchantChargeId!==merchantChargeId)
        throw new Error("RECURRING_CHARGE_RECEIPT_BINDING_INVALID");
      const result=await store.recordVerifiedChargeReceipt({
        merchantSubscriptionId,providerPlanId:bound.providerPlanId,receipt
      });
      return Object.freeze({
        merchantSubscriptionId,providerChargeId,merchantChargeId,
        status:result.status,paymentObservedAtProvider:result.paymentObservedAtProvider,
        licenseActivated:false
      });
    },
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
