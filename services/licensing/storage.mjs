import { secretHash } from "./crypto.mjs";
/** Store expects a dedicated pg.Pool and a private PostgreSQL schema. */
export function postgresStore(pool) {
  return {
    async create({id,plan,amountMinor,activationCode}) {
      await pool.query("INSERT INTO gaia_licensing.orders(id,plan_code,amount_minor,activation_hash) VALUES($1,$2,$3,$4)",[id,plan,amountMinor,secretHash(activationCode)]);
    },
    async updateCreated(id,qrCode) {
      const r=await pool.query("UPDATE gaia_licensing.orders SET status='pending',pix_qr_code=$2,updated_at=now() WHERE id=$1 AND status='created' RETURNING id",[id,qrCode]);
      if(r.rowCount!==1)throw new Error("ORDER_STATE_CONFLICT");
    },
    async markUncertain(id) {
      await pool.query("UPDATE gaia_licensing.orders SET status='uncertain',updated_at=now() WHERE id=$1 AND status='created'",[id]);
    },
    async read(id) {
      const r=await pool.query("SELECT id,plan_code,amount_minor,status,activation_hash,device_id,pix_qr_code,paid_until FROM gaia_licensing.orders WHERE id=$1",[id]);
      return r.rows[0]??null;
    },
    async settle(id,expectedMinor) {
      const r=await pool.query("UPDATE gaia_licensing.orders SET status='paid',paid_at=now(),paid_until=now()+interval '1 month',updated_at=now() WHERE id=$1 AND amount_minor=$2 AND status IN ('pending','uncertain') AND paid_at IS NULL RETURNING id",[id,expectedMinor]);
      return r.rowCount===1;
    },
    async revoke(id) {
      // New online entitlement is blocked after verified refund/chargeback.
      const r=await pool.query(
        "UPDATE gaia_licensing.orders SET status='revoked',paid_until=LEAST(COALESCE(paid_until,now()),now()),updated_at=now() WHERE id=$1 AND status IN ('paid','pending','uncertain') RETURNING id",
        [id]
      );
      return r.rowCount===1;
    },
    async bindDevice(id,activationCode,deviceId) {
      const r=await pool.query("UPDATE gaia_licensing.orders SET device_id=COALESCE(device_id,$3),updated_at=now() WHERE id=$1 AND activation_hash=$2 AND status='paid' AND paid_until>now() AND (device_id IS NULL OR device_id=$3) RETURNING id,plan_code,paid_until,device_id",[id,secretHash(activationCode),deviceId]);
      return r.rows[0]??null;
    },
    async recordWebhook(eventId,orderId) {
      const r=await pool.query("INSERT INTO gaia_licensing.webhook_events(event_id,order_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING event_id",[eventId,orderId]);
      return r.rowCount===1;
    },
    async handledWebhook(eventId,status) {
      await pool.query("UPDATE gaia_licensing.webhook_events SET reconciled_at=now(),status=$2 WHERE event_id=$1",[eventId,status]);
    },
  };
}
