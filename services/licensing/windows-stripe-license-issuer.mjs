import {
  randomUUID,randomBytes,createHash,createPublicKey,verify
} from "node:crypto";
import {
  GAIA_LICENSE_FORMAT,signGaiaWindowsLicense
} from "./windows-signed-license.mjs";
import {deviceChallengeMessage} from "./device-proof.mjs";

// TEST-only transaction-bound license issuer. Private backend ONLY.
// Requires provider-reconciled invoice plus attested P-256 device proof.
// No HTTP handler is installed; caller MUST enforce authenticated JWT identity.
// Key belongs to server secret manager and must NEVER be exported to GAIA.exe.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEVICE=/^[0-9a-f]{64}$/;
const SIG=/^[A-Za-z0-9_-]{86}$/;
const INVOICE=/^in_[A-Za-z0-9_]{5,}$/;
const valid=(identity,orderId,invoiceId,deviceId)=>
  identity?.verified===true&&identity?.tenantMembershipVerified===true&&
  UUID.test(identity.userId??"")&&UUID.test(identity.tenantId??"")&&
  UUID.test(orderId??"")&&INVOICE.test(invoiceId??"")&&
  DEVICE.test(deviceId??"");
const eligibility=[
  "SELECT o.order_id,o.tenant_id,o.buyer_id,o.plan_code,o.paid_through,",
  "i.invoice_id,i.paid_through AS invoice_paid_through,",
  "i.last_reconciled_at,k.public_key_spki,k.device_id",
  "FROM gaia_licensing.windows_stripe_subscription_orders o",
  "JOIN gaia_licensing.windows_stripe_paid_invoices i",
  "ON i.order_id=o.order_id AND i.tenant_id=o.tenant_id",
  "AND i.buyer_id=o.buyer_id AND i.plan_code=o.plan_code",
  "AND i.amount_minor=o.amount_minor",
  "JOIN gaia_licensing.account_memberships m ON m.user_id=o.buyer_id",
  "AND m.tenant_id=o.tenant_id AND m.state='active'",
  "JOIN gaia_licensing.wallet_device_keys k ON k.tenant_id=o.tenant_id",
  "AND k.device_id=$5 AND k.revoked_at IS NULL",
  "AND k.hardware_attestation_verified_at IS NOT NULL",
  "WHERE o.order_id=$1 AND i.invoice_id=$2 AND o.tenant_id=$3",
  "AND o.buyer_id=$4 AND o.environment='test' AND o.state='active'",
  "AND o.paid_through>now() AND i.environment='test'",
  "AND i.state='settled' AND i.paid_through>now()",
  "AND i.last_reconciled_at>now()-interval '15 minutes'",
  "AND o.plan_code IN ('starter','pro','studio')"
].join(" ");
const readChallenge=[
  "SELECT c.nonce,c.expires_at,c.challenge_id,c.consumed_at,",
  "k.public_key_spki,",
  "o.order_id,o.tenant_id,o.buyer_id,o.plan_code,",
  "i.invoice_id,i.paid_through AS invoice_paid_through,o.paid_through",
  "FROM gaia_licensing.windows_stripe_device_challenges c",
  "JOIN gaia_licensing.windows_stripe_subscription_orders o",
  "ON o.order_id=c.order_id AND o.tenant_id=c.tenant_id",
  "AND o.buyer_id=c.buyer_id",
  "JOIN gaia_licensing.windows_stripe_paid_invoices i",
  "ON i.invoice_id=c.invoice_id AND i.order_id=o.order_id",
  "AND i.tenant_id=o.tenant_id AND i.buyer_id=o.buyer_id",
  "AND i.plan_code=o.plan_code AND i.amount_minor=o.amount_minor",
  "JOIN gaia_licensing.wallet_device_keys k ON k.tenant_id=c.tenant_id",
  "AND k.device_id=c.device_id AND k.revoked_at IS NULL",
  "AND k.hardware_attestation_verified_at IS NOT NULL",
  "JOIN gaia_licensing.account_memberships m",
  "ON m.user_id=c.buyer_id AND m.tenant_id=c.tenant_id AND m.state='active'",
  "WHERE c.challenge_id=$1 AND c.order_id=$2 AND c.invoice_id=$3",
  "AND c.tenant_id=$4 AND c.buyer_id=$5 AND c.device_id=$6",
  "AND c.consumed_at IS NULL AND c.expires_at>now()",
  "AND o.state='active' AND o.environment='test' AND o.paid_through>now()",
  "AND i.state='settled' AND i.environment='test' AND i.paid_through>now()",
  "AND i.last_reconciled_at>now()-interval '15 minutes'",
  "FOR UPDATE OF c,o,i,k"
].join(" ");
export function stripeWindowsSignedLicensing({pool,privateKeyPem,enabled=false}={}){
  if(typeof pool?.query!=="function"||typeof pool?.connect!=="function")
    throw Error("GAIA_LICENSE_DB_REQUIRED");
  const active=()=>{if(!enabled)throw Error("GAIA_LICENSE_ISSUER_DISABLED");};
  return Object.freeze({
    async issueChallenge({identity,orderId,invoiceId,deviceId}={}){
      active();
      if(!valid(identity,orderId,invoiceId,deviceId))
        throw Error("GAIA_LICENSE_CHALLENGE_IDENTITY_INVALID");
      const challengeId=randomUUID();
      const nonce=randomBytes(32).toString("base64url");
      const sql=[
        "INSERT INTO gaia_licensing.windows_stripe_device_challenges",
        "(challenge_id,order_id,invoice_id,tenant_id,buyer_id,device_id,nonce,expires_at)",
        "SELECT $1,o.order_id,i.invoice_id,o.tenant_id,o.buyer_id,k.device_id,",
        "$6,date_trunc('milliseconds',now()+interval '3 minutes')",
        "FROM (",eligibility,") o",
        // eligibility already joins invoice and key and aliases are not
        // accessible here; use source rows from its projection.
        "JOIN gaia_licensing.windows_stripe_paid_invoices i",
        "ON i.invoice_id=o.invoice_id AND i.order_id=o.order_id",
        "JOIN gaia_licensing.wallet_device_keys k",
        "ON k.tenant_id=o.tenant_id AND k.device_id=o.device_id",
        "WHERE NOT EXISTS (",
        "SELECT 1 FROM gaia_licensing.windows_stripe_signed_entitlements e",
        "WHERE e.invoice_id=i.invoice_id AND e.tenant_id=o.tenant_id",
        "AND e.device_id=k.device_id AND e.state='active')",
        "RETURNING expires_at"
      ].join(" ");
      const r=await pool.query(sql,[
        challengeId,orderId,invoiceId,identity.tenantId,deviceId,nonce,
        identity.userId
      ]);
      if(r.rowCount!==1)throw Error("GAIA_LICENSE_NO_SETTLED_INVOICE_OR_ATTESTED_DEVICE");
      const until=new Date(r.rows[0].expires_at);
      if(!Number.isFinite(until.getTime()))
        throw Error("GAIA_LICENSE_CHALLENGE_EXPIRY_INVALID");
      return Object.freeze({challengeId,nonce,
        expiresAt:until.toISOString(),version:"gaia-device-p256-v1"});
    },
    async verifyAndIssue({identity,orderId,invoiceId,deviceId,proof}={}){
      active();
      if(!valid(identity,orderId,invoiceId,deviceId)||
         !UUID.test(proof?.challengeId??"")||
         !SIG.test(proof?.signature??""))
        throw Error("GAIA_LICENSE_PROOF_INVALID");
      const client=await pool.connect();let begun=false;
      try{
        await client.query("BEGIN");begun=true;
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1,16))",
          [identity.tenantId]);
        const q=await client.query(readChallenge,[
          proof.challengeId,orderId,invoiceId,identity.tenantId,
          identity.userId,deviceId
        ]);
        if(q.rowCount!==1)throw Error("GAIA_LICENSE_CHALLENGE_UNAVAILABLE");
        const row=q.rows[0];
        const spki=Buffer.from(row.public_key_spki,"base64");
        if(spki.length<90||spki.length>256||
           spki.toString("base64")!==row.public_key_spki||
           createHash("sha256").update(spki).digest("hex")!==deviceId)
          throw Error("GAIA_LICENSE_DEVICE_KEY_INVALID");
        const key=createPublicKey({key:spki,format:"der",type:"spki"});
        if(key.asymmetricKeyType!=="ec"||
           key.asymmetricKeyDetails?.namedCurve!=="prime256v1")
          throw Error("GAIA_LICENSE_DEVICE_CURVE_INVALID");
        const message=deviceChallengeMessage({
          challengeId:proof.challengeId,tenantId:identity.tenantId,
          referenceId:orderId,deviceId,nonce:row.nonce,
          expiresAt:new Date(row.expires_at)
        });
        const signature=Buffer.from(proof.signature,"base64url");
        if(signature.length!==64||
           signature.toString("base64url")!==proof.signature||
           !verify("sha256",message,{key,dsaEncoding:"ieee-p1363"},signature))
          throw Error("GAIA_LICENSE_DEVICE_SIGNATURE_REJECTED");
        const existing=await client.query([
          "SELECT 1 FROM gaia_licensing.windows_stripe_signed_entitlements",
          "WHERE invoice_id=$1 AND tenant_id=$2 AND device_id=$3",
          "LIMIT 1 FOR UPDATE"
        ].join(" "),[invoiceId,identity.tenantId,deviceId]);
        if(existing.rowCount)
          throw Error("GAIA_LICENSE_INVOICE_ALREADY_ISSUED");
        const clock=await client.query("SELECT now() AS server_now");
        const instant=new Date(clock.rows[0]?.server_now);
        const end=new Date(Math.min(new Date(row.invoice_paid_through).getTime(),
                                    new Date(row.paid_through).getTime()));
        if(!Number.isFinite(end.getTime())||end.getTime()<=instant.getTime()||
           end.getTime()-instant.getTime()>32*86400*1000)
          throw Error("GAIA_LICENSE_PAID_PERIOD_INVALID");
        const licenseId=randomUUID();
        const claims={
          format:GAIA_LICENSE_FORMAT,environment:"test",
          audience:"gaia-windows",licenseId,orderId,invoiceId,
          tenantId:identity.tenantId,buyerId:identity.userId,deviceId,
          planCode:row.plan_code,issuedAt:instant.toISOString(),
          activeFrom:instant.toISOString(),activeUntil:end.toISOString()
        };
        const token=signGaiaWindowsLicense(claims,{privateKeyPem});
        const hash=createHash("sha256").update(token).digest("hex");
        const consumed=await client.query([
          "UPDATE gaia_licensing.windows_stripe_device_challenges",
          "SET consumed_at=now()",
          "WHERE challenge_id=$1 AND consumed_at IS NULL AND expires_at>now()",
          "RETURNING challenge_id"
        ].join(" "),[proof.challengeId]);
        if(consumed.rowCount!==1)throw Error("GAIA_LICENSE_REPLAY_REJECTED");
        // Rotate the old staged entitlement, never carry Premium across a
        // new invoice without a fresh device challenge and verified receipt.
        await client.query([
          "UPDATE gaia_licensing.windows_stripe_signed_entitlements",
          "SET state='revoked' WHERE tenant_id=$1 AND state='active'"
        ].join(" "),[identity.tenantId]);
        const saved=await client.query([
          "INSERT INTO gaia_licensing.windows_stripe_signed_entitlements",
          "(entitlement_id,order_id,invoice_id,tenant_id,buyer_id,device_id,",
          "plan_code,signed_license_sha256,signed_license_token,",
          "device_proof_verified_at,active_from,active_until,state)",
          "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now(),$10,$11,'active')",
          "RETURNING entitlement_id"
        ].join(" "),[
          licenseId,orderId,invoiceId,identity.tenantId,identity.userId,
          deviceId,row.plan_code,hash,token,instant,end
        ]);
        if(saved.rowCount!==1)throw Error("GAIA_LICENSE_PERSISTENCE_FAILED");
        await client.query("COMMIT");begun=false;
        return Object.freeze({token,licenseId,expiresAt:end.toISOString(),
          environment:"test",requiresOnlineRevocationCheck:true});
      }catch(error){
        if(begun)await client.query("ROLLBACK").catch(()=>{});
        throw error;
      }finally{client.release();}
    }
  });
}
