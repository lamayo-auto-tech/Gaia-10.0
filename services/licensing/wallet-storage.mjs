/**
 * Persisted PicPay Wallet inbox and order state.
 * Only inject a DB pool authenticated with a dedicated limited-privilege server role.
 * No public Supabase Data API grants and no writes to Flower data.
 */
export function walletPostgresStore(pool) {
  if (!pool || typeof pool.connect !== "function") throw new Error("WALLET_DB_REQUIRED");
  return {
    async registerOrder({referenceId,tenantId,plan,amountMinor,periodStart,periodEnd}) {
      // Intent is persisted before a provider payment request. No client-controlled prices.
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(referenceId) || !/^[0-9a-f-]{36}$/i.test(tenantId) ||
          !["starter","pro","studio"].includes(plan) || !Number.isSafeInteger(amountMinor) || amountMinor<1)
        throw new Error("ORDER_INVALID");
      const r=await pool.query(
        `INSERT INTO gaia_licensing.wallet_orders
          (reference_id,tenant_id,plan_code,amount_minor,billing_period_start,billing_period_end)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT DO NOTHING RETURNING reference_id`,
        [referenceId,tenantId,plan,amountMinor,periodStart,periodEnd]);
      if(r.rowCount!==1) throw new Error("ORDER_DUPLICATE");
      return referenceId;
    },
    async enqueue({referenceId,authorizationId}) {
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        const found=await client.query(
          "SELECT reference_id FROM gaia_licensing.wallet_orders WHERE reference_id=$1 FOR UPDATE",
          [referenceId]);
        if(found.rowCount!==1) { await client.query("ROLLBACK"); return "unknown_order"; }
        await client.query(
          `INSERT INTO gaia_licensing.wallet_callback_inbox(reference_id,authorization_id)
           VALUES ($1,$2) ON CONFLICT(reference_id,authorization_id) DO UPDATE
           SET status=CASE WHEN gaia_licensing.wallet_callback_inbox.status='processing' THEN 'processing' ELSE 'queued' END,
               next_attempt_at=now(),
               processed_at=NULL,
               attempts=CASE WHEN gaia_licensing.wallet_callback_inbox.status='processing' THEN gaia_licensing.wallet_callback_inbox.attempts ELSE 0 END`,
          [referenceId,authorizationId]);
        await client.query("COMMIT");
        return "accepted";
      } catch(error) {
        await client.query("ROLLBACK");
        throw error;
      } finally { client.release(); }
    },
    async claim() {
      // Concurrency-safe, one event per transaction. Locked rows are skipped.
      const r=await pool.query(
        `WITH claim AS (
          SELECT id FROM gaia_licensing.wallet_callback_inbox
          WHERE ((status IN ('queued','retry') AND next_attempt_at<=now())
            OR (status='processing' AND processing_started_at<now()-interval '2 minutes'))
            AND attempts<20
          ORDER BY next_attempt_at,id FOR UPDATE SKIP LOCKED LIMIT 1
        )
        UPDATE gaia_licensing.wallet_callback_inbox i
        SET status='processing',processing_started_at=now(),attempts=attempts+1
        FROM claim WHERE i.id=claim.id
        RETURNING i.id,i.reference_id,i.authorization_id,i.attempts`);
      return r.rows[0]??null;
    },
    async order(referenceId) {
      const r=await pool.query(
        `SELECT reference_id,tenant_id,plan_code,amount_minor,currency,status,
          billing_period_start,billing_period_end,paid_at
         FROM gaia_licensing.wallet_orders WHERE reference_id=$1`,
        [referenceId]);
      return r.rows[0]??null;
    },
    async applyResult({id,referenceId,authorizationId,decision,reversalKind}) {
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        const order=await client.query(
          "SELECT * FROM gaia_licensing.wallet_orders WHERE reference_id=$1 FOR UPDATE",[referenceId]);
        if(order.rowCount!==1) throw new Error("ORDER_NOT_FOUND");
        const current=order.rows[0];
        if(decision==="verify_order_binding") {
          // Fail closed until a server-verified value/payer binding exists.
          throw new Error("WALLET_PAYMENT_BINDING_NOT_VERIFIED");
        } else if(false) {
          // Only valid for a previously persisted server-side order; an authenticated
          // GET is required in reconciler before arriving at this branch.
          await client.query(
            `UPDATE gaia_licensing.wallet_orders
             SET status='paid',provider_authorization_id=$2,paid_at=COALESCE(paid_at,now()),
                 reconciled_at=now(),updated_at=now()
             WHERE reference_id=$1 AND status IN ('created','pending','paid')`,
            [referenceId,authorizationId]);
        } else if(decision==="revoke_after_order_binding") {
          await client.query(
            `UPDATE gaia_licensing.wallet_orders
             SET status=$2,reconciled_at=now(),updated_at=now() WHERE reference_id=$1`,
            [referenceId,reversalKind==='chargeback'?'chargeback':'refunded']);
        } else if(decision==="review") {
          await client.query(
            `UPDATE gaia_licensing.wallet_orders
             SET status='needs_review',reconciled_at=now(),updated_at=now()
             WHERE reference_id=$1 AND status NOT IN ('paid','refunded','chargeback')`,
            [referenceId]);
        } else {
          await client.query(
            "UPDATE gaia_licensing.wallet_orders SET reconciled_at=now() WHERE reference_id=$1",
            [referenceId]);
        }
        await client.query(
          `UPDATE gaia_licensing.wallet_callback_inbox
           SET status='processed',processed_at=now(),processing_started_at=NULL WHERE id=$1 AND reference_id=$2 AND status='processing'`,
          [id,referenceId]);
        await client.query("COMMIT");
      } catch(error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {client.release();}
    },
    async retry(id) {
      await pool.query(
        `UPDATE gaia_licensing.wallet_callback_inbox
         SET status=CASE WHEN attempts>=20 THEN 'needs_review' ELSE 'retry' END,
             processing_started_at=NULL,
             next_attempt_at=now()+make_interval(secs => LEAST(3600,30*attempts))
         WHERE id=$1 AND status='processing'`,[id]);
    },
  };
}
