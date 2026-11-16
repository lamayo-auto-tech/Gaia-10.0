import {planAmount} from "./catalog.mjs";
/**
 * Persisted PicPay Wallet inbox and order state.
 * Only inject a DB pool authenticated with a dedicated limited-privilege server role.
 * No public Supabase Data API grants and no writes to Flower data.
 */
export function walletPostgresStore(pool) {
  if (!pool || typeof pool.connect !== "function") throw new Error("WALLET_DB_REQUIRED");
  return {
    async registerOrder({referenceId,tenantId,buyerId,plan,amountMinor,periodStart,periodEnd,termsVersion,privacyVersion,acceptedPoliciesAt}) {
      // Intent is persisted before a provider payment request. No client-controlled prices.
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(referenceId) || !/^[0-9a-f-]{36}$/i.test(tenantId) ||
          !["starter","pro","studio"].includes(plan) || !Number.isSafeInteger(amountMinor) || amountMinor!==planAmount(plan) ||
          !/^[0-9a-f-]{36}$/i.test(buyerId??"") || !Number.isFinite(new Date(periodStart).getTime()) ||
          !Number.isFinite(new Date(periodEnd).getTime()) || new Date(periodEnd)<=new Date(periodStart) ||
          !/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(termsVersion??"") ||
          !/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(privacyVersion??"") ||
          !(acceptedPoliciesAt instanceof Date) || !Number.isFinite(acceptedPoliciesAt.getTime()))
        throw new Error("ORDER_INVALID");
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        // Lock on tenant to serialize first purchase, upgrades and retries.
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 11))",[tenantId]);
        const already=await client.query(
          `SELECT reference_id FROM gaia_licensing.wallet_orders
           WHERE tenant_id=$1 AND (
             status IN ('created','creating','pending','uncertain','needs_review') OR
             (status='paid' AND binding_verified_at IS NOT NULL AND billing_period_end>now())
           ) LIMIT 1`,
          [tenantId]);
        if(already.rowCount>0)throw new Error("WALLET_ACTIVE_ORDER_EXISTS");
        const inserted=await client.query(
          `INSERT INTO gaia_licensing.wallet_orders
             (reference_id,tenant_id,buyer_id,plan_code,amount_minor,billing_period_start,billing_period_end,
              terms_version,privacy_version,accepted_policies_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           RETURNING reference_id`,
          [referenceId,tenantId,buyerId,plan,amountMinor,periodStart,periodEnd,
           termsVersion,privacyVersion,acceptedPoliciesAt]);
        if(inserted.rowCount!==1)throw new Error("ORDER_CREATE_FAILED");
        await client.query("COMMIT");
        return referenceId;
      } catch(error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {client.release();}
    },
    async markCreateAttempt(referenceId) {
      const result=await pool.query(
        `UPDATE gaia_licensing.wallet_orders
         SET status='creating',create_attempted_at=now(),updated_at=now()
         WHERE reference_id=$1 AND status='created' AND create_attempted_at IS NULL
         RETURNING reference_id`,[referenceId]);
      // Reject duplicate POST attempts. Resolve unknown states through authenticated status.
      return result.rowCount===1;
    },
    async markProviderIntentCreated(referenceId,paymentUrl) {
      const result=await pool.query(
        `UPDATE gaia_licensing.wallet_orders
         SET status='pending',payment_url=$2,provider_intent_created_at=now(),updated_at=now()
         WHERE reference_id=$1 AND status='creating'
         RETURNING reference_id`,[referenceId,paymentUrl]);
      if(result.rowCount!==1)throw new Error("WALLET_INTENT_STATE_CONFLICT");
    },
    async markCreateUncertain(referenceId) {
      await pool.query(
        `UPDATE gaia_licensing.wallet_orders
         SET status='uncertain',updated_at=now() WHERE reference_id=$1 AND status='creating'`,
        [referenceId]);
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
    async enqueueMissingNotifications() {
      // Read-only provider reconciliation fallback: never creates a payment.
      // Recheck pending, uncertain and recently paid orders at most once per
      // five minutes when webhook delivery is delayed or lost.
      const result=await pool.query(
        `INSERT INTO gaia_licensing.wallet_callback_inbox
           (reference_id,authorization_id)
         SELECT o.reference_id,'no-authorization'
         FROM gaia_licensing.wallet_orders o
         WHERE o.status IN ('pending','uncertain','needs_review','paid')
           AND o.provider_intent_created_at IS NOT NULL
           AND (o.reconciled_at IS NULL OR o.reconciled_at < now()-interval '5 minutes')
           AND o.created_at > now()-interval '45 days'
         ON CONFLICT(reference_id,authorization_id) DO UPDATE
         SET status=CASE WHEN gaia_licensing.wallet_callback_inbox.status='processing'
                    THEN 'processing' ELSE 'queued' END,
             next_attempt_at=now(),
             attempts=CASE WHEN gaia_licensing.wallet_callback_inbox.status='processing'
                      THEN gaia_licensing.wallet_callback_inbox.attempts ELSE 0 END,
             processed_at=NULL
         RETURNING id`);
      return result.rowCount;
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
        `SELECT reference_id,tenant_id,buyer_id,plan_code,amount_minor,currency,status,
          billing_period_start,billing_period_end,paid_at,provider_intent_created_at
         FROM gaia_licensing.wallet_orders WHERE reference_id=$1`,
        [referenceId]);
      return r.rows[0]??null;
    },
    async applyResult({id,referenceId,authorizationId,decision,reversalKind,providerStatus=null,proof=null}) {
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        const order=await client.query(
          "SELECT * FROM gaia_licensing.wallet_orders WHERE reference_id=$1 FOR UPDATE",[referenceId]);
        if(order.rowCount!==1) throw new Error("ORDER_NOT_FOUND");
        const current=order.rows[0];
        if(decision==="verify_order_binding") {
          // A trusted backend worker has already checked the authenticated
          // provider detail response. Repeat all available durable invariants
          // inside the locked transaction, preventing concurrent upgrades.
          if(current.status==="refunded" || current.status==="chargeback" ||
             !current.provider_intent_created_at || !current.buyer_id ||
             !current.tenant_id || !Number.isSafeInteger(current.amount_minor) ||
             current.amount_minor!==planAmount(current.plan_code) ||
             !proof || proof.amountMinor!==current.amount_minor ||
             proof.referenceId!==referenceId ||
             typeof proof.authorizationId!=="string" ||
             proof.authorizationId.length<1 ||
             (authorizationId!=="no-authorization" &&
                authorizationId!==proof.authorizationId))
            throw new Error("WALLET_PAYMENT_BINDING_NOT_VERIFIED");
          const confirmed=await client.query(
            `UPDATE gaia_licensing.wallet_orders
             SET status='paid',provider_authorization_id=$2,
                 paid_at=COALESCE(paid_at,now()),
                 binding_verified_at=COALESCE(binding_verified_at,now()),
                 reconciled_at=now(),updated_at=now()
             WHERE reference_id=$1 AND status IN ('pending','uncertain','needs_review','paid')`,
            [referenceId,proof.authorizationId]);
          if(confirmed.rowCount!==1)
            throw new Error("WALLET_PAYMENT_STATE_TRANSITION_REJECTED");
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
        } else if(decision==="not_paid" && providerStatus==="expired") {
          // Only an authenticated provider read may close an unpaid intent.
          // A paid or reversed order must never be reopened/expired here.
          await client.query(
            `UPDATE gaia_licensing.wallet_orders
             SET status='expired',reconciled_at=now(),updated_at=now()
             WHERE reference_id=$1 AND status IN ('pending','uncertain','creating','needs_review')`,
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
    async bindPaidWalletDevice({referenceId,tenantId,buyerId,deviceId}) {
      if(!/^[a-f0-9]{64}$/.test(deviceId??""))throw new Error("DEVICE_ID_INVALID");
      const client=await pool.connect();
      try {
        await client.query("BEGIN");
        // The subscription must already be financially confirmed and owned by
        // the authenticated buyer. This query alone does not grant paid status.
        const owned=await client.query(
          `SELECT o.reference_id,o.plan_code,o.billing_period_end,o.device_id
           FROM gaia_licensing.wallet_orders o
           JOIN gaia_licensing.wallet_device_keys k
             ON k.tenant_id=o.tenant_id AND k.device_id=$4
             AND k.revoked_at IS NULL
             AND k.hardware_attestation_verified_at IS NOT NULL
           WHERE o.reference_id=$1 AND o.tenant_id=$2 AND o.buyer_id=$3
             AND o.status='paid' AND o.binding_verified_at IS NOT NULL
             AND o.provider_intent_created_at IS NOT NULL
             AND o.paid_at IS NOT NULL AND o.billing_period_end>now()
             AND (o.device_id IS NULL OR o.device_id=$4)
           FOR UPDATE OF o,k`,
          [referenceId,tenantId,buyerId,deviceId]);
        if(owned.rowCount!==1) {
          await client.query("ROLLBACK");
          return null;
        }
        // PK(tenant_id) enforces a single device across renewals, upgrades,
        // and concurrent orders. ON CONFLICT DO NOTHING cannot replace it.
        await client.query(
          `INSERT INTO gaia_licensing.wallet_device_bindings
             (tenant_id,device_id,first_order_reference)
           VALUES ($1,$2,$3) ON CONFLICT (tenant_id) DO NOTHING`,
          [tenantId,deviceId,referenceId]);
        const binding=await client.query(
          `SELECT device_id FROM gaia_licensing.wallet_device_bindings
           WHERE tenant_id=$1 FOR UPDATE`,[tenantId]);
        if(binding.rowCount!==1 || binding.rows[0].device_id.trim()!==deviceId) {
          await client.query("ROLLBACK");
          return null;
        }
        const result=await client.query(
          `UPDATE gaia_licensing.wallet_orders
           SET device_id=COALESCE(device_id,$4),updated_at=now()
           WHERE reference_id=$1 AND tenant_id=$2 AND buyer_id=$3
             AND status='paid' AND binding_verified_at IS NOT NULL
             AND (device_id IS NULL OR device_id=$4)
           RETURNING reference_id,plan_code,billing_period_end,device_id`,
          [referenceId,tenantId,buyerId,deviceId]);
        if(result.rowCount!==1) {
          await client.query("ROLLBACK");
          return null;
        }
        await client.query("COMMIT");
        return result.rows[0];
      } catch(error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {client.release();}
    },
    async subscriptionOverview({tenantId,buyerId}) {
      const r=await pool.query(
        `SELECT o.reference_id,o.plan_code,o.status,o.billing_period_end,
                o.binding_verified_at, b.device_id
         FROM gaia_licensing.wallet_orders o
         LEFT JOIN gaia_licensing.wallet_device_bindings b ON b.tenant_id=o.tenant_id
         WHERE o.tenant_id=$1 AND o.buyer_id=$2
         ORDER BY o.created_at DESC LIMIT 20`,[tenantId,buyerId]);
      const orders=r.rows;
      const current=orders.find(o=>o.status==='paid' && o.binding_verified_at &&
        new Date(o.billing_period_end).getTime()>Date.now())??null;
      return {
        plan:current?.plan_code??'free',
        status:current?'active':'none',
        expiresAt:current?.billing_period_end??null,
        deviceLinked:Boolean(current?.device_id),
        deviceLimit:1,
        transactions:orders.map(o=>({
          referenceId:o.reference_id,
          plan:o.plan_code,
          status:o.status,
          expiresAt:o.billing_period_end
        })),
        paymentsEnabled:false,
        cancellationsEnabled:false,
        transferEnabled:false
      };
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
