import { prepareWalletOrder } from "./wallet-order-intent.mjs";

/**
 * Inactive-by-default checkout orchestration.
 * Session authentication and tenant membership MUST be supplied by the GAIA
 * backend after verification, not by trusting browser JSON or desktop fields.
 */
export function createWalletCheckout({store,paymentAdapter,callbackUrl,returnUrl,approvedTermsVersion=null,approvedPrivacyVersion=null,enabled=false}) {
  if(!store || typeof store.registerOrder!=="function" ||
     typeof store.markCreateAttempt!=="function" ||
     typeof paymentAdapter?.create!=="function")
    throw new Error("WALLET_CHECKOUT_NOT_CONFIGURED");
  return Object.freeze({
    async prepareAndCreate({identity,plan,buyer,termsVersion,privacyVersion}) {
      if(!enabled)throw new Error("WALLET_CHECKOUT_DISABLED");
      if(!identity || identity.verified!==true || identity.tenantMembershipVerified!==true)
        throw new Error("WALLET_BUYER_NOT_AUTHENTICATED");
      // Contract versions must be approved in server configuration, not
      // invented by the client. Unapproved legal drafts prevent checkout.
      const isVersion=x=>typeof x==="string" &&
        /^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(x);
      if(!isVersion(approvedTermsVersion)||!isVersion(approvedPrivacyVersion))
        throw new Error("WALLET_LEGAL_DOCUMENTS_NOT_APPROVED");
      if(termsVersion!==approvedTermsVersion || privacyVersion!==approvedPrivacyVersion)
        throw new Error("WALLET_LEGAL_ACCEPTANCE_REQUIRED");
      const order=await prepareWalletOrder({
        store,authenticatedTenantId:identity.tenantId,
        authenticatedUserId:identity.userId,plan,
        termsVersion:approvedTermsVersion,privacyVersion:approvedPrivacyVersion
      });
      if(!(await store.markCreateAttempt(order.referenceId)))
        throw new Error("WALLET_ALREADY_ATTEMPTED");
      try {
        const expiresAt=new Date(Date.now()+15*60*1000).toISOString();
        const result=await paymentAdapter.create({
          referenceId:order.referenceId,
          amountMinor:order.amountMinor,callbackUrl,returnUrl,expiresAt,buyer
        });
        await store.markProviderIntentCreated(order.referenceId,result.paymentUrl);
        return {referenceId:order.referenceId,plan:order.plan,
          amountMinor:order.amountMinor,currency:"BRL",
          paymentUrl:result.paymentUrl,licenseActivated:false};
      } catch {
        // Lost response may still mean provider accepted payment intent.
        // Never automatically retry creation; reconcile the same reference.
        await store.markCreateUncertain(order.referenceId);
        return {referenceId:order.referenceId,
          status:"reconciliation_required",licenseActivated:false};
      }
    }
  });
}
