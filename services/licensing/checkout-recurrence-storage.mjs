import {createHash} from "node:crypto";
import {planAmount} from "./catalog.mjs";

// Uses a dedicated, privileged GAIA licensing backend connection ONLY.
// Never call with Supabase anon/authenticated keys; public roles have no
// privileges in the private gaia_licensing schema.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const approvedPolicy=/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/;
function checkId(id) {
  if(typeof id!=="string" || !uuid.test(id))throw new Error("RECURRING_STORAGE_ID_INVALID");
}
function digest(id,kind) {
  return createHash("sha256").update("gaia:recurrence:v1:"+id+":"+kind).digest("hex");
}
async function logEvent(client,id,kind) {
  await client.query(
    `INSERT INTO gaia_licensing.checkout_recurrence_events
       (merchant_subscription_id,event_fingerprint,event_kind)
       VALUES ($1,$2,$3)
       ON CONFLICT (merchant_subscription_id,event_fingerprint) DO NOTHING`,
    [id,digest(id,kind),kind]
  );
}
export function checkoutRecurrencePostgresStore(pool) {
  if(typeof pool?.connect!=="function")throw new Error("RECURRING_STORAGE_NOT_CONFIGURED");
  async function transaction(op) {
    const c=await pool.connect();
    try{
      await c.query("BEGIN");
      const output=await op(c);
      await c.query("COMMIT");
      return output;
    }catch{
      try{await c.query("ROLLBACK");}catch{}
      throw new Error("RECURRING_STORAGE_UNAVAILABLE");
    }finally{c.release();}
  }
  return Object.freeze({
    async registerIntent({merchantSubscriptionId,tenantId,buyerId,
      planCode,providerPlanId,amountMinor,termsVersion,privacyVersion}) {
      checkId(merchantSubscriptionId);checkId(tenantId);checkId(buyerId);
      if(typeof providerPlanId!=="string" || providerPlanId.length<8 ||
         providerPlanId.length>128 || !approvedPolicy.test(termsVersion??"") ||
         !approvedPolicy.test(privacyVersion??"") ||
         amountMinor!==planAmount(planCode))
        throw new Error("RECURRING_INTENT_INVALID");
      return transaction(async c=>{
        // Current, server-owned tenant membership. Browser claims are ignored.
        const member=await c.query(
          `SELECT 1 FROM gaia_licensing.account_memberships
           WHERE user_id=$1 AND tenant_id=$2 AND state='active'
             AND role IN ('owner','billing_admin') FOR SHARE`,
          [buyerId,tenantId]
        );
        if(member.rowCount!==1)throw new Error("RECURRING_MEMBERSHIP_REQUIRED");
        await c.query(
          `INSERT INTO gaia_licensing.checkout_recurrence_subscriptions
           (merchant_subscription_id,tenant_id,buyer_id,plan_code,provider_plan_id,
            amount_minor,total_billing_cycles,terms_version,privacy_version,accepted_at)
           VALUES ($1,$2,$3,$4,$5,$6,12,$7,$8,now())`,
          [merchantSubscriptionId,tenantId,buyerId,planCode,providerPlanId,
            amountMinor,termsVersion,privacyVersion]
        );
        await logEvent(c,merchantSubscriptionId,"intent_registered");
        return true;
      });
    },
    async claimCreateAttempt(id) {
      checkId(id);
      return transaction(async c=>{
        const r=await c.query(
          `UPDATE gaia_licensing.checkout_recurrence_subscriptions
           SET state='creating',create_attempted_at=now(),updated_at=now()
           WHERE merchant_subscription_id=$1 AND state='draft'
           RETURNING merchant_subscription_id`,[id]
        );
        if(r.rowCount===1)await logEvent(c,id,"create_attempted");
        return r.rowCount===1;
      });
    },
    async markProviderCreated(id,{providerSubscriptionId,nextBillingAt}) {
      checkId(id);checkId(providerSubscriptionId);
      if(nextBillingAt!==null && nextBillingAt!==undefined &&
         (typeof nextBillingAt!=="string" || !Number.isFinite(Date.parse(nextBillingAt))))
        throw new Error("RECURRING_NEXT_BILLING_INVALID");
      return transaction(async c=>{
        const r=await c.query(
          `UPDATE gaia_licensing.checkout_recurrence_subscriptions
           SET state='pending',provider_subscription_id=$2,
               provider_confirmed_at=now(),next_billing_at=$3,updated_at=now()
           WHERE merchant_subscription_id=$1 AND state='creating'
           RETURNING merchant_subscription_id`,
          [id,providerSubscriptionId,nextBillingAt??null]
        );
        if(r.rowCount!==1)throw new Error("RECURRING_PROVIDER_STATE_UNEXPECTED");
        await logEvent(c,id,"subscription_observed");
      });
    },
    async markUncertain(id) {
      checkId(id);
      return transaction(async c=>{
        const r=await c.query(
          `UPDATE gaia_licensing.checkout_recurrence_subscriptions
           SET state='uncertain',updated_at=now()
           WHERE merchant_subscription_id=$1 AND state='creating'
           RETURNING merchant_subscription_id`,[id]
        );
        if(r.rowCount!==1)throw new Error("RECURRING_STATE_UNEXPECTED");
        await logEvent(c,id,"provider_response_uncertain");
      });
    },
    async readTenantSubscription({tenantId,merchantSubscriptionId}) {
      checkId(tenantId);checkId(merchantSubscriptionId);
      return transaction(async c=>{
        const r=await c.query(
          `SELECT merchant_subscription_id,provider_subscription_id,state
           FROM gaia_licensing.checkout_recurrence_subscriptions
           WHERE tenant_id=$1 AND merchant_subscription_id=$2`,
          [tenantId,merchantSubscriptionId]
        );
        const row=r.rows?.[0];
        return row?{
          merchantSubscriptionId:row.merchant_subscription_id,
          providerSubscriptionId:row.provider_subscription_id,
          state:row.state
        }:null;
      });
    },
    async claimCancellation({tenantId,merchantSubscriptionId}) {
      checkId(tenantId);checkId(merchantSubscriptionId);
      return transaction(async c=>{
        const r=await c.query(
          `UPDATE gaia_licensing.checkout_recurrence_subscriptions
           SET state='cancel_requested',cancel_requested_at=now(),updated_at=now()
           WHERE tenant_id=$1 AND merchant_subscription_id=$2
             AND provider_subscription_id IS NOT NULL
             AND state IN ('pending','active','past_due')
           RETURNING merchant_subscription_id`,[tenantId,merchantSubscriptionId]
        );
        if(r.rowCount===1)await logEvent(c,merchantSubscriptionId,"cancel_requested");
        return r.rowCount===1;
      });
    },
    async markCancellationConfirmed(id) {
      checkId(id);
      return transaction(async c=>{
        const r=await c.query(
          `UPDATE gaia_licensing.checkout_recurrence_subscriptions
           SET state='cancelled',cancel_confirmed_at=now(),updated_at=now()
           WHERE merchant_subscription_id=$1 AND state='cancel_requested'
           RETURNING merchant_subscription_id`,[id]
        );
        if(r.rowCount!==1)throw new Error("RECURRING_STATE_UNEXPECTED");
        await logEvent(c,id,"cancel_observed");
      });
    }
  });
}
