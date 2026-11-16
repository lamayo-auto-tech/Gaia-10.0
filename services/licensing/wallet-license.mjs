import { issueLicense } from "./crypto.mjs";

/**
 * Wallet licensing boundary. Not wired to an unauthenticated HTTP endpoint.
 * A paid status is insufficient: wallet_orders.binding_verified_at must be
 * populated by a future independent audited settlement process.
 */
export function createWalletLicenseIssuer({store, signingPrivateKey, now=()=>Date.now()}) {
  if(typeof store?.bindPaidWalletDevice!=="function" ||
     typeof signingPrivateKey!=="string" || signingPrivateKey.length<64)
    throw new Error("WALLET_LICENSE_ISSUER_NOT_CONFIGURED");
  return Object.freeze({
    async issue({identity,referenceId,deviceId}) {
      if(!identity || identity.verified!==true || identity.tenantMembershipVerified!==true ||
         !/^[0-9a-f-]{36}$/i.test(identity.tenantId??"") ||
         !/^[0-9a-f-]{36}$/i.test(identity.userId??""))
        throw new Error("WALLET_LICENSE_IDENTITY_NOT_VERIFIED");
      if(!/^[0-9a-f-]{36}$/i.test(referenceId??"") ||
         !/^[a-f0-9]{64}$/.test(deviceId??""))
        throw new Error("WALLET_LICENSE_INPUT_INVALID");
      const row=await store.bindPaidWalletDevice({
        referenceId, tenantId:identity.tenantId,
        buyerId:identity.userId, deviceId
      });
      if(!row)throw new Error("WALLET_SUBSCRIPTION_NOT_VERIFIED");
      const nowSeconds=Math.floor(now()/1000);
      const paidUntil=Math.floor(new Date(row.billing_period_end).getTime()/1000);
      if(!Number.isSafeInteger(paidUntil) || paidUntil<=nowSeconds)
        throw new Error("WALLET_SUBSCRIPTION_EXPIRED");
      const token=issueLicense({
        orderId:referenceId, plan:row.plan_code,
        deviceId, paidUntil, keyPem:signingPrivateKey,
        now:nowSeconds
      });
      return Object.freeze({
        token,plan:row.plan_code,referenceId,
        expiresAt:new Date(Math.min(paidUntil,nowSeconds+72*3600)*1000).toISOString()
      });
    }
  });
}
