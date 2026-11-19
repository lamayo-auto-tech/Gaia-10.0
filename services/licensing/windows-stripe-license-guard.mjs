import {
  verifyGaiaWindowsLicense
} from "./windows-signed-license.mjs";

// Private backend subscription gate. TEST ONLY. This does not return a
// commercial Premium access token, so it cannot accidentally enable live
// billing or an offline paid feature in GAIA 1.5 stable.
const FREE=Object.freeze({
  tier:"free",premium:false,testEntitlementVerified:false
});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEVICE=/^[a-f0-9]{64}$/;
const SELECT=[
  "SELECT e.entitlement_id,e.plan_code,e.active_until",
  "FROM gaia_licensing.windows_stripe_signed_entitlements e",
  "JOIN gaia_licensing.windows_stripe_subscription_orders o",
  "ON o.order_id=e.order_id AND o.tenant_id=e.tenant_id",
  "AND o.buyer_id=e.buyer_id AND o.plan_code=e.plan_code",
  "JOIN gaia_licensing.windows_stripe_paid_invoices i",
  "ON i.invoice_id=e.invoice_id AND i.order_id=o.order_id",
  "AND i.tenant_id=o.tenant_id AND i.buyer_id=o.buyer_id",
  "AND i.plan_code=o.plan_code AND i.amount_minor=o.amount_minor",
  "JOIN gaia_licensing.wallet_device_keys k",
  "ON k.tenant_id=e.tenant_id AND k.device_id=e.device_id",
  "AND k.revoked_at IS NULL AND k.hardware_attestation_verified_at IS NOT NULL",
  "JOIN gaia_licensing.account_memberships m",
  "ON m.tenant_id=e.tenant_id AND m.user_id=e.buyer_id",
  "AND m.state='active'",
  "WHERE e.entitlement_id=$1 AND e.invoice_id=$2",
  "AND e.tenant_id=$3 AND e.buyer_id=$4 AND e.device_id=$5",
  "AND e.state='active' AND e.active_from<=now()",
  "AND e.active_until>now() AND o.state='active' AND o.environment='test'",
  "AND o.paid_through>now() AND i.state='settled'",
  "AND i.environment='test' AND i.paid_through>now()",
  "AND e.signed_license_sha256=$6",
  "AND e.signed_license_token=$7",
  "LIMIT 1"
].join(" ");
export function gaiaStripeTestLicenseGuard({
  pool,trustedPublicKeyPem,expectedFingerprint,enabled=false
}={}){
  if(typeof pool?.query!=="function")
    throw Error("GAIA_TEST_LICENSE_GUARD_DB_REQUIRED");
  return Object.freeze({
    async inspect({identity,deviceId,licenseToken}={}){
      if(!enabled)return FREE;
      if(identity?.verified!==true||identity?.tenantMembershipVerified!==true||
         !UUID.test(identity.userId??"")||!UUID.test(identity.tenantId??"")||
         !DEVICE.test(deviceId??""))
        return FREE;
      const proof=verifyGaiaWindowsLicense(licenseToken,{
        trustedPublicKeyPem,expectedFingerprint,
        tenantId:identity.tenantId,buyerId:identity.userId,
        deviceId,expectedEnvironment:"test"
      });
      if(!proof.valid||!proof.requiresOnlineRevocationCheck)return FREE;
      let rows;
      try {
        const {createHash}=await import("node:crypto");
        const hash=createHash("sha256").update(licenseToken).digest("hex");
        rows=await pool.query(SELECT,[
          proof.licenseId,proof.invoiceId,identity.tenantId,identity.userId,
          deviceId,hash,licenseToken
        ]);
      } catch {return FREE;}
      if(rows?.rowCount!==1||rows.rows[0]?.plan_code!==proof.signedTier||
         new Date(rows.rows[0].active_until).getTime()<=Date.now())
        return FREE;
      // TEST-only result: business access is not enabled in production.
      return Object.freeze({
        tier:"free",premium:false,
        signedTier:proof.signedTier,
        testEntitlementVerified:true,
        expiresAt:proof.expiresAt
      });
    }
  });
}
