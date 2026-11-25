// GAIA 1.6 Stripe TEST paid-invoice consumer. No Vercel dependency.
// Disabled by default. This worker records independently verified invoices
// but NEVER signs, emits, or grants a Premium license.
// A signed webhook was previously ingested into the private inbox.
// Caller must authenticate using a strong server-only bearer secret.
import postgres from "npm:postgres@3.4.5";

const NAME="gaia-stripe-160-test-invoice-worker";
const enabled=()=>Deno.env.get("GAIA_STRIPE_160_INVOICE_WORKER_ENABLED")==="true";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const invoicePattern=/^in_[A-Za-z0-9_]{6,180}$/;
const safeId=(s:string,prefix:string)=>typeof s==="string"&&s.startsWith(prefix)&&s.length<=255&&/^[A-Za-z0-9_]+$/.test(s);
const id=(v:unknown):string=>typeof v==="string"?v:
  v!==null&&typeof v==="object"&&"id" in v&&typeof v.id==="string"?v.id:"";
const catalog:Record<string,number>={starter:3990,pro:7990,studio:15990};
const asTime=(value:unknown)=>typeof value==="number"&&Number.isSafeInteger(value)&&value>0?new Date(value*1000):null;
function respond(code:number,value:Record<string,unknown>){
  return new Response(JSON.stringify(value),{status:code,headers:{
    "content-type":"application/json; charset=utf-8","cache-control":"no-store"
  }});
}
async function secretsEqual(left:string,right:string){
  if(left.length<32||right.length<32||left.length>256||right.length>256)return false;
  const enc=new TextEncoder();
  const [a,b]=await Promise.all([
    crypto.subtle.digest("SHA-256",enc.encode(left)),
    crypto.subtle.digest("SHA-256",enc.encode(right))
  ]);
  const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=0;
  for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
  return diff===0;
}
async function stripeGet(type:string,uid:string,secret:string){
  if(!safeId(uid,"")||!["invoices","subscriptions","checkout/sessions","prices",
    "payment_intents","charges"].includes(type))
    throw Error("STRIPE_INVOICE_OBJECT_ID_INVALID");
  const res=await fetch("https://api.stripe.com/v1/"+type+"/"+encodeURIComponent(uid),{
    method:"GET",redirect:"error",cache:"no-store",
    headers:{"Authorization":"Bearer "+secret,"Stripe-Version":"2026-09-30.preview"}
  });
  if(!res.ok)throw Error("STRIPE_INVOICE_PROVIDER_UNAVAILABLE");
  const out=await res.json();
  if(out?.livemode!==false||out?.id!==uid)
    throw Error("STRIPE_INVOICE_PROVIDER_ID_MISMATCH");
  return out;
}
async function stripePayments(invoiceId:string,secret:string){
  const url="https://api.stripe.com/v1/invoice_payments?invoice="+
    encodeURIComponent(invoiceId)+"&limit=2";
  const res=await fetch(url,{method:"GET",redirect:"error",cache:"no-store",
    headers:{"Authorization":"Bearer "+secret,"Stripe-Version":"2026-09-30.preview"}});
  if(!res.ok)throw Error("STRIPE_INVOICE_PAYMENT_FETCH_FAILED");
  const list=await res.json();
  if(list?.has_more!==false||list?.data?.length!==1)
    throw Error("STRIPE_INVOICE_PAYMENT_NOT_UNIQUE");
  return list.data[0];
}
const tag=(order:Record<string,unknown>)=>({
  gaia_product:"windows_subscription",gaia_order:order.order_id,
  gaia_tenant:order.tenant_id,gaia_buyer:order.buyer_id,
  gaia_plan:order.plan_code,gaia_environment:"test"
});
const equalTag=(metadata:unknown,m:Record<string,unknown>)=>
  metadata!==null&&typeof metadata==="object"&&
  Object.entries(m).every(([k,v])=>Object.hasOwn(metadata,k)&&(metadata as Record<string,unknown>)[k]===v);
type EventClaim={event_id:string,object_id:string,attempts:number};
function failCode(error:unknown){
  const s=error instanceof Error?error.message:"STRIPE_INVOICE_UNKNOWN";
  return /^[A-Z_]{5,90}$/.test(s)?s:"STRIPE_INVOICE_UNEXPECTED";
}
Deno.serve(async(req:Request)=>{
  if(req.method==="GET")return respond(200,{
    service:NAME,version:"1.6.0",environment:"test",
    enabled:enabled(),billingEnabled:false,licenseIssuanceEnabled:false,
    mode:"verified-invoice-ledger-only"
  });
  if(req.method!=="POST"||!new URL(req.url).pathname.endsWith("/"+NAME))
    return respond(405,{error:"METHOD_NOT_ALLOWED"});
  const secret=Deno.env.get("GAIA_STRIPE_TEST_SECRET_KEY")??"";
  const workerSecret=Deno.env.get("GAIA_STRIPE_160_INVOICE_WORKER_SECRET")??"";
  const dbUrl=Deno.env.get("SUPABASE_DB_URL")??"";
  if(!enabled()||!dbUrl||!workerSecret||!secret)
    return respond(503,{error:"STRIPE_INVOICE_WORKER_DISABLED"});
  if(!/^(?:sk|rk)_test_[A-Za-z0-9_]{16,}$/.test(secret))
    return respond(503,{error:"STRIPE_TEST_SECRET_INVALID"});
  const bearer=(req.headers.get("authorization")??"").replace(/^Bearer /,"");
  if(!await secretsEqual(bearer,workerSecret))
    return respond(401,{error:"UNAUTHORIZED"});
  const sql=postgres(dbUrl,{max:1,prepare:false,connect_timeout:5,idle_timeout:1});
  let claim:EventClaim|null=null;
  try{
    claim=await sql.begin(async tx=>{
      const candidates=await tx`
        SELECT event_id,object_id,attempts
        FROM gaia_licensing.windows_stripe_webhook_inbox
        WHERE event_kind='invoice.paid' AND environment='test'
          AND state IN ('queued','processing')
          AND (lease_until IS NULL OR lease_until<now())
          AND attempts<10
        ORDER BY received_at ASC
        LIMIT 1 FOR UPDATE SKIP LOCKED
      `;
      if(candidates.length!==1)return null;
      const picked=candidates[0];
      const updated=await tx`
        UPDATE gaia_licensing.windows_stripe_webhook_inbox
        SET state='processing',attempts=attempts+1,
          lease_until=now()+interval '2 minutes'
        WHERE event_id=${picked.event_id}
        RETURNING event_id,object_id,attempts
      `;
      return updated.length===1?updated[0] as EventClaim:null;
    });
    if(!claim)return respond(200,{processed:0,licenseIssued:false});
    if(!invoicePattern.test(claim.object_id))
      throw Error("STRIPE_INVOICE_ID_INVALID");
    const invoice=await stripeGet("invoices",claim.object_id,secret);
    const subId=id(invoice.parent?.subscription_details?.subscription??invoice.subscription);
    if(invoice.status!=="paid"||invoice.currency!=="brl"||
       invoice.amount_remaining!==0||!safeId(subId,"sub_"))
      throw Error("STRIPE_INVOICE_NOT_SETTLED");
    const payment=await stripePayments(invoice.id,secret);
    const intentId=id(payment?.payment?.payment_intent);
    if(payment?.livemode!==false||payment.status!=="paid"||
       id(payment.invoice)!==invoice.id||
       payment.payment?.type!=="payment_intent"||!safeId(intentId,"pi_"))
      throw Error("STRIPE_INVOICE_PAYMENT_UNVERIFIED");
    const subscription=await stripeGet("subscriptions",subId,secret);
    const intent=await stripeGet("payment_intents",intentId,secret);
    const chargeId=id(intent.latest_charge);
    if(!safeId(chargeId,"ch_"))throw Error("STRIPE_INVOICE_CHARGE_MISSING");
    const charge=await stripeGet("charges",chargeId,secret);
    const rows=await sql`
      SELECT order_id,tenant_id,buyer_id,plan_code,amount_minor,price_id,
        checkout_session_id,stripe_subscription_id,stripe_customer_id,
        state,currency,environment
      FROM gaia_licensing.windows_stripe_subscription_orders
      WHERE stripe_subscription_id=${subscription.id}
        AND environment='test' AND state IN ('pending','active')
    `;
    if(rows.length!==1)throw Error("STRIPE_INVOICE_ORDER_NOT_BOUND");
    const order=rows[0];
    if(!UUID.test(order.order_id)||!UUID.test(order.tenant_id)||
       !UUID.test(order.buyer_id)||!Object.hasOwn(catalog,order.plan_code)||
       catalog[order.plan_code]!==order.amount_minor||
       order.currency!=="BRL"||
       subscription.status!=="active"||
       id(subscription.customer)!==order.stripe_customer_id||
       id(invoice.customer)!==order.stripe_customer_id||
       !equalTag(subscription.metadata,tag(order))||
       subscription.items?.data?.length!==1||
       id(subscription.items.data[0].price)!==order.price_id||
       subscription.items.data[0].quantity!==1)
      throw Error("STRIPE_INVOICE_OWNER_OR_PLAN_MISMATCH");
    const price=await stripeGet("prices",order.price_id,secret);
    if(price.active!==true||price.type!=="recurring"||
       price.currency!=="brl"||price.unit_amount!==order.amount_minor||
       price.recurring?.interval!=="month"||price.recurring?.interval_count!==1||
       price.billing_scheme!=="per_unit")
      throw Error("STRIPE_INVOICE_PRICE_MISMATCH");
    const session=await stripeGet("checkout/sessions",order.checkout_session_id,secret);
    if(session.mode!=="subscription"||session.status!=="complete"||
       session.payment_status!=="paid"||
       session.client_reference_id!==order.order_id||
       id(session.customer)!==order.stripe_customer_id||
       id(session.subscription)!==subscription.id||
       !equalTag(session.metadata,tag(order)))
      throw Error("STRIPE_INVOICE_CHECKOUT_UNVERIFIED");
    const paidAt=asTime(invoice.status_transitions?.paid_at);
    const periodEnd=asTime(subscription.items.data[0].current_period_end);
    if(!paidAt||!periodEnd||paidAt.getTime()>Date.now()+300000||
       periodEnd.getTime()<=Date.now()||
       invoice.amount_paid!==order.amount_minor||
       payment.amount_paid!==order.amount_minor||
       intent.status!=="succeeded"||
       intent.currency!=="brl"||intent.amount_received!==order.amount_minor||
       id(charge.payment_intent)!==intent.id||charge.currency!=="brl"||
       charge.amount_captured!==order.amount_minor||
       charge.paid!==true||charge.captured!==true||
       charge.amount_refunded!==0||charge.disputed!==false)
      throw Error("STRIPE_INVOICE_PAYMENT_NOT_CAPTURED");
    await sql.begin(async tx=>{
      const locked=await tx`
        SELECT order_id,tenant_id,buyer_id,plan_code,amount_minor,
          price_id,stripe_customer_id,stripe_subscription_id,state
        FROM gaia_licensing.windows_stripe_subscription_orders
        WHERE order_id=${order.order_id} AND environment='test'
        FOR UPDATE
      `;
      if(locked.length!==1||locked[0].tenant_id!==order.tenant_id||
         locked[0].buyer_id!==order.buyer_id||
         locked[0].plan_code!==order.plan_code||
         locked[0].amount_minor!==order.amount_minor||
         locked[0].price_id!==order.price_id||
         locked[0].stripe_subscription_id!==subscription.id||
         locked[0].stripe_customer_id!==order.stripe_customer_id||
         !["pending","active"].includes(locked[0].state))
        throw Error("STRIPE_INVOICE_ORDER_RACE");
      await tx`
        INSERT INTO gaia_licensing.windows_stripe_paid_invoices
          (invoice_id,order_id,tenant_id,buyer_id,plan_code,amount_minor,
            payment_intent_id,charge_id,stripe_subscription_id,paid_at,paid_through)
        VALUES (${invoice.id},${order.order_id},${order.tenant_id},
          ${order.buyer_id},${order.plan_code},${order.amount_minor},
          ${intent.id},${charge.id},${subscription.id},${paidAt},${periodEnd})
        ON CONFLICT(invoice_id) DO NOTHING
      `;
      const existing=await tx`
        SELECT order_id,tenant_id,buyer_id,plan_code,amount_minor,
          payment_intent_id,charge_id,stripe_subscription_id,state
        FROM gaia_licensing.windows_stripe_paid_invoices
        WHERE invoice_id=${invoice.id} FOR UPDATE
      `;
      if(existing.length!==1||existing[0].order_id!==order.order_id||
         existing[0].tenant_id!==order.tenant_id||
         existing[0].buyer_id!==order.buyer_id||
         existing[0].plan_code!==order.plan_code||
         existing[0].amount_minor!==order.amount_minor||
         existing[0].payment_intent_id!==intent.id||
         existing[0].charge_id!==charge.id||
         existing[0].stripe_subscription_id!==subscription.id||
         existing[0].state!=="settled")
        throw Error("STRIPE_INVOICE_IDEMPOTENCY_CONFLICT");
      await tx`
        UPDATE gaia_licensing.windows_stripe_paid_invoices
        SET last_reconciled_at=now(),
          paid_through=GREATEST(paid_through,${periodEnd})
        WHERE invoice_id=${invoice.id} AND order_id=${order.order_id}
          AND environment='test' AND state='settled'
      `;
      const updated=await tx`
        UPDATE gaia_licensing.windows_stripe_subscription_orders
        SET state='active',paid_through=GREATEST(
          COALESCE(paid_through,${periodEnd}),${periodEnd}),
          updated_at=now()
        WHERE order_id=${order.order_id} AND environment='test'
          AND state IN ('pending','active') RETURNING order_id
      `;
      if(updated.length!==1)throw Error("STRIPE_INVOICE_ORDER_UPDATE_FAILED");
      const processed=await tx`
        UPDATE gaia_licensing.windows_stripe_webhook_inbox
        SET state='processed',lease_until=NULL,processed_at=now(),
          last_error_code=NULL
        WHERE event_id=${claim!.event_id} AND state='processing'
        RETURNING event_id
      `;
      if(processed.length!==1)throw Error("STRIPE_INVOICE_EVENT_LEASE_LOST");
    });
    return respond(200,{processed:1,verifiedInvoiceRecorded:true,
      licenseIssued:false,premiumActivated:false});
  }catch(e){
    if(claim){
      try{
        const retry=claim.attempts<10;
        await sql`
          UPDATE gaia_licensing.windows_stripe_webhook_inbox
          SET state=${retry?"queued":"needs_review"},
            lease_until=${retry?new Date(Date.now()+300000):null},
            last_error_code=${failCode(e)}
          WHERE event_id=${claim.event_id} AND state='processing'
        `;
      }catch{console.error("STRIPE_INVOICE_RETRY_STATE_WRITE_FAILED");}
    }
    return respond(503,{error:"STRIPE_INVOICE_RECONCILIATION_REQUIRED"});
  }finally{
    try{await sql.end({timeout:5});}catch{console.error("STRIPE_INVOICE_DB_CLOSE_FAILED");}
  }
});
