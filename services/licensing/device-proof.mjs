import {createHash,createPublicKey,randomBytes,randomUUID,verify} from "node:crypto";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const device=/^[a-f0-9]{64}$/;
const signaturePattern=/^[A-Za-z0-9_-]{86}$/;
export const DEVICE_PROOF_VERSION="gaia-device-p256-v1";

function buyer(identity) {
  return identity?.verified===true && identity?.tenantMembershipVerified===true &&
    uuid.test(identity.tenantId??"") && uuid.test(identity.userId??"");
}
function inputs(identity,referenceId,deviceId) {
  return buyer(identity) && uuid.test(referenceId??"") && device.test(deviceId??"");
}

/**
 * Signed payload is domain-separated and binds the single-use challenge to
 * the verified tenant, order, device ID and deadline. Canonical UTC timestamp
 * comes from PostgreSQL, never from the customer clock.
 */
export function deviceChallengeMessage({challengeId,tenantId,referenceId,deviceId,nonce,expiresAt}) {
  if(!uuid.test(challengeId??"") || !uuid.test(tenantId??"") ||
     !uuid.test(referenceId??"") || !device.test(deviceId??"") ||
     !/^[A-Za-z0-9_-]{43}$/.test(nonce??"") ||
     !(expiresAt instanceof Date) || !Number.isFinite(expiresAt.getTime()))
    throw new Error("DEVICE_PROOF_MESSAGE_INVALID");
  return Buffer.from([
    DEVICE_PROOF_VERSION,challengeId,tenantId,referenceId,deviceId,nonce,expiresAt.toISOString()
  ].join("\n"),"utf8");
}

/**
 * Server-only, disabled by default. Device public keys are provisioned in a
 * separate trusted workflow ONLY after hardware attestation has been validated.
 * This module does not enroll keys or accept client-provided public keys.
 * No call to the payment provider or licensing issuer is made here.
 */
export function createWalletDeviceProof({pool}) {
  if(typeof pool?.query!=="function" || typeof pool?.connect!=="function")
    throw new Error("DEVICE_PROOF_DB_NOT_CONFIGURED");

  async function issueChallenge({identity,referenceId,deviceId}) {
    if(!inputs(identity,referenceId,deviceId))
      throw new Error("DEVICE_PROOF_IDENTITY_OR_INPUT_INVALID");
    const challengeId=randomUUID();
    const nonce=randomBytes(32).toString("base64url");
    const r=await pool.query(
      `INSERT INTO gaia_licensing.wallet_device_challenges
         (challenge_id,tenant_id,reference_id,device_id,nonce,expires_at)
       SELECT $1,o.tenant_id,o.reference_id,k.device_id,$4,
         date_trunc('milliseconds',now()+interval '3 minutes')
       FROM gaia_licensing.wallet_orders o
       JOIN gaia_licensing.wallet_device_keys k ON k.tenant_id=o.tenant_id
         AND k.device_id=$3 AND k.revoked_at IS NULL
         AND k.hardware_attestation_verified_at IS NOT NULL
       WHERE o.reference_id=$2 AND o.tenant_id=$5 AND o.buyer_id=$6
         AND o.status='paid' AND o.binding_verified_at IS NOT NULL
         AND o.billing_period_end>now()
       RETURNING expires_at`,
      [challengeId,referenceId,deviceId,nonce,identity.tenantId,identity.userId]
    );
    if(r.rowCount!==1)
      throw new Error("DEVICE_PROOF_DEVICE_NOT_ENROLLED_OR_PAID");
    const expiresAt=new Date(r.rows[0].expires_at);
    if(!Number.isFinite(expiresAt.getTime()))
      throw new Error("DEVICE_PROOF_INVALID_EXPIRY");
    return Object.freeze({challengeId,nonce,expiresAt:expiresAt.toISOString(),
      version:DEVICE_PROOF_VERSION});
  }

  async function verifyAndConsume({identity,referenceId,deviceId,proof}) {
    if(!inputs(identity,referenceId,deviceId) ||
       !uuid.test(proof?.challengeId??"") ||
       !signaturePattern.test(proof?.signature??""))
      return false;
    const client=await pool.connect();
    try {
      await client.query("BEGIN");
      // Lock the challenge row. Concurrent or replayed signatures cannot
      // successfully consume one nonce more than once.
      const r=await client.query(
        `SELECT c.nonce,c.expires_at,k.public_key_spki
         FROM gaia_licensing.wallet_device_challenges c
         JOIN gaia_licensing.wallet_device_keys k
           ON k.tenant_id=c.tenant_id AND k.device_id=c.device_id
         JOIN gaia_licensing.wallet_orders o
           ON o.reference_id=c.reference_id AND o.tenant_id=c.tenant_id
         WHERE c.challenge_id=$1 AND c.tenant_id=$2
           AND c.reference_id=$3 AND c.device_id=$4
           AND o.buyer_id=$5 AND o.status='paid'
           AND o.binding_verified_at IS NOT NULL
           AND o.billing_period_end>now()
           AND k.revoked_at IS NULL AND k.hardware_attestation_verified_at IS NOT NULL
           AND c.consumed_at IS NULL AND c.expires_at>now()
         FOR UPDATE OF c,k,o`,
        [proof.challengeId,identity.tenantId,referenceId,deviceId,identity.userId]
      );
      if(r.rowCount!==1)throw new Error("DEVICE_PROOF_NOT_VALID");
      const spki=Buffer.from(r.rows[0].public_key_spki,"base64");
      if(spki.length<90 || spki.length>256 ||
         spki.toString("base64")!==r.rows[0].public_key_spki ||
         createHash("sha256").update(spki).digest("hex")!==deviceId)
        throw new Error("DEVICE_PROOF_KEY_IDENTITY_MISMATCH");
      const key=createPublicKey({key:spki,format:"der",type:"spki"});
      if(key.asymmetricKeyType!=="ec" ||
         key.asymmetricKeyDetails?.namedCurve!=="prime256v1")
        throw new Error("DEVICE_PROOF_INVALID_CURVE");
      const payload=deviceChallengeMessage({
        challengeId:proof.challengeId,tenantId:identity.tenantId,referenceId,
        deviceId,nonce:r.rows[0].nonce,expiresAt:new Date(r.rows[0].expires_at)
      });
      const bytes=Buffer.from(proof.signature,"base64url");
      if(bytes.toString("base64url")!==proof.signature ||
         bytes.length!==64 ||
         !verify("sha256",payload,{key,dsaEncoding:"ieee-p1363"},bytes))
        throw new Error("DEVICE_PROOF_SIGNATURE_REJECTED");
      const consumed=await client.query(
        `UPDATE gaia_licensing.wallet_device_challenges
         SET consumed_at=now()
         WHERE challenge_id=$1 AND consumed_at IS NULL AND expires_at>now()
         RETURNING challenge_id`,
        [proof.challengeId]
      );
      if(consumed.rowCount!==1)throw new Error("DEVICE_PROOF_REPLAY_REJECTED");
      await client.query("COMMIT");
      return true;
    } catch {
      try { await client.query("ROLLBACK"); } catch { /* fail closed */ }
      return false;
    } finally {
      client.release();
    }
  }

  return Object.freeze({issueChallenge,verifyAndConsume});
}
