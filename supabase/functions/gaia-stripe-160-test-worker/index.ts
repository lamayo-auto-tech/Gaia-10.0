// GAIA 1.6 - Stripe TEST event consumer, phase 1.
// Safely binds Checkout Session -> reserved tenant order. Does NOT confirm
// an invoice, create a charge, issue licenses or activate Premium.
// Disabled by default. Invoke ONLY from a trusted server-side scheduler.
// Required secrets: SUPABASE_DB_URL, GAIA_STRIPE_160_WORKER_SECRET,
// GAIA_STRIPE_TEST_SECRET_KEY, GAIA_STRIPE_160_TEST_WORKER_ENABLED=true.
// Never expose secrets through Wix, Electron, GitHub Actions, or client code.
import postgres from "npm:postgres@3.4.5";

const name="gaia-stripe-160-test-worker";
const enabled=()=>Deno.env.get("GAIA_STRIPE_160_TEST_WORKER_ENABLED")==="true";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const checkoutId=/^cs_test_[A-Za-z0-9]{6,220}$/;
const subId=/^sub_[A-Za-z0-9]{6,120}$/;
const cusId=/^cus_[A-Za-z0-9]{6,120}$/;
const encoder=new TextEncoder();
const plans=new Set(["starter","pro","studio"]);
function reply(status:number, body:Record<string,unknown>){
  return new Response(JSON.stringify(body),{status,headers:{
    "content-type":"application/json; charset=utf-8",
    "cache-control":"no-store"
  }});
}
async function equalSecret(candidate:string, expected:string){
  if(candidate.length<32||candidate.length>256||expected.length<32||expected.length>256)return false;
  const a=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(candidate)));
  const b=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(expected)));
  let mismatch=0;
  for(let i=0;i<a.length;i++)mismatch|=a[i]^b[i];
  return mismatch===0;
}
async function stripeGet(id:string, path:"checkout/sessions"|"subscriptions",secret:string){
  const response=await fetch("https://api.stripe.com/v1/"+path+"/"+encodeURIComponent(id),{
    method:"GET",redirect:"error",cache:"no-store",
    headers:{"Authorization":"Bearer "+secret,
      "Stripe-Version":"2026-09-30.preview"}
  });
  if(!response.ok)throw Error("STRIPE_TEST_FETCH_NOT_VERIFIED");
  const value=await response.json();
  if(value?.livemode!==false)throw Error("STRIPE_TEST_PROVIDER_LIVEMODE_MISMATCH");
  return value;
}
const metadata=(order:Record<string,unknown>)=>({
  gaia_product:"windows_subscription",
  gaia_order:String(order.order_id),
  gaia_tenant:String(order.tenant_id),
  gaia_buyer:String(order.buyer_id),
  gaia_plan:String(order.plan_code),
  gaia_environment:"test"
});
const matches=(data:unknown, expected:Record<string,string>)=>
  data!==null&&typeof data==="object"&&
  Object.entries(expected).every(([k,v])=>Object.hasOwn(data,k)&&(data as Record<string,unknown>)[k]===v);
type Claimed={event_id:string,object_id:string,attempts:number};
function failCode(error:unknown){
  const code=error instanceof Error?error.message:"STRIPE_WORKER_UNKNOWN";
  return /^[A-Z_]{5,90}$/.test(code)?code:"STRIPE_WORKER_UNEXPECTED";
}
Deno.serve(async req=>{
  if(req.method==="GET"){
    return reply(200,{service:name,version:"1.6.0",environment:"test",
      state:enabled()?"configured":"disabled",paymentsEnabled:false,
      licensingEnabled:false,consumerMode:"checkout-binding-only"});
  }
  if(req.method!=="POST")return reply(405,{error:"METHOD_NOT_ALLOWED"});
  if(!new URL(req.url).pathname.endsWith("/"+name))
    return reply(404,{error:"NOT_FOUND"});
  const workerSecret=Deno.env.get("GAIA_STRIPE_160_WORKER_SECRET")??"";
  const stripeSecret=Deno.env.get("GAIA_STRIPE_TEST_SECRET_KEY")??"";
  const dbUrl=Deno.env.get("SUPABASE_DB_URL")??"";
  if(!enabled()||!workerSecret||!stripeSecret||!dbUrl)
    return reply(503,{error:"STRIPE_TEST_WORKER_NOT_CONFIGURED"});
  if(!/^(?:sk|rk)_test_[A-Za-z0-9_]{16,}$/.test(stripeSecret))
    return reply(503,{error:"STRIPE_TEST_KEY_UNAVAILABLE"});
  const candidate=(req.headers.get("authorization")??"").replace(/^Bearer /,"");
  if(!await equalSecret(candidate,workerSecret))
    return reply(401,{error:"UNAUTHORIZED"});
  // Process at most ONE item per invocation; no arbitrary event ID input.
  const sql=postgres(dbUrl,{max:1,prepare:false,connect_timeout:5,idle_timeout:1});
  let claimed:Claimed|null=null;
  try{
    claimed=await sql.begin(async tx=>{
      const items=await tx`
        SELECT event_id,object_id,attempts
        FROM gaia_licensing.windows_stripe_webhook_inbox
        WHERE event_kind='checkout.session.completed'
          AND environment='test'
          AND state IN ('queued','processing')
          AND (lease_until IS NULL OR lease_until<now())
          AND attempts<10
        ORDER BY received_at ASC
        LIMIT 1 FOR UPDATE SKIP LOCKED
      `;
      if(items.length!==1)return null;
      const item=items[0];
      const saved=await tx`
        UPDATE gaia_licensing.windows_stripe_webhook_inbox
        SET state='processing', attempts=attempts+1,
          lease_until=now()+interval '2 minutes'
        WHERE event_id=${item.event_id}
        RETURNING event_id,object_id,attempts
      `;
      return saved.length===1?saved[0] as Claimed:null;
    });
    if(!claimed)return reply(200,{processed:0,licensesIssued:0});
    if(!checkoutId.test(claimed.object_id))
      throw Error("STRIPE_CHECKOUT_ID_INVALID");
    const session=await stripeGet(claimed.object_id,"checkout/sessions",stripeSecret);
    const orderId=session?.client_reference_id;
    if(!uuid.test(orderId??"")||session?.id!==claimed.object_id||
       session.mode!=="subscription"||session.status!=="complete"||
       session.payment_status!=="paid"||
       session.metadata?.gaia_order!==orderId)
      throw Error("STRIPE_CHECKOUT_NOT_SETTLED");
    const subscriptionId=typeof session.subscription==="string"
      ?session.subscription:session.subscription?.id;
    const customerId=typeof session.customer==="string"
      ?session.customer:session.customer?.id;
    if(!subId.test(subscriptionId??"")||!cusId.test(customerId??""))
      throw Error("STRIPE_CHECKOUT_BINDING_MISSING");
    const subscription=await stripeGet(subscriptionId,"subscriptions",stripeSecret);
    if(subscription.id!==subscriptionId||subscription.status!=="active"||
       (typeof subscription.customer==="string"
        ?subscription.customer:subscription.customer?.id)!==customerId)
      throw Error("STRIPE_SUBSCRIPTION_INACTIVE");
    await sql.begin(async tx=>{
      const found=await tx`
        SELECT order_id,tenant_id,buyer_id,plan_code,amount_minor,price_id,
          checkout_session_id,stripe_subscription_id,stripe_customer_id,state
        FROM gaia_licensing.windows_stripe_subscription_orders
        WHERE order_id=${orderId} AND environment='test'
        FOR UPDATE
      `;
      if(found.length!==1)throw Error("STRIPE_ORDER_NOT_FOUND");
      const order=found[0];
      const tag=metadata(order);
      if(!plans.has(order.plan_code)||
         order.checkout_session_id!==session.id||
         !["pending","needs_review"].includes(order.state)||
         !matches(session.metadata,tag)||
         !matches(subscription.metadata,tag)||
         subscription.items?.data?.length!==1||
         (typeof subscription.items.data[0].price==="string"
          ?subscription.items.data[0].price:
           subscription.items.data[0].price?.id)!==order.price_id||
         subscription.items.data[0].quantity!==1||
         (order.stripe_subscription_id&&order.stripe_subscription_id!==subscriptionId)||
         (order.stripe_customer_id&&order.stripe_customer_id!==customerId))
        throw Error("STRIPE_ORDER_BINDING_MISMATCH");
      const bound=await tx`
        UPDATE gaia_licensing.windows_stripe_subscription_orders
        SET stripe_subscription_id=${subscriptionId},
            stripe_customer_id=${customerId},
            updated_at=now()
        WHERE order_id=${orderId}
          AND state IN ('pending','needs_review')
          AND environment='test'
          AND checkout_session_id=${session.id}
          AND (stripe_subscription_id IS NULL OR stripe_subscription_id=${subscriptionId})
          AND (stripe_customer_id IS NULL OR stripe_customer_id=${customerId})
        RETURNING order_id
      `;
      if(bound.length!==1)throw Error("STRIPE_ORDER_BINDING_CONFLICT");
      const done=await tx`
        UPDATE gaia_licensing.windows_stripe_webhook_inbox
        SET state='processed',lease_until=NULL,processed_at=now(),
            last_error_code=NULL
        WHERE event_id=${claimed!.event_id} AND state='processing'
        RETURNING event_id
      `;
      if(done.length!==1)throw Error("STRIPE_EVENT_LEASE_LOST");
    });
    return reply(200,{processed:1,checkoutBound:true,
      paymentsConfirmed:false,licensesIssued:0});
  }catch(error){
    // No Premium and no receipt was generated. Avoid poisoning the queue:
    // transient errors are retried with a backoff, eventually quarantined.
    if(claimed){
      try{
        const retry=(claimed.attempts??0)<10;
        await sql`
          UPDATE gaia_licensing.windows_stripe_webhook_inbox
          SET state=${retry?"queued":"needs_review"},
              lease_until=${retry?new Date(Date.now()+300000):null},
              last_error_code=${failCode(error)}
          WHERE event_id=${claimed.event_id} AND state='processing'
        `;
      }catch{console.error("STRIPE_TEST_WORKER_RETRY_STATE_WRITE_FAILED");}
    }
    return reply(503,{error:"STRIPE_TEST_WORKER_RECONCILIATION_REQUIRED"});
  }finally{
    try{await sql.end({timeout:5});}catch{console.error("STRIPE_TEST_WORKER_DB_CLOSE_FAILED");}
  }
});
