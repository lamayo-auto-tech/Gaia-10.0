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
    let discard=false;
    try{
      await c.query("BEGIN");
      const output=await op(c);
      await c.query("COMMIT");
      return output;
    }catch{
      try{await c.query("ROLLBACK");}catch{discard=true;}
      throw new Error("RECURRING_STORAGE_UNAVAILABLE");
    }finally{c.release(discard);}
  }
  return Object.freeze({
    async enqueueWebhookHint(event) {
      if(!event||!uuid.test(event.providerChargeId??"")||
         !uuid.test(event.merchantChargeId??"")||
         !/^[a-f0-9]{64}$/.test(event.eventFingerprint??"")||
         !/^[A-Z_]{2,35}$/.test(event.chargeStatusHint??"")||
         !Number.isSafeInteger(event.amountHint) || event.amountHint<0)
        throw new Error("RECURRING_WEBHOOK_HINT_INVALID");
      return transaction(async c=>{
        const row=await c.query(
          `INSERT INTO gaia_licensing.checkout_recurrence_webhook_inbox
           (event_fingerprint,provider_charge_id,merchant_charge_id,
            charge_status_hint,amount_hint)
           VALUES($1,$2,$3,$4,$5)
           ON CONFLICT(event_fingerprint) DO NOTHING
           RETURNING event_fingerprint`,
          [event.eventFingerprint,event.providerChargeId,event.merchantChargeId,
            event.chargeStatusHint,event.amountHint]
        );
        return row.rowCount===1;
      });
    },
    async readForReconciliation(merchantSubscriptionId) {
      checkId(merchantSubscriptionId);
      return transaction(async c=>{
        const row=(await c.query(
          `SELECT merchant_subscription_id,provider_subscription_id,
                  provider_plan_id,amount_minor,state
           FROM gaia_licensing.checkout_recurrence_subscriptions
           WHERE merchant_subscription_id=$1
             AND provider_subscription_id IS NOT NULL
             AND state IN ('pending','active','past_due','cancel_requested','uncertain','needs_review')
          `,[merchantSubscriptionId]
        )).rows?.[0];
        return row?Object.freeze({
          merchantSubscriptionId:row.merchant_subscription_id,
          providerSubscriptionId:row.provider_subscription_id,
          providerPlanId:row.provider_plan_id,
          expectedAmountMinor:row.amount_minor,
          state:row.state
        }):null;
      });
    },
    async recordProviderSnapshot({merchantSubscriptionId,snapshot}) {
      checkId(merchantSubscriptionId);
      if(!snapshot || !uuid.test(snapshot.providerSubscriptionId??"")||
         !uuid.test(snapshot.providerPlanId??"")||
         !Number.isSafeInteger(snapshot.planAmountMinor) ||
         !Array.isArray(snapshot.charges) || snapshot.charges.length>1000 ||
         snapshot.billingCycle!=="MONTHLY" ||
         typeof snapshot.activeAtProvider!=="boolean")
        throw new Error("RECURRING_SNAPSHOT_INVALID");
      return transaction(async c=>{
        // Binding must come from a server-created subscription, never a
        // callback or a browser-selected plan/price.
        const bound=(await c.query(
          `SELECT merchant_subscription_id,provider_subscription_id,
                  provider_plan_id,amount_minor,state
           FROM gaia_licensing.checkout_recurrence_subscriptions
           WHERE merchant_subscription_id=$1 FOR UPDATE`,[merchantSubscriptionId]
        )).rows?.[0];
        if(!bound || bound.provider_subscription_id!==snapshot.providerSubscriptionId)
          throw new Error("RECURRING_SUBSCRIPTION_BINDING_INVALID");
        let needsReview=bound.provider_plan_id!==snapshot.providerPlanId ||
          bound.amount_minor!==snapshot.planAmountMinor;
        for(const charge of snapshot.charges){
          if(!uuid.test(charge?.providerChargeId??"") ||
             typeof charge.providerStatus!=="string" ||
             !/^[\p{L}A-Z_ -]{2,64}$/u.test(charge.providerStatus) ||
             !Number.isSafeInteger(charge.amountMinor) ||
             charge.amountMinor<0 || charge.amountMinor>100000000 ||
             (charge.chargedAt!==null && charge.chargedAt!==undefined &&
               (typeof charge.chargedAt!=="string" ||
                !Number.isFinite(Date.parse(charge.chargedAt)))))
            throw new Error("RECURRING_CHARGE_SNAPSHOT_INVALID");
          if(charge.amountMinor!==bound.amount_minor)needsReview=true;
          await c.query(
            `INSERT INTO gaia_licensing.checkout_recurrence_charge_observations
             (merchant_subscription_id,provider_subscription_id,provider_charge_id,
              provider_status,amount_minor,charged_at)
             VALUES($1,$2,$3,$4,$5,$6)
             ON CONFLICT(merchant_subscription_id,provider_charge_id,
                         provider_status,amount_minor) DO NOTHING`,
            [merchantSubscriptionId,snapshot.providerSubscriptionId,
             charge.providerChargeId,charge.providerStatus,
             charge.amountMinor,charge.chargedAt??null]
          );
        }
        await c.query(
          `UPDATE gaia_licensing.checkout_recurrence_subscriptions
           SET last_reconciled_at=now(),
               state=CASE WHEN $2::boolean THEN 'needs_review' ELSE state END,
               updated_at=now()
           WHERE merchant_subscription_id=$1`,
          [merchantSubscriptionId,needsReview]
        );
        await logEvent(c,merchantSubscriptionId,
          needsReview?"manual_review":"charge_observed");
        // No license, no entitlement, no paid-through timestamp:
        // provider GET alone does not prove final capture/refund lifecycle.
        return Object.freeze({
          status:needsReview?"manual_review_required":"observed_pending_final_receipt",
          observedCharges:snapshot.charges.length,
          paymentVerified:false,licenseActivated:false
        });
      });
    },
    async recordVerifiedChargeReceipt({merchantSubscriptionId,providerPlanId,receipt}) {
      checkId(merchantSubscriptionId);checkId(providerPlanId);
      if(!receipt||!uuid.test(receipt.providerChargeId??"")||
         !uuid.test(receipt.merchantChargeId??"")||
         !/^[A-Z_]{2,35}$/.test(receipt.providerStatus??"")||
         !Number.isSafeInteger(receipt.amountMinor)||receipt.amountMinor<0||
         !Number.isSafeInteger(receipt.originalAmountMinor)||
         receipt.originalAmountMinor<0||
         !Number.isSafeInteger(receipt.refundedAmountMinor)||
         receipt.refundedAmountMinor<0||
         receipt.refundedAmountMinor>receipt.originalAmountMinor||
         typeof receipt.paymentObservedAtProvider!=="boolean")
        throw new Error("RECURRING_CHARGE_EVIDENCE_INVALID");
      return transaction(async c=>{
        const row=(await c.query(
          `SELECT merchant_subscription_id,provider_plan_id,amount_minor,state
             FROM gaia_licensing.checkout_recurrence_subscriptions
            WHERE merchant_subscription_id=$1 AND provider_subscription_id IS NOT NULL
            FOR UPDATE`,[merchantSubscriptionId]
        )).rows?.[0];
        if(!row||row.provider_plan_id!==providerPlanId)
          throw new Error("RECURRING_CHARGE_PLAN_MISMATCH");
        const observed=await c.query(
          `SELECT 1 FROM gaia_licensing.checkout_recurrence_charge_observations
            WHERE merchant_subscription_id=$1 AND provider_charge_id=$2 LIMIT 1`,
          [merchantSubscriptionId,receipt.providerChargeId]
        );
        if(observed.rowCount!==1)
          throw new Error("RECURRING_CHARGE_NOT_BOUND_TO_SUBSCRIPTION");
        const paid=receipt.paymentObservedAtProvider &&
          receipt.providerStatus==="PAID"&&receipt.refundedAmountMinor===0 &&
          receipt.originalAmountMinor===row.amount_minor &&
          receipt.amountMinor===row.amount_minor;
        await c.query(
          `INSERT INTO gaia_licensing.checkout_recurrence_charge_receipts
           (merchant_subscription_id,provider_charge_id,merchant_charge_id,
            provider_status,amount_minor,original_amount_minor,
            refunded_amount_minor,paid_confirmed)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT(merchant_subscription_id,provider_charge_id)
           DO UPDATE SET provider_status=excluded.provider_status,
             amount_minor=excluded.amount_minor,
             original_amount_minor=excluded.original_amount_minor,
             refunded_amount_minor=excluded.refunded_amount_minor,
             paid_confirmed=excluded.paid_confirmed,observed_at=now()`,
          [merchantSubscriptionId,receipt.providerChargeId,receipt.merchantChargeId,
           receipt.providerStatus,receipt.amountMinor,receipt.originalAmountMinor,
           receipt.refundedAmountMinor,paid]
        );
        if(!paid)await c.query(
          `UPDATE gaia_licensing.checkout_recurrence_subscriptions
              SET state=CASE WHEN state IN ('active','past_due','pending') THEN 'needs_review'
                             ELSE state END,
                  updated_at=now() WHERE merchant_subscription_id=$1`,
          [merchantSubscriptionId]
        );
        await logEvent(c,merchantSubscriptionId,paid?"charge_observed":"reversal_observed");
        return Object.freeze({status:paid?"paid_observed_unlicensed":"needs_review",
          paymentObservedAtProvider:paid,licenseActivated:false});
      });
    },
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
