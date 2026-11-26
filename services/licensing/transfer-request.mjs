import {randomUUID} from "node:crypto";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sha256=/^[a-f0-9]{64}$/;
const reasonCodes=new Set(["new_computer","old_computer_lost","hardware_failure"]);
/**
 * Does NOT perform a transfer. Only queues an auditable request after an
 * independently proven, recent step-up authentication. No public HTTP route
 * is registered for this module until an AAL2 verifier is implemented.
 */
export function createDeviceTransferRequests({pool,now=()=>Date.now()}) {
  if(typeof pool?.connect!=="function" || typeof now!=="function")
    throw new Error("DEVICE_TRANSFER_NOT_CONFIGURED");
  function ownerWithFreshMfa(identity) {
    if(identity?.verified!==true || identity?.tenantMembershipVerified!==true ||
       identity?.role!=="owner" || identity?.mfaVerified!==true ||
       identity?.authMethod!=="supabase_aal2_verified" ||
       !uuid.test(identity.tenantId??"") || !uuid.test(identity.userId??""))
      return false;
    const verifiedAt=Date.parse(identity.mfaVerifiedAt??"");
    const time=now();
    return Number.isFinite(verifiedAt) &&
      verifiedAt<=time && verifiedAt>=time-5*60*1000;
  }
  async function transaction(action) {
    const client=await pool.connect();
    let discard=false;
    try {
      await client.query("BEGIN");
      const result=await action(client);
      await client.query("COMMIT");
      return result;
    } catch(error) {
      try {await client.query("ROLLBACK");}catch{discard=true;}
      throw error;
    } finally {client.release(discard);}
  }
  return Object.freeze({
    async request({identity,fromDeviceId,toDeviceId,reasonCode}) {
      if(!ownerWithFreshMfa(identity))
        throw new Error("DEVICE_TRANSFER_STEP_UP_REQUIRED");
      if(!sha256.test(fromDeviceId??"") || !sha256.test(toDeviceId??"") ||
         fromDeviceId===toDeviceId || !reasonCodes.has(reasonCode))
        throw new Error("DEVICE_TRANSFER_INVALID_REQUEST");
      return transaction(async client=>{
        // Hold the existing binding and its attested key while checking the
        // active entitlement, owner membership and source device. This request
        // does not edit or revoke any of those records.
        const verified=await client.query(
          `SELECT b.device_id
           FROM gaia_licensing.wallet_device_bindings b
           JOIN gaia_licensing.wallet_device_keys k
             ON k.tenant_id=b.tenant_id AND k.device_id=b.device_id
             AND k.revoked_at IS NULL
             AND k.hardware_attestation_verified_at IS NOT NULL
           JOIN gaia_licensing.account_memberships m
             ON m.tenant_id=b.tenant_id AND m.user_id=$2
             AND m.role='owner' AND m.state='active'
           WHERE b.tenant_id=$1 AND b.device_id=$3
             AND EXISTS (
               SELECT 1 FROM gaia_licensing.wallet_orders o
               WHERE o.tenant_id=b.tenant_id AND o.buyer_id=$2
                 AND o.status='paid' AND o.binding_verified_at IS NOT NULL
                 AND o.billing_period_end>now()
             )
           FOR UPDATE OF b,k,m`,
          [identity.tenantId,identity.userId,fromDeviceId]
        );
        if(verified.rowCount!==1)
          throw new Error("DEVICE_TRANSFER_NOT_ELIGIBLE");
        const id=randomUUID();
        const result=await client.query(
          `INSERT INTO gaia_licensing.wallet_device_transfer_requests
            (request_id,tenant_id,requested_by,from_device_id,to_device_id,
             reason_code,step_up_verified_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           RETURNING request_id,status,created_at`,
          [id,identity.tenantId,identity.userId,fromDeviceId,toDeviceId,
           reasonCode,new Date(identity.mfaVerifiedAt)]
        );
        if(result.rowCount!==1)throw new Error("DEVICE_TRANSFER_NOT_SAVED");
        await client.query(
          `INSERT INTO gaia_licensing.wallet_device_transfer_audit
            (request_id,tenant_id,actor_id,actor_type,action)
           VALUES ($1,$2,$3,'owner','requested')`,
          [id,identity.tenantId,identity.userId]
        );
        return Object.freeze({
          requestId:id,status:"requested",licenseMoved:false,
          hardwareAttestationVerified:false,requiresManualReview:true
        });
      });
    },
    async cancel({identity,requestId}) {
      if(!ownerWithFreshMfa(identity))
        throw new Error("DEVICE_TRANSFER_STEP_UP_REQUIRED");
      if(!uuid.test(requestId??""))
        throw new Error("DEVICE_TRANSFER_INVALID_REQUEST");
      return transaction(async client=>{
        const request=await client.query(
          `SELECT r.request_id
           FROM gaia_licensing.wallet_device_transfer_requests r
           JOIN gaia_licensing.account_memberships m
             ON m.tenant_id=r.tenant_id AND m.user_id=$3
             AND m.state='active' AND m.role='owner'
           WHERE r.request_id=$1 AND r.tenant_id=$2
             AND r.requested_by=$3 AND r.status='requested'
           FOR UPDATE OF r,m`,
          [requestId,identity.tenantId,identity.userId]
        );
        if(request.rowCount!==1)throw new Error("DEVICE_TRANSFER_CANNOT_CANCEL");
        const changed=await client.query(
          `UPDATE gaia_licensing.wallet_device_transfer_requests
           SET status='cancelled',updated_at=now()
           WHERE request_id=$1 AND status='requested'
           RETURNING request_id`,[requestId]
        );
        if(changed.rowCount!==1)throw new Error("DEVICE_TRANSFER_CANNOT_CANCEL");
        await client.query(
          `INSERT INTO gaia_licensing.wallet_device_transfer_audit
             (request_id,tenant_id,actor_id,actor_type,action)
           VALUES ($1,$2,$3,'owner','cancelled')`,
          [requestId,identity.tenantId,identity.userId]
        );
        return Object.freeze({requestId,status:"cancelled",licenseMoved:false});
      });
    }
  });
}
