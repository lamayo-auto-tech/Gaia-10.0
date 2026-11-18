import { verifyStripeWindowsWebhook } from "./stripe-windows-contract.mjs";

// Fail-closed staging-only webhook inbox. Does not grant licenses, create
// payments, call providers, acknowledge Pix or process legacy PicPay orders.
// Import into a trusted HTTPS server after migration and integration review.
const CLAIM_SQL = [
  "WITH due AS (",
  " SELECT inbox_id FROM gaia_licensing.windows_provider_webhook_inbox",
  " WHERE provider='stripe' AND environment='test' AND attempts<20",
  "   AND ((state IN ('queued','retry') AND next_attempt_at<=now())",
  "   OR (state='processing' AND processing_started_at<now()-interval '5 minutes'))",
  " ORDER BY next_attempt_at,inbox_id FOR UPDATE SKIP LOCKED LIMIT 1",
  ")",
  "UPDATE gaia_licensing.windows_provider_webhook_inbox AS i",
  "SET state='processing', attempts=i.attempts+1,",
  " processing_started_at=now(), processed_at=NULL",
  "FROM due WHERE i.inbox_id=due.inbox_id",
  "RETURNING i.inbox_id,i.provider,i.environment,i.event_id,i.event_kind,",
  " i.provider_object_id,i.order_id,i.attempts"
].join("\n");
const ENQUEUE_SQL = [
  "INSERT INTO gaia_licensing.windows_provider_webhook_inbox",
  "(provider,environment,event_id,event_kind,provider_object_id)",
  "VALUES ('stripe','test',$1,$2,$3)",
  "ON CONFLICT(provider,environment,event_id) DO NOTHING RETURNING inbox_id"
].join("\n");
const COMPLETE_SQL = [
  "UPDATE gaia_licensing.windows_provider_webhook_inbox",
  "SET state=$3,processing_started_at=NULL,",
  " processed_at=CASE WHEN $3='processed' THEN now() ELSE NULL END,",
  " next_attempt_at=CASE WHEN $3='retry'",
  " THEN now()+($4::integer * interval '1 second') ELSE now() END",
  "WHERE inbox_id=$1::bigint AND attempts=$2 AND state='processing'",
  " AND provider='stripe' AND environment='test' RETURNING inbox_id"
].join("\n");
const uuidLike=x=>typeof x==="string" && /^[0-9]{1,19}$/.test(x);
const ALLOWED = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "payment_intent.succeeded",
  "payment_intent.payment_failed",
  "charge.refunded",
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
  "refund.created",
  "refund.updated"
]);

export function windowsProviderInbox(pool) {
  if(!pool || typeof pool.query!=="function")throw Error("WINDOWS_INBOX_DB_REQUIRED");
  return Object.freeze({
    /** Verify Stripe signature and persist event ID before acknowledging HTTP.
     * Duplicate delivery never reopens an already completed record.
     * An unsupported but correctly signed event is ignored without a DB write. */
    async ingestStripeWebhook({stripe,payload,signature,webhookSecret}) {
      const verified=verifyStripeWindowsWebhook({
        stripe,payload,signature,webhookSecret
      });
      if(!ALLOWED.has(verified.eventType))
        return Object.freeze({accepted:false,ignored:true,grantsLicense:false});
      if(!/^[A-Za-z0-9_]{3,255}$/.test(verified.objectId))
        throw Error("WINDOWS_INBOX_OBJECT_INVALID");
      const r=await pool.query(ENQUEUE_SQL,[
        verified.eventId,verified.eventType,verified.objectId
      ]);
      return Object.freeze({accepted:true,inserted:r.rowCount===1,
        duplicate:r.rowCount===0,grantsLicense:false});
    },
    /** Atomic single-event claim with a five-minute crash recovery lease.
     * Always re-fetch provider data independently before a finish decision. */
    async claimNext() {
      const r=await pool.query(CLAIM_SQL);
      if(r.rowCount!==1)return null;
      const row=r.rows[0];
      if(!row || !uuidLike(String(row.inbox_id)) ||
         !Number.isSafeInteger(row.attempts) || row.attempts<1 ||
         row.attempts>20 || row.environment!=="test" ||
         row.provider!=="stripe")throw Error("WINDOWS_INBOX_CLAIM_INVALID");
      return Object.freeze({
        id:String(row.inbox_id),attempt:row.attempts,
        eventId:row.event_id,eventKind:row.event_kind,
        providerObjectId:row.provider_object_id,orderId:row.order_id??null,
        grantsLicense:false
      });
    },
    /** For a trusted reconciler only. This marks delivery processing state,
     * NEVER order paid, never provider receipt persisted, never Premium. */
    async finishClaim({id,attempt,outcome}={}) {
      if(!uuidLike(id) || !Number.isSafeInteger(attempt) ||
         attempt<1||attempt>20 ||
         !["processed","retry","needs_review"].includes(outcome))
        throw Error("WINDOWS_INBOX_FINISH_INVALID");
      const state=outcome==="retry" && attempt===20?"needs_review":outcome;
      // Exponential backoff capped at one hour. Never auto-create payments.
      const backoff=state==="retry"?Math.min(3600,5*2**Math.min(attempt,9)):0;
      const result=await pool.query(COMPLETE_SQL,[id,attempt,state,backoff]);
      return result.rowCount===1;
    }
  });
}
