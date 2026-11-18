import {randomUUID} from "node:crypto";
import {windowsPrepaidQuote} from "./payment-provider-contract.mjs";
import {pixTxidForOrder} from "./pix-cnpj-contract.mjs";
import {safeStripeWindowsCheckoutUrl} from "./stripe-windows-contract.mjs";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LEGAL=/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/;

/** Server-side TEST-only transactional order store. Default: disabled.
 * Never call from unauthenticated JSON; identity MUST come from verified Auth.
 * No provider payment, webhook, premium activation or live writes here.
 */
export function windowsProviderOrderStore(pool,{checkoutEnabled=false}={}) {
  if(!pool||typeof pool.connect!=="function"||typeof pool.query!=="function")
    throw Error("PROVIDER_LEDGER_DB_REQUIRED");
  const enabled=()=>{if(!checkoutEnabled)throw Error("PROVIDER_LEDGER_CHECKOUT_DISABLED");};
  const validId=x=>typeof x==="string"&&UUID.test(x);
  return Object.freeze({
    async reserve({identity,provider,planCode,idempotencyKey,termsVersion,
      privacyVersion,acceptedAt=new Date()}={}){
      enabled();
      if(identity?.verified!==true||identity?.tenantMembershipVerified!==true||
         !validId(identity.buyerId)||!validId(identity.tenantId)||
         !validId(idempotencyKey)||!LEGAL.test(termsVersion??"")||
         !LEGAL.test(privacyVersion??"")||!(acceptedAt instanceof Date)||
         !Number.isFinite(acceptedAt.getTime()))
        throw Error("PROVIDER_LEDGER_UNVERIFIED_BUYER_OR_TERMS");
      const quote=windowsPrepaidQuote(planCode,provider);
      const client=await pool.connect();
      let begun=false;
      try{
        await client.query("BEGIN");begun=true;
        // Same tenant lock as the historical PicPay store.
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 11))",[identity.tenantId]);
        const legacy=await client.query(
          `SELECT reference_id FROM gaia_licensing.wallet_orders WHERE tenant_id=$1
           AND (status IN ('created','creating','pending','uncertain','needs_review')
             OR (status='paid' AND billing_period_end>now())) LIMIT 1`,
          [identity.tenantId]);
        if(legacy.rowCount)throw Error("LEGACY_ORDER_RECONCILIATION_REQUIRED");
        const member=await client.query(
          `SELECT 1 FROM gaia_licensing.account_memberships WHERE
           user_id=$1 AND tenant_id=$2 AND role IN ('owner','billing_admin')
           AND state='active' LIMIT 1 FOR UPDATE`,
          [identity.buyerId,identity.tenantId]);
        if(member.rowCount!==1)throw Error("PROVIDER_LEDGER_MEMBERSHIP_REQUIRED");
        const pending=await client.query(
          `SELECT order_id,buyer_id,provider,plan_code,idempotency_key,status
           FROM gaia_licensing.windows_provider_orders WHERE tenant_id=$1
           AND status IN ('created','creating','pending','uncertain','needs_review')
           FOR UPDATE`,[identity.tenantId]);
        if(pending.rowCount){
          const p=pending.rows[0];
          if(pending.rowCount!==1||p.buyer_id!==identity.buyerId||p.idempotency_key!==idempotencyKey||
             p.provider!==provider||p.plan_code!==planCode)
            throw Error("PROVIDER_LEDGER_EXISTING_ORDER_REQUIRES_REVIEW");
          await client.query("COMMIT");begun=false;
          return Object.freeze({orderId:p.order_id,reused:true,status:p.status,checkoutCreated:false});
        }
        const orderId=randomUUID();
        const result=await client.query(
          `INSERT INTO gaia_licensing.windows_provider_orders
           (order_id,tenant_id,buyer_id,provider,environment,plan_code,amount_minor,
            currency,period_days,idempotency_key,terms_version,privacy_version,accepted_policies_at)
           VALUES($1,$2,$3,$4,'test',$5,$6,'BRL',30,$7,$8,$9,$10) RETURNING order_id`,
          [orderId,identity.tenantId,identity.buyerId,provider,planCode,
           quote.amountMinor,idempotencyKey,termsVersion,privacyVersion,acceptedAt]);
        if(result.rowCount!==1)throw Error("PROVIDER_LEDGER_ORDER_CREATE_FAILED");
        await client.query("COMMIT");begun=false;
        return Object.freeze({orderId,reused:false,status:"created",checkoutCreated:false});
      }catch(e){if(begun)await client.query("ROLLBACK");throw e;}
      finally{client.release();}
    },
    async claimCreateAttempt(orderId,buyerId){
      enabled();
      if(!validId(orderId)||!validId(buyerId))throw Error("PROVIDER_LEDGER_ORDER_ID_INVALID");
      const r=await pool.query(
        `UPDATE gaia_licensing.windows_provider_orders SET
           status='creating',create_attempted_at=now(),updated_at=now()
         WHERE order_id=$1 AND buyer_id=$2 AND environment='test'
           AND status='created' AND create_attempted_at IS NULL RETURNING order_id`,
        [orderId,buyerId]);
      return r.rowCount===1;
    },
    async markCreated({orderId,buyerId,provider,reference,url=null}){
      if(!validId(orderId)||!validId(buyerId))throw Error("PROVIDER_LEDGER_ORDER_ID_INVALID");
      if(provider==="stripe"){
        if(typeof reference!=="string"||!reference.startsWith("cs_test_")||
           !safeStripeWindowsCheckoutUrl(url))
          throw Error("PROVIDER_LEDGER_STRIPE_REFERENCE_INVALID");
      }else if(provider==="pix_cnpj"){
        if(reference!==pixTxidForOrder(orderId)||url!==null)
          throw Error("PROVIDER_LEDGER_PIX_REFERENCE_INVALID");
      }else throw Error("PROVIDER_LEDGER_PROVIDER_INVALID");
      const r=await pool.query(
        `UPDATE gaia_licensing.windows_provider_orders SET status='pending',
           provider_reference=$4,checkout_url=$5,updated_at=now()
         WHERE order_id=$1 AND buyer_id=$2 AND provider=$3 AND environment='test'
           AND status='creating' AND create_attempted_at IS NOT NULL RETURNING order_id`,
        [orderId,buyerId,provider,reference,url]);
      if(r.rowCount!==1)throw Error("PROVIDER_LEDGER_CREATE_STATE_CONFLICT");
    },
    async markUncertain(orderId,buyerId){
      if(!validId(orderId)||!validId(buyerId))throw Error("PROVIDER_LEDGER_ORDER_ID_INVALID");
      await pool.query(
        `UPDATE gaia_licensing.windows_provider_orders SET status='uncertain',updated_at=now()
         WHERE order_id=$1 AND buyer_id=$2 AND environment='test' AND status='creating'`,
        [orderId,buyerId]);
    }
  });
}
