import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.3";

// PicPay LINK DE PAGAMENTO (one-time), not Checkout recurring or Wallet.
// This production-capable endpoint is safely DISARMED unless dedicated
// production keys, pricebook approval, published legal terms AND operator
// switch are all configured. No charge is created without a user click.
const ORIGIN="https://ecommerce-api.svc.picpay.com";
const PLAN_AMOUNTS:Record<string,number>={starter:3990,pro:7990,studio:15990};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VERSION=/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/;
const TOKEN=/^Bearer [a-zA-Z0-9_.-]{40,8192}$/;
let connection:ReturnType<typeof postgres>|undefined;
let currentToken:{value:string;expires:number}|undefined;
let authenticating:Promise<string>|undefined;

function json(status:number,body:Record<string,unknown>,origin:string|null){
  const h:Record<string,string>={
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"no-referrer","Vary":"Origin"
  };
  if(origin){h["Access-Control-Allow-Origin"]=origin;
    h["Access-Control-Allow-Headers"]="authorization,apikey,content-type";
    h["Access-Control-Allow-Methods"]="GET,POST,OPTIONS";}
  return new Response(JSON.stringify(body),{status,headers:h});
}
function allowedOrigin(o:string|null){
  return !o||o==="https://gaia10vercel.app"||
    o==="https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com"||
    /^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(o);
}
function ready(){
  return Deno.env.get("GAIA_PICPAY_LINK_PAYMENT_MODE")==="production" &&
    Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CHARGES_ENABLED")==="true" &&
    Deno.env.get("GAIA_PICPAY_LINK_PRICES_APPROVED")==="true" &&
    VERSION.test(Deno.env.get("GAIA_PICPAY_LINK_TERMS_VERSION")??"") &&
    VERSION.test(Deno.env.get("GAIA_PICPAY_LINK_PRIVACY_VERSION")??"") &&
    (Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_ID")??"").length>=8 &&
    (Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_SECRET")??"").length>=8 &&
    !!Deno.env.get("SUPABASE_DB_URL");
}
function db(){
  const url=Deno.env.get("SUPABASE_DB_URL");
  if(!url)throw new Error("DATABASE_NOT_READY");
  connection??=postgres(url,{max:1,prepare:false,ssl:"require",
    idle_timeout:10,connect_timeout:5});
  return connection;
}
async function authenticatedUser(req:Request){
  const token=req.headers.get("authorization")??"";
  const url=Deno.env.get("SUPABASE_URL")??"";
  const key=Deno.env.get("SUPABASE_ANON_KEY")??"";
  if(!TOKEN.test(token)||!url.startsWith("https://")||!key)return null;
  try{
    const res=await fetch(url+"/auth/v1/user",{
      method:"GET",redirect:"error",signal:AbortSignal.timeout(8000),
      headers:{"Authorization":token,apikey:key,Accept:"application/json"}
    });
    if(!res.ok || Number(res.headers.get("content-length")??"0")>8192)return null;
    const raw=await res.text();if(raw.length>8192)return null;
    const user=JSON.parse(raw);
    return UUID.test(user.id??"")&&typeof user.email==="string" &&
      user.email_confirmed_at && user.is_anonymous!==true ?user.id as string:null;
  }catch{return null;}
}
async function member(userId:string){
  const rows=await db()`
    SELECT tenant_id,role FROM gaia_licensing.account_memberships
    WHERE user_id=${userId} AND state='active'
      AND role IN ('owner','billing_admin')
    ORDER BY created_at LIMIT 2`;
  return rows.length===1?rows[0]:null;
}
async function enroll(userId:string){
  return db().begin(async tx=>{
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${userId},11))`;
    const existing=await tx`
      SELECT tenant_id,role FROM gaia_licensing.account_memberships
      WHERE user_id=${userId} AND state='active'
      ORDER BY created_at LIMIT 2`;
    if(existing.length>1)throw new Error("MULTIPLE_TENANTS");
    if(existing.length===1)return {tenantId:existing[0].tenant_id,
      role:existing[0].role,created:false};
    const tenantId=crypto.randomUUID();
    await tx`INSERT INTO gaia_licensing.account_memberships
      (user_id,tenant_id,role,state,provisioned_by)
      VALUES(${userId},${tenantId},'owner','active','self_signup')`;
    return {tenantId,role:"owner",created:true};
  });
}
async function oauth(){
  if(currentToken&&currentToken.expires>Date.now()+15000)return currentToken.value;
  if(authenticating)return authenticating;
  authenticating=(async()=>{
    const res=await fetch(ORIGIN+"/oauth2/token",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{"Content-Type":"application/json",Accept:"application/json"},
      body:JSON.stringify({grant_type:"client_credentials",
        client_id:Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_ID"),
        client_secret:Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_SECRET")})
    });
    if(!res.ok||Number(res.headers.get("content-length")??"0")>8192)
      throw new Error("OAUTH_FAILED");
    const raw=await res.text();if(raw.length>8192)throw new Error("OAUTH_FAILED");
    const data=JSON.parse(raw);
    if(typeof data.access_token!=="string"||data.access_token.length<20||
       !Number.isSafeInteger(data.expires_in)||data.expires_in<30||data.expires_in>86400)
      throw new Error("OAUTH_FAILED");
    currentToken={value:data.access_token,expires:Date.now()+data.expires_in*1000};
    return currentToken.value;
  })();
  try{return await authenticating;}finally{authenticating=undefined;}
}
// Operator activates one PRIVATE database request. The next ordinary health
// check performs exactly one production OAuth exchange and stores only the
// outcome. There is no charge, subscription, secret or access token persisted.
async function performOneShotOAuthAudit(){
  const requested=await db()`UPDATE gaia_licensing.picpay_link_live_oauth_probe
    SET state='running',started_at=now(),updated_at=now()
    WHERE id=1 AND state='requested' RETURNING id`;
  if(requested.length!==1)return;
  // List secret *NAMES*, never values. Only private backend operators
  // can query this database receipt; no names appear in public HTTP JSON.
  const names=Object.keys(Deno.env.toObject()).filter(key=>
    /(?:PICPAY|GAIA_.*(?:CHECKOUT|WALLET|LINK))/i.test(key) &&
    (Deno.env.get(key)??"").length>0
  ).sort().slice(0,48);
  await db()`UPDATE gaia_licensing.picpay_link_live_oauth_probe
    SET available_picpay_secret_names=${names},updated_at=now()
    WHERE id=1 AND state='running'`;
  let outcome:string;
  const id=Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_ID")??"";
  const secret=Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_SECRET")??"";
  if(id.length<8||secret.length<8)outcome="missing_credentials";
  else{
    try{await oauth();outcome="confirmed";}
    catch{outcome="failed";}
  }
  // Separate provider, separate credentials: Wallet OAuth on api.picpay.com
  // can be confirmed without ever treating it as a Payment Link token.
  let walletState:string;
  const walletId=Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_ID")??"";
  const walletSecret=Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_SECRET")??"";
  if(walletId.length<8||walletSecret.length<8)walletState="missing_credentials";
  else{
    try{
      const res=await fetch("https://api.picpay.com/oauth2/token",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({grant_type:"client_credentials",
          client_id:walletId,client_secret:walletSecret})
      });
      if(!res.ok||Number(res.headers.get("content-length")??"0")>8192)
        throw new Error("OAUTH_NOT_CONFIRMED");
      const raw=await res.text();
      if(raw.length>8192)throw new Error("OAUTH_NOT_CONFIRMED");
      const parsed=JSON.parse(raw);
      if(typeof parsed.access_token!=="string"||parsed.access_token.length<20||
         !Number.isSafeInteger(parsed.expires_in)||parsed.expires_in<1)
        throw new Error("OAUTH_NOT_CONFIRMED");
      walletState="confirmed";
    }catch{walletState="failed";}
  }
  await db()`UPDATE gaia_licensing.picpay_link_live_oauth_probe
    SET state=${outcome},wallet_oauth_state=${walletState},
        completed_at=now(),updated_at=now()
    WHERE id=1 AND state='running'`;
}

async function createLink({plan,amount,orderNumber,expiresAt}:{
  plan:string;amount:number;orderNumber:string;expiresAt:string
}){
  const token=await oauth();
  const res=await fetch(ORIGIN+"/v1/paymentlink/create",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json",Accept:"application/json",
      Authorization:"Bearer "+token},
    body:JSON.stringify({
      charge:{
        name:"GAIA "+plan.toUpperCase(),
        description:"Pagamento avulso do GAIA; sem renovação automática",
        order_number:orderNumber,
        payment:{methods:["BRCODE","CREDIT_CARD"],
          brcode_arrangements:["PICPAY","PIX"]},
        amounts:{product:amount,delivery:0}
      },
      options:{allow_create_pix_key:false,card_max_installment_number:1,
        expired_at:expiresAt,max_payment_quantity:1}
    })
  });
  if(res.status!==201||Number(res.headers.get("content-length")??"0")>16384)
    throw new Error("PROVIDER_RESULT_UNCERTAIN");
  const raw=await res.text();if(raw.length>16384)throw new Error("PROVIDER_RESULT_UNCERTAIN");
  const data=JSON.parse(raw);
  if(data.amount!==amount||data.details?.orderNumber!==orderNumber||data.maxPaymentQuantity!==1||
     data.status!=="active"||typeof data.link!=="string")
    throw new Error("PROVIDER_RESULT_UNCERTAIN");
  const url=new URL(data.link);
  if(url.protocol!=="https:"||url.hostname!=="link.picpay.com"||
     url.port||url.username||url.password||url.hash||url.search||
     !/^\/p\/[A-Za-z0-9_-]{8,100}$/.test(url.pathname))
    throw new Error("PROVIDER_RESULT_UNCERTAIN");
  return {paymentUrl:url.toString(),linkId:url.pathname.split("/").at(-1)!};
}
async function reconcilePaymentLink(userId:string,orderId:string){
  if(!UUID.test(orderId))return {status:400,code:"ORDER_ID_INVALID"};
  const m=await member(userId);
  if(!m)return {status:403,code:"BILLING_MEMBERSHIP_REQUIRED"};
  if((Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_ID")??"").length<8||
     (Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_SECRET")??"").length<8)
    return {status:503,code:"PRODUCTION_CREDS_NOT_CONFIGURED"};
  const rows=await db()`SELECT id,payment_link_id,amount_minor,state,
    last_reconciled_at FROM gaia_licensing.picpay_link_orders
    WHERE id=${orderId} AND buyer_id=${userId} AND tenant_id=${m.tenant_id}
    LIMIT 1`;
  if(rows.length!==1||!rows[0].payment_link_id)
    return {status:404,code:"PAYMENT_ORDER_NOT_FOUND"};
  const order=rows[0];
  if(!["pending","paid_observed","needs_review"].includes(order.state))
    return {status:409,code:"PAYMENT_ORDER_NOT_RECONCILABLE"};
  if(order.last_reconciled_at&&
     Date.now()-new Date(order.last_reconciled_at).getTime()<30000)
    return {status:429,code:"RECHECK_TOO_SOON"};
  let transactions:Array<{id:string;status:string;amount:number}>;
  try{
    const token=await oauth();
    const linkId=String(order.payment_link_id);
    if(!/^[A-Za-z0-9_-]{8,100}$/.test(linkId))
      throw new Error("INVALID_PROVIDER_ID");
    const response=await fetch(
      ORIGIN+"/v1/paymentlink/"+encodeURIComponent(linkId)+
        "/transactions?page=1&perPage=100",{
      method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{Accept:"application/json",Authorization:"Bearer "+token}
    });
    if(!response.ok||Number(response.headers.get("content-length")??"0")>32768)
      throw new Error("PROVIDER_FAILED");
    const raw=await response.text();
    if(raw.length>32768)throw new Error("PROVIDER_FAILED");
    const data=JSON.parse(raw);
    if(data?.originId!==linkId||!Array.isArray(data.transactions)||
       data.transactions.length>100||data.nextPage!==null||data.currentPage!==1)
      throw new Error("INCOMPLETE_PROVIDER_RESPONSE");
    transactions=data.transactions.map((t:Record<string,unknown>)=>{
      const id=t.transactionId??t.id;
      if(typeof id!=="string"||!UUID.test(id)||
         !["DENIED","PAYED","AUTHORIZED","PENDING","CANCELLED",
           "PARTREFUNDED","REFUNDED"].includes(String(t.status))||
         !Number.isSafeInteger(t.amount)||Number(t.amount)<0)
        throw new Error("PROVIDER_STATUS_INVALID");
      return {id,status:String(t.status),amount:Number(t.amount)};
    });
  }catch{return {status:503,code:"PROVIDER_RECONCILIATION_UNAVAILABLE"};}
  const paid=transactions.filter(t=>t.status==="PAYED");
  const reversed=transactions.some(t=>["REFUNDED","PARTREFUNDED"].includes(t.status));
  const mismatch=paid.some(t=>t.amount!==order.amount_minor);
  const status=reversed||mismatch||paid.length>1?"needs_review":
    paid.length===1?"paid_observed":"pending";
  try{
    await db().begin(async tx=>{
      const bound=await tx`SELECT id,state,payment_link_id,amount_minor
        FROM gaia_licensing.picpay_link_orders
        WHERE id=${orderId} AND buyer_id=${userId}
          AND tenant_id=${m.tenant_id} FOR UPDATE`;
      if(bound.length!==1||bound[0].payment_link_id!==order.payment_link_id||
         bound[0].amount_minor!==order.amount_minor)
        throw new Error("ORDER_BINDING_CHANGED");
      for(const t of transactions)
        await tx`INSERT INTO gaia_licensing.picpay_link_provider_observations
          (order_id,transaction_id,payment_link_id,status,amount_minor)
          VALUES(${orderId},${t.id},${order.payment_link_id},
            ${t.status},${t.amount})
          ON CONFLICT DO NOTHING`;
      await tx`UPDATE gaia_licensing.picpay_link_orders
        SET state=CASE WHEN state IN ('pending','paid_observed')
                  THEN ${status} ELSE state END,
            last_reconciled_at=now(),updated_at=now()
        WHERE id=${orderId}`;
    });
  }catch{return {status:503,code:"RECONCILIATION_RECORD_FAILED"};}
  if(status==="paid_observed"){
    try{
      const token=await oauth();
      const result=await fetch(ORIGIN+"/v1/paymentlink/"+
        encodeURIComponent(String(order.payment_link_id))+"/inactive",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Accept:"application/json",Authorization:"Bearer "+token}
      });
      if(!result.ok)throw new Error("INACTIVATION_UNCONFIRMED");
    }catch{
      await db()`UPDATE gaia_licensing.picpay_link_orders
        SET state='needs_review',updated_at=now()
        WHERE id=${orderId} AND state='paid_observed'`;
      return {status:202,code:"PAYMENT_OBSERVED_INACTIVATION_REVIEW",
        paymentObserved:true,licenseActivated:false};
    }
  }
  return {status:200,code:status==="paid_observed"?
    "PAYMENT_OBSERVED_PENDING_LICENSE":"PAYMENT_NOT_CONFIRMED",
    orderId,orderStatus:status,paymentObserved:status==="paid_observed",
    licenseActivated:false};
}

async function checkout(userId:string,input:unknown){
  if(!ready())return {status:503,code:"PRODUCTION_PAYMENTS_NOT_APPROVED"};
  if(!input||typeof input!=="object"||Array.isArray(input))
    return {status:400,code:"INVALID_INPUT"};
  const body=input as Record<string,unknown>;
  if(Object.keys(body).some(k=>!["plan","idempotencyKey","termsVersion",
    "privacyVersion","consentOneTime"].includes(k))||
    typeof body.plan!=="string"||
    !Object.hasOwn(PLAN_AMOUNTS,body.plan)||
    typeof body.idempotencyKey!=="string"||!UUID.test(body.idempotencyKey)||
    body.termsVersion!==Deno.env.get("GAIA_PICPAY_LINK_TERMS_VERSION")||
    body.privacyVersion!==Deno.env.get("GAIA_PICPAY_LINK_PRIVACY_VERSION")||
    body.consentOneTime!==true)
    return {status:400,code:"CONSENT_OR_PLAN_INVALID"};
  const m=await member(userId);
  if(!m)return {status:403,code:"BILLING_MEMBERSHIP_REQUIRED"};
  const tenantId=m.tenant_id as string;
  const id=crypto.randomUUID();
  const orderNumber=crypto.randomUUID().replaceAll("-","").slice(0,12).toUpperCase();
  const amount=PLAN_AMOUNTS[body.plan];
  const expiresAt=new Date(Date.now()+86400000);
  let intent;
  try{
    intent=await db().begin(async tx=>{
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId},23))`;
      const previous=await tx`
        SELECT id,state,payment_url,plan_code,amount_minor
        FROM gaia_licensing.picpay_link_orders
        WHERE tenant_id=${tenantId} AND buyer_id=${userId}
          AND idempotency_key=${body.idempotencyKey} LIMIT 1`;
      if(previous.length) {
        if(previous[0].plan_code!==body.plan||previous[0].amount_minor!==amount)
          return {state:"conflict"};
        return {state:"previous",order:previous[0]};
      }
      const recent=await tx`
        SELECT count(*)::int AS n FROM gaia_licensing.picpay_link_orders
        WHERE tenant_id=${tenantId} AND created_at>now()-interval '24 hours'`;
      if(Number(recent[0]?.n??0)>=5)return {state:"rate_limited"};
      const open=await tx`
        SELECT 1 FROM gaia_licensing.picpay_link_orders WHERE tenant_id=${tenantId}
        AND state IN ('creating','pending','uncertain','paid_observed','needs_review')
        LIMIT 1`;
      if(open.length)return {state:"open_exists"};
      await tx`
        INSERT INTO gaia_licensing.picpay_link_orders
        (id,tenant_id,buyer_id,idempotency_key,order_number,plan_code,
         amount_minor,accepted_terms_version,accepted_privacy_version,expires_at)
        VALUES(${id},${tenantId},${userId},${body.idempotencyKey},${orderNumber},
               ${body.plan},${amount},${body.termsVersion},
               ${body.privacyVersion},${expiresAt.toISOString()})`;
      return {state:"claimed"};
    });
  }catch{return {status:503,code:"ORDER_STORAGE_UNAVAILABLE"};}
  if(intent.state==="previous"){
    if(intent.order?.state==="pending"&&typeof intent.order.payment_url==="string")
      return {status:200,code:"EXISTING_PAYMENT_LINK",
        paymentUrl:intent.order.payment_url,orderId:intent.order.id,plan:intent.order.plan_code,
        amountMinor:intent.order.amount_minor,oneTime:true};
    return {status:409,code:"PAYMENT_CREATION_RECONCILIATION_REQUIRED"};
  }
  if(intent.state!=="claimed")
    return {status:intent.state==="rate_limited"?429:409,
      code:"OPEN_PAYMENT_OR_DUPLICATE_ORDER"};
  try{
    // ONE provider POST per recorded order. Network ambiguity is never retried.
    const link=await createLink({plan:body.plan,amount,orderNumber,
      expiresAt:expiresAt.toISOString().slice(0,10)});
    const persisted=await db()`
      UPDATE gaia_licensing.picpay_link_orders
      SET state='pending',payment_url=${link.paymentUrl},
          payment_link_id=${link.linkId},provider_created_at=now(),updated_at=now()
      WHERE id=${id} AND state='creating' RETURNING id`;
    if(persisted.length!==1)throw new Error("PAYMENT_LINK_NOT_RECORDED");
    return {status:201,code:"PAYMENT_LINK_CREATED",paymentUrl:link.paymentUrl,
      amountMinor:amount,plan:body.plan,orderId:id,oneTime:true,
      licenseActivated:false};
  }catch{
    try{await db()`UPDATE gaia_licensing.picpay_link_orders SET state='uncertain',
      updated_at=now() WHERE id=${id} AND state='creating'`;}catch{console.warn("GAIA_PICPAY_LINK_UNCERTAIN_STATE_NOT_RECORDED");}
    return {status:503,code:"PAYMENT_CREATION_RECONCILIATION_REQUIRED"};
  }
}

Deno.serve(async req=>{
  const origin=req.headers.get("origin");
  if(!allowedOrigin(origin))return json(403,{code:"ORIGIN_NOT_ALLOWED"},null);
  if(req.method==="OPTIONS")return new Response(null,{
    status:204,headers:{
      "Access-Control-Allow-Origin":origin??"",
      "Access-Control-Allow-Methods":"GET,POST,OPTIONS",
      "Access-Control-Allow-Headers":"authorization,apikey,content-type",
      "Vary":"Origin"
    }
  });
  const path=new URL(req.url).pathname;
  if(req.method==="GET"&&path.endsWith("/health")){
    // A health probe can verify OAuth only if a database operator first
    // requested a one-shot audit. Never create a charge from health.
    try{await performOneShotOAuthAudit();}catch{console.warn("GAIA_PICPAY_LINK_AUDIT_UNAVAILABLE");}
    return json(200,{service:"gaia-picpay-link-gateway",mode:"one_time",
      paymentsEnabled:ready(),automaticRecurrence:false,
      licenseActivated:false},origin);
  }
  if(!["GET","POST"].includes(req.method))
    return json(405,{code:"METHOD_NOT_ALLOWED"},origin);
  const userId=await authenticatedUser(req);
  if(!userId)return json(401,{code:"CONFIRMED_LOGIN_REQUIRED"},origin);
  try{
    if(req.method==="POST"&&path.endsWith("/v1/account/enroll")){
      const data=await enroll(userId);
      return json(data.created?201:200,data,origin);
    }
    if(req.method==="GET"&&path.endsWith("/v1/wallet/my-subscription")){
      const membership=await member(userId);
      if(!membership)return json(409,{code:"ACCOUNT_ENROLLMENT_REQUIRED"},origin);
      const previous=await db()`
        SELECT id,order_number,plan_code,state,expires_at
        FROM gaia_licensing.picpay_link_orders
        WHERE tenant_id=${membership.tenant_id} AND buyer_id=${userId}
        ORDER BY created_at DESC LIMIT 15`;
      return json(200,{plan:"free",status:"none",expiresAt:null,
        deviceLinked:false,deviceLimit:1,
        transactions:previous.map(x=>({orderId:x.id,referenceId:x.order_number,
          plan:x.plan_code,status:x.state,expiresAt:x.expires_at})),
        paymentsEnabled:ready(),oneTimePayments:true,
        automaticRecurrence:false},origin);
    }
    if(req.method==="POST"&&path.endsWith("/v1/paymentlink/verify-oauth")){
      const m=await member(userId);
      if(!m)return json(403,{code:"BILLING_MEMBERSHIP_REQUIRED"},origin);
      if(Deno.env.get("GAIA_PICPAY_LINK_OAUTH_DIAGNOSTIC_ENABLED")!=="true")
        return json(503,{code:"OAUTH_DIAGNOSTIC_DISABLED"},origin);
      if((Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_ID")??"").length<8 ||
         (Deno.env.get("GAIA_PICPAY_LINK_PRODUCTION_CLIENT_SECRET")??"").length<8)
        return json(503,{code:"PRODUCTION_CREDS_NOT_CONFIGURED"},origin);
      try{
        await oauth();
        return json(200,{code:"OAUTH_CONFIRMED",
          environment:"production",chargesCreated:false},origin);
      }catch{
        return json(502,{code:"PRODUCTION_OAUTH_NOT_CONFIRMED"},origin);
      }
    }
    if(req.method==="POST"&&path.endsWith("/v1/paymentlink/reconcile")){
      const raw=await req.text();
      if(raw.length>256)return json(413,{code:"INVALID_INPUT"},origin);
      let input:unknown;
      try{input=JSON.parse(raw);}catch{return json(400,{code:"INVALID_INPUT"},origin);}
      if(!input||typeof input!=="object"||Array.isArray(input)||
         Object.keys(input).length!==1||!Object.hasOwn(input,"orderId"))
        return json(400,{code:"INVALID_INPUT"},origin);
      const response=await reconcilePaymentLink(userId,
        String((input as {orderId:unknown}).orderId));
      const {status,...body}=response;
      return json(status,body,origin);
    }
    if(req.method==="POST"&&path.endsWith("/v1/paymentlink/checkout")){
      const raw=await req.text();
      if(raw.length>4096)return json(413,{code:"INVALID_INPUT"},origin);
      let body;
      try{body=JSON.parse(raw);}catch{return json(400,{code:"INVALID_INPUT"},origin);}
      const outcome=await checkout(userId,body);
      const {status,...data}=outcome;
      return json(status,data,origin);
    }
    return json(404,{code:"NOT_FOUND"},origin);
  }catch{
    // No provider errors, credentials, SQL, JWT or PII in responses or logs.
    return json(503,{code:"PAYMENT_SERVICE_UNAVAILABLE"},origin);
  }
});
