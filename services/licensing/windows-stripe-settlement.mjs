import {stripeWindowsReadOnlyReconciler} from "./windows-stripe-reconcile.mjs";

// STAGING ONLY. Authenticated Stripe TEST SDK reads precede DB writes.
// Recording a financial receipt never grants a Premium entitlement.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SELECT_ORDER=[
  "SELECT order_id,tenant_id,buyer_id,plan_code,provider,environment,",
  "amount_minor,currency,period_days,provider_reference,status",
  "FROM gaia_licensing.windows_provider_orders WHERE order_id=$1"
].join(" ");
function normalize(row){
  return row&&{
    orderId:row.order_id,tenantId:row.tenant_id,ownerId:row.buyer_id,
    planCode:row.plan_code,provider:row.provider,
    environment:row.environment,amountMinor:row.amount_minor,
    currency:row.currency,periodDays:row.period_days,
    providerReference:row.provider_reference,status:row.status
  };
}
const INSERT_RECEIPT=[
  "INSERT INTO gaia_licensing.windows_provider_receipts",
  "(order_id,tenant_id,buyer_id,provider,environment,provider_payment_id,",
  "plan_code,amount_minor,currency,state,settled_at)",
  "VALUES($1,$2,$3,'stripe','test',$4,$5,$6,'BRL','settled',$7)",
  "ON CONFLICT(order_id) DO NOTHING RETURNING receipt_id"
].join(" ");
const READ_RECEIPT=[
  "SELECT receipt_id,tenant_id,buyer_id,provider,environment,",
  "provider_payment_id,plan_code,amount_minor,currency,refunded_minor,state",
  "FROM gaia_licensing.windows_provider_receipts WHERE order_id=$1 FOR UPDATE"
].join(" ");
const UPDATE_ORDER=[
  "UPDATE gaia_licensing.windows_provider_orders SET",
  "status='paid',settled_at=COALESCE(settled_at,$2),",
  "last_reconciled_at=now(),updated_at=now()",
  "WHERE order_id=$1 AND status IN ('pending','uncertain','paid')",
  "AND provider='stripe' AND environment='test' RETURNING order_id"
].join(" ");
export function windowsStripeSettlementStore({pool,stripe,enabled=false}={}){
  if(typeof pool?.query!=="function"||typeof pool?.connect!=="function")
    throw Error("WINDOWS_SETTLEMENT_DB_REQUIRED");
  const reader=stripeWindowsReadOnlyReconciler(stripe);
  return Object.freeze({
    async reconcile(orderId){
      if(!enabled)throw Error("WINDOWS_SETTLEMENT_DISABLED");
      if(typeof orderId!=="string"||!UUID.test(orderId))
        throw Error("WINDOWS_SETTLEMENT_REFERENCE_INVALID");
      const first=await pool.query(SELECT_ORDER,[orderId]);
      if(first.rowCount!==1)throw Error("WINDOWS_SETTLEMENT_ORDER_NOT_FOUND");
      const snapshot=normalize(first.rows[0]);
      if(snapshot.provider!=="stripe"||snapshot.environment!=="test"||
         !["pending","uncertain","paid"].includes(snapshot.status))
        throw Error("WINDOWS_SETTLEMENT_ORDER_NOT_ELIGIBLE");
      // Independent provider GET happens before taking the row-level lock.
      const proof=await reader.inspect(snapshot);
      if(!proof.verified)return Object.freeze({
        recorded:false,licenseIssued:false,state:proof.state,reason:proof.reason
      });
      const client=await pool.connect();
      let begun=false;
      try {
        await client.query("BEGIN");begun=true;
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 12))",[orderId]);
        const locked=await client.query(SELECT_ORDER+" FOR UPDATE",[orderId]);
        if(locked.rowCount!==1)throw Error("WINDOWS_SETTLEMENT_ORDER_CHANGED");
        const current=normalize(locked.rows[0]);
        const {status:ignore1,...was}=snapshot;
        const {status:ignore2,...now}=current;
        if(Object.keys(was).some(k=>was[k]!==now[k])||
           !["pending","uncertain","paid"].includes(current.status))
          throw Error("WINDOWS_SETTLEMENT_ORDER_CHANGED");
        const inserted=await client.query(INSERT_RECEIPT,[
          orderId,current.tenantId,current.ownerId,proof.providerPaymentId,
          current.planCode,proof.amountMinor,new Date(proof.settledAt)
        ]);
        const receipts=await client.query(READ_RECEIPT,[orderId]);
        if(receipts.rowCount!==1)throw Error("WINDOWS_SETTLEMENT_RECEIPT_MISSING");
        const r=receipts.rows[0];
        if(r.tenant_id!==current.tenantId||r.buyer_id!==current.ownerId||
           r.provider!=="stripe"||r.environment!=="test"||
           r.provider_payment_id!==proof.providerPaymentId||
           r.plan_code!==current.planCode||r.amount_minor!==current.amountMinor||
           r.currency!=="BRL"||r.refunded_minor!==0||r.state!=="settled")
          throw Error("WINDOWS_SETTLEMENT_RECEIPT_CONFLICT");
        const updated=await client.query(UPDATE_ORDER,[orderId,new Date(proof.settledAt)]);
        if(updated.rowCount!==1)throw Error("WINDOWS_SETTLEMENT_STATE_CONFLICT");
        await client.query("COMMIT");begun=false;
        return Object.freeze({recorded:true,duplicate:inserted.rowCount===0,
          state:"settled",licenseIssued:false});
      }catch(error){
        if(begun){try{await client.query("ROLLBACK");}catch{}}
        throw error;
      }finally{client.release();}
    }
  });
}
