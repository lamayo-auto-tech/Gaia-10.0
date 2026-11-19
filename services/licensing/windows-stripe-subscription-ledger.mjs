import {createHash} from "node:crypto";
import {verifyStripeSubscriptionWebhook,assessStripeSubscriptionPayment} from "./windows-stripe-subscription.mjs";

// Private server implementation, TEST mode only. Disabled unless explicitly
// initialized by the authenticated billing backend with Stripe TEST SDK.
// No direct routes, no live charges, no renderer-to-DB access.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ORDER_SQL=[
  "SELECT order_id,tenant_id,buyer_id,plan_code,amount_minor,currency,",
  "environment,price_id,checkout_session_id,stripe_subscription_id,",
  "stripe_customer_id,state",
  "FROM gaia_licensing.windows_stripe_subscription_orders WHERE order_id=$1"
].join(" ");
function normalize(row) {
  if(!row)return null;
  return {
    orderId:row.order_id,tenantId:row.tenant_id,buyerId:row.buyer_id,
    planCode:row.plan_code,amountMinor:row.amount_minor,
    currency:row.currency,provider:"stripe",environment:row.environment,
    ownerAuthenticated:true,membershipVerified:true,attemptClaimed:true,
    priceId:row.price_id,checkoutSessionId:row.checkout_session_id,
    subscriptionId:row.stripe_subscription_id,
    customerId:row.stripe_customer_id,state:row.state
  };
}
function validateOrder(row) {
  return !!row&&row.environment==="test"&&row.currency==="BRL"&&
    UUID.test(row.orderId??"")&&UUID.test(row.tenantId??"")&&UUID.test(row.buyerId??"")&&
    typeof row.priceId==="string"&&row.checkoutSessionId?.startsWith("cs_test_")&&
    ["pending","active","past_due","needs_review"].includes(row.state);
}
function bindingUnchanged(a,b) {
  return ["orderId","tenantId","buyerId","planCode","amountMinor","currency",
    "environment","priceId","checkoutSessionId","subscriptionId","customerId"].every(
    name=>a?.[name]===b?.[name]);
}
export function stripeWindowsSubscriptionLedger({pool,stripe,enabled=false}={}) {
  if(typeof pool?.query!=="function"||typeof pool?.connect!=="function")
    throw Error("STRIPE_SUBSCRIPTION_DB_REQUIRED");
  if(typeof stripe?.checkout?.sessions?.retrieve!=="function"||
     typeof stripe?.checkout?.sessions?.listLineItems!=="function"||
     typeof stripe?.subscriptions?.retrieve!=="function"||
     typeof stripe?.invoicePayments?.list!=="function"||
     typeof stripe?.invoices?.retrieve!=="function"||
     typeof stripe?.prices?.retrieve!=="function"||
     typeof stripe?.paymentIntents?.retrieve!=="function"||
     typeof stripe?.charges?.retrieve!=="function")
    throw Error("STRIPE_SUBSCRIPTION_TEST_SDK_REQUIRED");
  const allowed=()=>{if(!enabled)throw Error("STRIPE_SUBSCRIPTION_LEDGER_DISABLED");};
  return Object.freeze({
    async enqueueSignedWebhook({rawBody,signature,webhookSecret}={}){
      allowed();
      const event=verifyStripeSubscriptionWebhook({stripe,rawBody,signature,webhookSecret});
      const sha=createHash("sha256").update(rawBody).digest("hex");
      const saved=await pool.query([
        "INSERT INTO gaia_licensing.windows_stripe_webhook_inbox",
        "(event_id,event_kind,object_id,event_sha256,environment)",
        "VALUES ($1,$2,$3,$4,'test')",
        "ON CONFLICT(event_id) DO NOTHING RETURNING event_id"
      ].join(" "),[event.eventId,event.kind,event.objectId,sha]);
      if(saved.rowCount===0){
        const r=await pool.query(
          "SELECT event_sha256 FROM gaia_licensing.windows_stripe_webhook_inbox WHERE event_id=$1",
          [event.eventId]);
        if(r.rowCount!==1||r.rows[0].event_sha256!==sha)
          throw Error("STRIPE_WEBHOOK_EVENT_ID_COLLISION");
      }
      return Object.freeze({
        accepted:true,duplicate:saved.rowCount===0,
        queuedForReconciliation:event.reconcileRequired,
        licenseIssued:false
      });
    },
    /**
     * Bind a completed TEST Checkout Session to the reserved GAIA order.
     * No event payload, redirect URL or client-supplied subscription ID is
     * trusted. The authenticated worker calls this after the signed webhook
     * has been safely persisted.
     */
    async associateCompletedCheckout(orderId){
      allowed();
      if(typeof orderId!=="string"||!UUID.test(orderId))
        throw Error("STRIPE_SUBSCRIPTION_ORDER_ID_INVALID");
      const prior=await pool.query(ORDER_SQL,[orderId]);
      if(prior.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_ORDER_NOT_FOUND");
      const order=normalize(prior.rows[0]);
      if(!validateOrder(order))throw Error("STRIPE_SUBSCRIPTION_NOT_ELIGIBLE");
      if(order.subscriptionId&&order.customerId)
        return Object.freeze({bound:true,alreadyBound:true,licenseIssued:false});
      const session=await stripe.checkout.sessions.retrieve(order.checkoutSessionId);
      const subId=typeof session?.subscription==="string"
        ?session.subscription:session?.subscription?.id;
      const customerId=typeof session?.customer==="string"
        ?session.customer:session?.customer?.id;
      const meta={
        gaia_product:"windows_subscription",gaia_order:order.orderId,
        gaia_tenant:order.tenantId,gaia_buyer:order.buyerId,
        gaia_plan:order.planCode,gaia_environment:"test"
      };
      const tagged=metadata=>Object.entries(meta).every(
        ([key,value])=>metadata?.[key]===value);
      if(session?.livemode!==false||session.mode!=="subscription"||
         session.status!=="complete"||session.payment_status!=="paid"||
         session.client_reference_id!==order.orderId||!tagged(session.metadata)||
         !/^sub_[A-Za-z0-9]{6,}$/.test(subId??"")||
         !/^cus_[A-Za-z0-9]{6,}$/.test(customerId??""))
        return Object.freeze({bound:false,reason:"CHECKOUT_UNVERIFIED",licenseIssued:false});
      const subscription=await stripe.subscriptions.retrieve(subId);
      if(subscription?.livemode!==false||subscription.status!=="active"||
         subscription.id!==subId||
         (typeof subscription.customer==="string"
           ?subscription.customer:subscription.customer?.id)!==customerId||
         !tagged(subscription.metadata))
        return Object.freeze({bound:false,reason:"SUBSCRIPTION_UNVERIFIED",licenseIssued:false});
      const client=await pool.connect();let started=false;
      try{
        await client.query("BEGIN");started=true;
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,15))",[orderId]);
        const latest=await client.query(ORDER_SQL+" FOR UPDATE",[orderId]);
        if(latest.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_ORDER_CHANGED");
        const current=normalize(latest.rows[0]);
        if(!validateOrder(current)||
           current.orderId!==order.orderId||current.tenantId!==order.tenantId||
           current.buyerId!==order.buyerId||current.planCode!==order.planCode||
           current.priceId!==order.priceId||
           (current.subscriptionId&&current.subscriptionId!==subId)||
           (current.customerId&&current.customerId!==customerId))
          throw Error("STRIPE_SUBSCRIPTION_BINDING_CONFLICT");
        const saved=await client.query([
          "UPDATE gaia_licensing.windows_stripe_subscription_orders",
          "SET stripe_subscription_id=$2,stripe_customer_id=$3,",
          "state='pending',updated_at=now()",
          "WHERE order_id=$1 AND environment='test'",
          "AND state IN ('pending','needs_review')",
          "AND (stripe_subscription_id IS NULL OR stripe_subscription_id=$2)",
          "AND (stripe_customer_id IS NULL OR stripe_customer_id=$3)",
          "RETURNING order_id"
        ].join(" "),[orderId,subId,customerId]);
        if(saved.rowCount!==1)
          throw Error("STRIPE_SUBSCRIPTION_BINDING_CONFLICT");
        await client.query("COMMIT");started=false;
        return Object.freeze({bound:true,alreadyBound:false,licenseIssued:false});
      }catch(e){
        if(started)await client.query("ROLLBACK").catch(()=>{});
        throw e;
      }finally{client.release();}
    },
    async reconcile(orderId){
      allowed();
      if(typeof orderId!=="string"||!UUID.test(orderId))
        throw Error("STRIPE_SUBSCRIPTION_ORDER_ID_INVALID");
      const first=await pool.query(ORDER_SQL,[orderId]);
      if(first.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_ORDER_NOT_FOUND");
      const order=normalize(first.rows[0]);
      if(!validateOrder(order))throw Error("STRIPE_SUBSCRIPTION_NOT_ELIGIBLE");
      if(!order.subscriptionId)return Object.freeze({
        recorded:false,state:"subscription_pending",licenseIssued:false
      });
      // Read independently from Stripe, not from an inbound webhook payload.
      const session=await stripe.checkout.sessions.retrieve(order.checkoutSessionId);
      const subscription=await stripe.subscriptions.retrieve(order.subscriptionId);
      const invoiceId=typeof subscription.latest_invoice==="string"
        ? subscription.latest_invoice:subscription.latest_invoice?.id;
      if(!invoiceId)return Object.freeze({
        recorded:false,state:"invoice_pending",licenseIssued:false
      });
      const invoice=await stripe.invoices.retrieve(invoiceId);
      const [price,lineItems,invoicePayments]=await Promise.all([
        stripe.prices.retrieve(order.priceId),
        stripe.checkout.sessions.listLineItems(order.checkoutSessionId,{limit:2}),
        stripe.invoicePayments.list({invoice:invoiceId,limit:2})
      ]);
      const paymentReference=invoicePayments?.data?.length===1 &&
        invoicePayments.has_more===false &&
        invoicePayments.data[0]?.payment?.type==="payment_intent"
        ? invoicePayments.data[0].payment.payment_intent
        : null;
      const paymentId=typeof paymentReference==="string" ? paymentReference
        : paymentReference?.id;
      if(!paymentId)return Object.freeze({
        recorded:false,state:"payment_unconfirmed",licenseIssued:false
      });
      const paymentIntent=await stripe.paymentIntents.retrieve(paymentId);
      const charge=await stripe.charges.retrieve(
        typeof paymentIntent.latest_charge==="string"
          ? paymentIntent.latest_charge:paymentIntent.latest_charge?.id
      );
      const verification=assessStripeSubscriptionPayment({
        order,price,session,subscription,invoice,paymentIntent,charge,lineItems,
        invoicePayments
      });
      if(!verification.verified)return Object.freeze({
        recorded:false,state:"not_settled",reason:verification.reason,
        licenseIssued:false
      });
      const client=await pool.connect();let begun=false;
      try{
        await client.query("BEGIN");begun=true;
        await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,15))",[orderId]);
        const refreshed=await client.query(ORDER_SQL+" FOR UPDATE",[orderId]);
        if(refreshed.rowCount!==1||!bindingUnchanged(order,normalize(refreshed.rows[0])))
          throw Error("STRIPE_SUBSCRIPTION_ORDER_CHANGED");
        const current=normalize(refreshed.rows[0]);
        if(!validateOrder(current))throw Error("STRIPE_SUBSCRIPTION_STATE_CHANGED");
        const inserted=await client.query([
          "INSERT INTO gaia_licensing.windows_stripe_paid_invoices",
          "(invoice_id,order_id,tenant_id,buyer_id,plan_code,amount_minor,",
          "payment_intent_id,charge_id,stripe_subscription_id,paid_at,paid_through)",
          "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
          "ON CONFLICT(invoice_id) DO NOTHING RETURNING invoice_id"
        ].join(" "),[
          verification.providerInvoiceId,order.orderId,order.tenantId,
          order.buyerId,order.planCode,order.amountMinor,paymentIntent.id,
          charge.id,verification.providerSubscriptionId,
          new Date(verification.paidAt),new Date(verification.paidThrough)
        ]);
        const check=await client.query([
          "SELECT order_id,tenant_id,buyer_id,plan_code,amount_minor,",
          "payment_intent_id,charge_id,stripe_subscription_id,state",
          "FROM gaia_licensing.windows_stripe_paid_invoices",
          "WHERE invoice_id=$1 FOR UPDATE"
        ].join(" "),[verification.providerInvoiceId]);
        const paid=check.rows[0];
        if(check.rowCount!==1||paid.state!=="settled"||
           paid.order_id!==order.orderId||paid.tenant_id!==order.tenantId||
           paid.buyer_id!==order.buyerId||paid.plan_code!==order.planCode||
           paid.amount_minor!==order.amountMinor||
           paid.payment_intent_id!==paymentIntent.id||paid.charge_id!==charge.id||
           paid.stripe_subscription_id!==subscription.id)
          throw Error("STRIPE_SUBSCRIPTION_RECEIPT_CONFLICT");
        // Renew the proof freshness only AFTER a fresh signed-provider lookup.
        // Without this, repeated reconciliation leaves last_reconciled_at stale
        // after 15 minutes, preventing real device-proof licence issuance.
        const refreshedInvoice=await client.query([
          "UPDATE gaia_licensing.windows_stripe_paid_invoices",
          "SET last_reconciled_at=now(),",
          "paid_through=GREATEST(paid_through,$2)",
          "WHERE invoice_id=$1 AND order_id=$3 AND state='settled'",
          "AND environment='test' RETURNING invoice_id"
        ].join(" "),[
          verification.providerInvoiceId,new Date(verification.paidThrough),order.orderId
        ]);
        if(refreshedInvoice.rowCount!==1)
          throw Error("STRIPE_SUBSCRIPTION_RECEIPT_REFRESH_FAILED");
        const updated=await client.query([
          "UPDATE gaia_licensing.windows_stripe_subscription_orders",
          "SET state='active',paid_through=GREATEST(COALESCE(paid_through,$2),$2),",
          "updated_at=now() WHERE order_id=$1 AND environment='test'",
          "RETURNING order_id"
        ].join(" "),[order.orderId,new Date(verification.paidThrough)]);
        if(updated.rowCount!==1)throw Error("STRIPE_SUBSCRIPTION_UPDATE_CONFLICT");
        await client.query("COMMIT");begun=false;
        return Object.freeze({
          recorded:true,duplicate:inserted.rowCount===0,
          state:"settled",paidThrough:verification.paidThrough,
          licenseIssued:false
        });
      }catch(error){
        if(begun)await client.query("ROLLBACK").catch(()=>{});
        throw error;
      }finally{client.release();}
    }
  });
}
