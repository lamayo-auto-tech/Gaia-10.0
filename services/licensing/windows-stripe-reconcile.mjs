import { assessStripeWindowsReceipt } from "./stripe-windows-contract.mjs";

// Read-only Stripe TEST settlement reconciliation. Never trusts the webhook
// payload or browser redirect. No charge creation, provider mutations,
// database writes or Premium grants in this module.
const id=v=>typeof v==="string"?v:v?.id;
const validOrder=order=>order?.provider==="stripe"&&order.environment==="test"&&
  typeof order.providerReference==="string"&&
  /^cs_test_[A-Za-z0-9_]{5,240}$/.test(order.providerReference)&&
  typeof order.orderId==="string"&&typeof order.ownerId==="string";

export function stripeWindowsReadOnlyReconciler(stripe){
  if(!stripe?.checkout?.sessions?.retrieve||
     !stripe.checkout.sessions.listLineItems||
     !stripe?.paymentIntents?.retrieve||
     !stripe?.charges?.retrieve)
    throw Error("STRIPE_WINDOWS_READ_PROVIDER_REQUIRED");
  return Object.freeze({
    /** order MUST be loaded from the private, authenticated order ledger. */
    async inspect(order){
      if(!validOrder(order))throw Error("STRIPE_WINDOWS_ORDER_UNTRUSTED");
      let session,paymentIntent,charge,lineItems;
      try{
        session=await stripe.checkout.sessions.retrieve(order.providerReference);
        // A payment still pending must not be interpreted as a failure
        // or trigger a duplicate Checkout Session.
        if(session?.livemode!==false ||
           session.id!==order.providerReference)
          return Object.freeze({verified:false,state:"needs_review",
            reason:"STRIPE_SESSION_INVALID",grantsLicense:false});
        if(session.status!=="complete"||session.payment_status!=="paid")
          return Object.freeze({verified:false,state:"pending",
            reason:"STRIPE_PAYMENT_NOT_COMPLETE",grantsLicense:false});
        const piId=id(session.payment_intent);
        if(typeof piId!=="string"||!/^pi_[A-Za-z0-9_]{5,240}$/.test(piId))
          return Object.freeze({verified:false,state:"needs_review",
            reason:"STRIPE_PAYMENT_INTENT_MISSING",grantsLicense:false});
        [paymentIntent,lineItems]=await Promise.all([
          stripe.paymentIntents.retrieve(piId),
          stripe.checkout.sessions.listLineItems(session.id,{limit:2})
        ]);
        const chargeId=id(paymentIntent?.latest_charge);
        if(typeof chargeId!=="string"||
           !/^ch_[A-Za-z0-9_]{5,240}$/.test(chargeId))
          return Object.freeze({verified:false,state:"needs_review",
            reason:"STRIPE_CHARGE_MISSING",grantsLicense:false});
        charge=await stripe.charges.retrieve(chargeId);
      }catch{
        return Object.freeze({verified:false,state:"retry",
          reason:"STRIPE_PROVIDER_READ_FAILED",grantsLicense:false});
      }
      const result=assessStripeWindowsReceipt({
        order,session,paymentIntent,charge,lineItems
      });
      if(!result.consistent)return Object.freeze({
        verified:false,state:"needs_review",
        reason:result.reason,grantsLicense:false
      });
      return Object.freeze({
        verified:true,state:"settled",
        provider:"stripe",environment:"test",
        orderId:order.orderId,providerReference:session.id,
        providerPaymentId:charge.id,
        amountMinor:charge.amount_captured,currency:"BRL",
        refundedMinor:0,disputed:false,
        settledAt:new Date(charge.created*1000).toISOString(),
        deduplicationKey:result.deduplicationKey,
        // Persist in private DB and validate device/entitlement separately.
        grantsLicense:false
      });
    }
  });
}
