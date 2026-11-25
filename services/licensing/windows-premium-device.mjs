import {createHash,createPublicKey,randomBytes,randomUUID,verify} from "node:crypto";
import {deviceChallengeMessage,DEVICE_PROOF_VERSION} from "./device-proof.mjs";

// GAIA Windows TEST-only device proof; NOT wired to public routes or license
// token issuer. Device enrollment/hardware attestation is a separate,
 // audited prerequisite. A DB entitlement is not itself a signed license.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEVICE=/^[a-f0-9]{64}$/;
const SIGNATURE=/^[A-Za-z0-9_-]{86}$/;
const validIdentity=x=>x?.verified===true&&
  x?.tenantMembershipVerified===true&&UUID.test(x.tenantId??"")&&
  UUID.test(x.userId??"");
const ISSUE=[
  "INSERT INTO gaia_licensing.windows_provider_device_challenges",
  "(challenge_id,order_id,tenant_id,buyer_id,device_id,nonce,expires_at)",
  "SELECT $1,o.order_id,o.tenant_id,o.buyer_id,k.device_id,$4,",
  "date_trunc('milliseconds',now()+interval '3 minutes')",
  "FROM gaia_licensing.windows_provider_orders o",
  "JOIN gaia_licensing.windows_provider_receipts r ON r.order_id=o.order_id",
  "AND r.tenant_id=o.tenant_id AND r.buyer_id=o.buyer_id",
  "AND r.provider=o.provider AND r.environment=o.environment",
  "AND r.plan_code=o.plan_code AND r.amount_minor=o.amount_minor",
  "JOIN gaia_licensing.wallet_device_keys k ON k.tenant_id=o.tenant_id",
  "AND k.device_id=$3 AND k.revoked_at IS NULL",
  "AND k.hardware_attestation_verified_at IS NOT NULL",
  "JOIN gaia_licensing.account_memberships m ON m.user_id=o.buyer_id",
  "AND m.tenant_id=o.tenant_id AND m.state='active'",
  "LEFT JOIN gaia_licensing.wallet_device_bindings b ON b.tenant_id=o.tenant_id",
  "LEFT JOIN gaia_licensing.wallet_entitlements legacy ON legacy.tenant_id=o.tenant_id",
  "AND legacy.state='active' AND legacy.active_until>now()",
  "WHERE o.order_id=$2 AND o.tenant_id=$5 AND o.buyer_id=$6",
  "AND o.status='paid' AND o.environment='test'",
  "AND r.state='settled' AND r.refunded_minor=0 AND legacy.tenant_id IS NULL",
  "AND (b.tenant_id IS NULL OR b.device_id=k.device_id)",
  "RETURNING expires_at"
].join(" ");
const VERIFY=[
  "SELECT c.nonce,c.expires_at,k.public_key_spki,",
  "o.order_id,o.tenant_id,o.buyer_id,o.plan_code,r.receipt_id",
  "FROM gaia_licensing.windows_provider_device_challenges c",
  "JOIN gaia_licensing.windows_provider_orders o ON o.order_id=c.order_id",
  "AND o.tenant_id=c.tenant_id AND o.buyer_id=c.buyer_id",
  "JOIN gaia_licensing.windows_provider_receipts r ON r.order_id=o.order_id",
  "AND r.tenant_id=o.tenant_id AND r.buyer_id=o.buyer_id",
  "AND r.provider=o.provider AND r.environment=o.environment",
  "AND r.plan_code=o.plan_code AND r.amount_minor=o.amount_minor",
  "JOIN gaia_licensing.wallet_device_keys k ON k.tenant_id=c.tenant_id",
  "AND k.device_id=c.device_id",
  "JOIN gaia_licensing.account_memberships m ON m.user_id=o.buyer_id",
  "AND m.tenant_id=o.tenant_id AND m.state='active'",
  "LEFT JOIN gaia_licensing.wallet_device_bindings b ON b.tenant_id=o.tenant_id",
  "LEFT JOIN gaia_licensing.wallet_entitlements legacy ON legacy.tenant_id=o.tenant_id",
  "AND legacy.state='active' AND legacy.active_until>now()",
  "WHERE c.challenge_id=$1 AND c.order_id=$2 AND c.tenant_id=$3",
  "AND c.buyer_id=$4 AND c.device_id=$5",
  "AND c.consumed_at IS NULL AND c.expires_at>now()",
  "AND o.status='paid' AND o.environment='test'",
  "AND r.state='settled' AND r.refunded_minor=0",
  "AND k.revoked_at IS NULL AND k.hardware_attestation_verified_at IS NOT NULL",
  "AND legacy.tenant_id IS NULL",
  "AND (b.tenant_id IS NULL OR b.device_id=c.device_id)",
  "FOR UPDATE OF c,o,r,k"
].join(" ");
const ENTITLEMENT=[
  "INSERT INTO gaia_licensing.windows_provider_entitlements",
  "(tenant_id,buyer_id,source_order_id,receipt_id,plan_code,device_id,",
  "active_from,active_until,state)",
  "VALUES($1,$2,$3,$4,$5,$6,now(),now()+interval '30 days','active')",
  "ON CONFLICT(tenant_id) DO UPDATE SET",
  "buyer_id=EXCLUDED.buyer_id,source_order_id=EXCLUDED.source_order_id,",
  "receipt_id=EXCLUDED.receipt_id,plan_code=EXCLUDED.plan_code,",
  "active_until=CASE WHEN",
  "gaia_licensing.windows_provider_entitlements.source_order_id=EXCLUDED.source_order_id",
  "THEN gaia_licensing.windows_provider_entitlements.active_until",
  "ELSE GREATEST(now(),gaia_licensing.windows_provider_entitlements.active_until)",
  "+interval '30 days' END,",
  "state='active',updated_at=now()",
  "WHERE gaia_licensing.windows_provider_entitlements.device_id=EXCLUDED.device_id",
  "AND gaia_licensing.windows_provider_entitlements.buyer_id=EXCLUDED.buyer_id",
  "AND gaia_licensing.windows_provider_entitlements.state='active'",
  "RETURNING active_until"
].join(" ");
export function windowsPremiumDeviceProof({pool,enabled=false}={}){
  if(typeof pool?.query!=="function"||typeof pool?.connect!=="function")
    throw Error("WINDOWS_PREMIUM_DB_REQUIRED");
  const allowed=()=>{if(!enabled)throw Error("WINDOWS_PREMIUM_STAGING_DISABLED");};
  const inputs=(identity,orderId,deviceId)=>
    validIdentity(identity)&&UUID.test(orderId??"")&&DEVICE.test(deviceId??"");
  return Object.freeze({
    async issueChallenge({identity,orderId,deviceId}={}){
      allowed();
      if(!inputs(identity,orderId,deviceId))throw Error("WINDOWS_DEVICE_INPUT_INVALID");
      const challengeId=randomUUID(),nonce=randomBytes(32).toString("base64url");
      const r=await pool.query(ISSUE,[
        challengeId,orderId,deviceId,nonce,identity.tenantId,identity.userId
      ]);
      if(r.rowCount!==1)throw Error("WINDOWS_DEVICE_NOT_ENROLLED_OR_UNPAID");
      const expiresAt=new Date(r.rows[0].expires_at);
      if(!Number.isFinite(expiresAt.getTime()))throw Error("WINDOWS_DEVICE_EXPIRY_INVALID");
      return Object.freeze({challengeId,nonce,expiresAt:expiresAt.toISOString(),
        version:DEVICE_PROOF_VERSION,licenseIssued:false});
    },
    async verifyAndActivate({identity,orderId,deviceId,proof}={}){
      allowed();
      if(!inputs(identity,orderId,deviceId)||
         !UUID.test(proof?.challengeId??"")||
         !SIGNATURE.test(proof?.signature??""))return false;
      const client=await pool.connect();let begun=false,discard=false;
      try{
        await client.query("BEGIN");begun=true;
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1, 13))",[identity.tenantId]);
        const match=await client.query(VERIFY,[
          proof.challengeId,orderId,identity.tenantId,identity.userId,deviceId
        ]);
        if(match.rowCount!==1)throw Error("WINDOWS_DEVICE_CHALLENGE_NOT_ACTIVE");
        const row=match.rows[0];
        const bytes=Buffer.from(row.public_key_spki,"base64");
        if(bytes.length<90||bytes.length>256||
           bytes.toString("base64")!==row.public_key_spki||
           createHash("sha256").update(bytes).digest("hex")!==deviceId)
          throw Error("WINDOWS_DEVICE_PUBLIC_KEY_MISMATCH");
        const key=createPublicKey({key:bytes,format:"der",type:"spki"});
        if(key.asymmetricKeyType!=="ec"||
           key.asymmetricKeyDetails?.namedCurve!=="prime256v1")
          throw Error("WINDOWS_DEVICE_KEY_CURVE_INVALID");
        const payload=deviceChallengeMessage({
          challengeId:proof.challengeId,tenantId:identity.tenantId,
          referenceId:orderId,deviceId,nonce:row.nonce,
          expiresAt:new Date(row.expires_at)
        });
        const signature=Buffer.from(proof.signature,"base64url");
        if(signature.length!==64||
           signature.toString("base64url")!==proof.signature||
           !verify("sha256",payload,{key,dsaEncoding:"ieee-p1363"},signature))
          throw Error("WINDOWS_DEVICE_SIGNATURE_REJECTED");
        const consume=await client.query([
          "UPDATE gaia_licensing.windows_provider_device_challenges",
          "SET consumed_at=now()",
          "WHERE challenge_id=$1 AND consumed_at IS NULL AND expires_at>now()",
          "RETURNING challenge_id"
        ].join(" "),[proof.challengeId]);
        if(consume.rowCount!==1)throw Error("WINDOWS_DEVICE_REPLAY_REJECTED");
        const out=await client.query(ENTITLEMENT,[
          identity.tenantId,identity.userId,orderId,
          row.receipt_id,row.plan_code,deviceId
        ]);
        if(out.rowCount!==1)throw Error("WINDOWS_DEVICE_ENTITLEMENT_CONFLICT");
        await client.query("COMMIT");begun=false;
        // This is a staging ledger entry, NOT a signed usable Windows license.
        return Object.freeze({ledgerActive:true,licenseTokenIssued:false});
      }catch{
        if(begun){try{await client.query("ROLLBACK");}catch{discard=true;}}else discard=true;
        return false;
      }finally{client.release(discard);}
    }
  });
}
