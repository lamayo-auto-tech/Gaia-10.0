// Read-only server guard for staged GAIA Windows premium state.
// The actual offline Windows entitlement MUST be a separately signed token;
// a database row or browser redirect is not a client-side license.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEVICE=/^[a-f0-9]{64}$/;
const FREE=Object.freeze({tier:"free",premium:false,licenseTokenIssued:false});
const ACCESS_SQL=[
 "SELECT e.plan_code,e.active_until FROM gaia_licensing.windows_provider_entitlements e",
 "JOIN gaia_licensing.windows_provider_orders o ON o.order_id=e.source_order_id",
 "AND o.tenant_id=e.tenant_id AND o.buyer_id=e.buyer_id AND o.plan_code=e.plan_code",
 "JOIN gaia_licensing.windows_provider_receipts r ON r.receipt_id=e.receipt_id",
 "AND r.order_id=o.order_id AND r.tenant_id=o.tenant_id AND r.buyer_id=o.buyer_id",
 "AND r.provider=o.provider AND r.environment=o.environment",
 "AND r.plan_code=o.plan_code AND r.amount_minor=o.amount_minor",
 "JOIN gaia_licensing.wallet_device_keys k ON k.tenant_id=e.tenant_id",
 "AND k.device_id=e.device_id AND k.revoked_at IS NULL",
 "AND k.hardware_attestation_verified_at IS NOT NULL",
 "JOIN gaia_licensing.account_memberships m ON m.tenant_id=e.tenant_id",
 "AND m.user_id=e.buyer_id AND m.state='active'",
 "LEFT JOIN gaia_licensing.wallet_device_bindings b ON b.tenant_id=e.tenant_id",
 "LEFT JOIN gaia_licensing.wallet_entitlements legacy ON legacy.tenant_id=e.tenant_id",
 "AND legacy.state='active' AND legacy.active_until>now()",
 "WHERE e.tenant_id=$1 AND e.buyer_id=$2 AND e.device_id=$3",
 "AND e.state='active' AND e.active_from<=now() AND e.active_until>now()",
 "AND o.status='paid' AND o.environment='test'",
 "AND r.state='settled' AND r.refunded_minor=0 AND legacy.tenant_id IS NULL",
 "AND (b.tenant_id IS NULL OR b.device_id=e.device_id)",
 "AND EXISTS (SELECT 1 FROM gaia_licensing.windows_provider_device_challenges c",
 " WHERE c.tenant_id=e.tenant_id AND c.buyer_id=e.buyer_id",
 " AND c.order_id=e.source_order_id AND c.device_id=e.device_id",
 " AND c.consumed_at IS NOT NULL AND c.consumed_at<=c.expires_at)",
 "LIMIT 1"
].join(" ");
export function windowsPremiumGuard(pool,{enabled=false}={}){
  if(typeof pool?.query!=="function")throw Error("WINDOWS_GUARD_DB_REQUIRED");
  return Object.freeze({
    async access({identity,deviceId}={}){
      // Safe Free fallback for a feature not launched yet.
      if(!enabled)return FREE;
      if(identity?.verified!==true||identity?.tenantMembershipVerified!==true||
         !UUID.test(identity?.tenantId??"")||!UUID.test(identity?.userId??"")||
         !DEVICE.test(deviceId??""))
        throw Error("WINDOWS_GUARD_UNVERIFIED_IDENTITY");
      // Never grant premium if provider/DB lookup fails.
      let r;
      try{r=await pool.query(ACCESS_SQL,[identity.tenantId,identity.userId,deviceId]);}
      catch{return FREE;}
      if(r.rowCount!==1)return FREE;
      const row=r.rows[0];
      const until=new Date(row?.active_until);
      if(!["starter","pro","studio"].includes(row?.plan_code)||
         !Number.isFinite(until.getTime())||until.getTime()<=Date.now())
        return FREE;
      return Object.freeze({
        tier:row.plan_code,premium:true,
        expiresAt:until.toISOString(),
        licenseTokenIssued:false
      });
    }
  });
}
