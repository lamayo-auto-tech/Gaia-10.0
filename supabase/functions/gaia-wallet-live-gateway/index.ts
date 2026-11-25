import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.3";

// GAIA Wallet: real prepaid 30-day access, NOT silent auto-renewal.
// NEVER expose OAuth credentials to Windows or the public site.
const ROOT="https://api.picpay.com";
const PAYMENTS=ROOT+"/ecommerce/v2/payments";
const BASE="https://mcyazcafcjefpqawepcy.supabase.co";
const CALLBACK=BASE+"/functions/v1/gaia-wallet-live-callback";
const RETURN="https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/pagamentos.html";
const PRICES:Record<string,number>={starter:3990,pro:7990,studio:15990};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_BEARER=/^Bearer [A-Za-z0-9_.-]{40,8192}$/;
const NAME=/^[\p{L} .'-]{2,80}$/u;
// Reject obvious bad payer documents before recording a financial intent.
// This does not prove the buyer owns the CPF; PicPay still authenticates payer.
function validCpf(value:unknown):value is string {
  if(typeof value!=="string"||!/^[0-9]{11}$/.test(value)||
     /^([0-9])\1{10}$/.test(value))return false;
  const digits=[...value].map(Number);
  for(const length of [9,10]){
    const sum=digits.slice(0,length)
      .reduce((total,digit,index)=>total+digit*(length+1-index),0);
    const digit=(sum*10)%11;
    if(digits[length]!== (digit===10?0:digit))return false;
  }
  return true;
}
const DAY=86400000;
let pool:ReturnType<typeof postgres>|undefined;
let cached:{token:string,until:number}|undefined;
let authentication:Promise<string>|undefined;
// One diagnostics request per authenticated billing tenant per minute per isolate.
// This endpoint never writes to the payment ledger or creates an order.
const diagnosticAttemptAt=new Map<string,number>();

function response(status:number,data:Record<string,unknown>,origin?:string|null){
  const headers:Record<string,string>={
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"no-referrer","Vary":"Origin"
  };
  if(origin){
    headers["Access-Control-Allow-Origin"]=origin;
    headers["Access-Control-Allow-Headers"]="authorization,apikey,content-type";
    headers["Access-Control-Allow-Methods"]="POST,GET,OPTIONS";
  }
  return new Response(JSON.stringify(data),{status,headers});
}
function originAllowed(origin:string|null){
  return !origin||
    origin==="https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com"||
    /^http:\/\/(?:localhost|127\.0\.0\.1):[1-9]\d{1,4}$/.test(origin);
}
function db(){
  const uri=Deno.env.get("SUPABASE_DB_URL");
  if(!uri)throw new Error("PRIVATE_DB_UNAVAILABLE");
  pool??=postgres(uri,{max:2,prepare:false,ssl:"require",
    idle_timeout:15,connect_timeout:5});
  return pool;
}
function secureEqual(a:string,b:string){
  // This comparison only checks an operator-only service_role bearer, not
  // a customer token. Use digest equality instead of early exit.
  if(a.length!==b.length||b.length<40)return false;
  let different=0;
  for(let i=0;i<a.length;i++)different|=a.charCodeAt(i)^b.charCodeAt(i);
  return different===0;
}
async function userId(req:Request,allowAnonymous=false):Promise<string|null>{
  const bearer=req.headers.get("authorization")??"";
  const authUrl=Deno.env.get("SUPABASE_URL")??"";
  const key=Deno.env.get("SUPABASE_ANON_KEY")??"";
  if(!SAFE_BEARER.test(bearer)||!authUrl.startsWith("https://")||!key)return null;
  try{
    const r=await fetch(authUrl+"/auth/v1/user",{
      method:"GET",redirect:"error",signal:AbortSignal.timeout(8000),
      headers:{Authorization:bearer,apikey:key,Accept:"application/json"}
    });
    if(!r.ok||Number(r.headers.get("content-length")??"0")>8192)return null;
    const raw=await r.text();if(raw.length>8192)return null;
    const u=JSON.parse(raw);
    // Guest checkout uses a real Supabase anonymous JWT bound to this
    // installation, never an unauthenticated public checkout endpoint.
    const identified=!!u.email_confirmed_at&&u.is_anonymous!==true;
    const guest=allowAnonymous&&u.is_anonymous===true;
    return UUID.test(u?.id??"")&&
      ((identified&&typeof u.email==="string")||guest)?u.id:null;
  }catch{return null;}
}
async function membership(id:string){
  const rows=await db()`SELECT tenant_id,role
     FROM gaia_licensing.account_memberships
    WHERE user_id=${id} AND state='active'
      AND role IN ('owner','billing_admin')
    ORDER BY created_at LIMIT 2`;
  return rows.length===1?rows[0]:null;
}
async function enroll(id:string){
  return db().begin(async tx=>{
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${id},11))`;
    const previous=await tx`SELECT tenant_id,role FROM gaia_licensing.account_memberships
      WHERE user_id=${id} AND state='active' ORDER BY created_at LIMIT 2`;
    if(previous.length>1)throw new Error("AMBIGUOUS_TENANT");
    if(previous.length===1)return {tenantId:previous[0].tenant_id,created:false};
    const tenant=crypto.randomUUID();
    await tx`INSERT INTO gaia_licensing.account_memberships
       (tenant_id,user_id,role,state,provisioned_by)
       VALUES(${tenant},${id},'owner','active','self_signup')`;
    return {tenantId:tenant,created:true};
  });
}
async function policy(){
  const rows=await db()`SELECT c.charges_enabled,c.prices_approved,c.terms_version,
     c.privacy_version,c.terms_url,p.wallet_oauth_state
     FROM gaia_licensing.wallet_live_payment_controls c
     JOIN gaia_licensing.picpay_link_live_oauth_probe p ON p.id=1
     WHERE c.id=1`;
  const p=rows[0]??{};
  const valid= p.charges_enabled===true&&p.prices_approved===true&&
    p.wallet_oauth_state==="confirmed"&&
    typeof p.terms_version==="string"&&typeof p.privacy_version==="string"&&
    typeof p.terms_url==="string"&&
    (Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_ID")??"").length>=8&&
    (Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_SECRET")??"").length>=8&&
    (Deno.env.get("GAIA_PICPAY_WALLET_SELLER_TOKEN")??"").length>=16;
  return {enabled:valid,termsVersion:p.terms_version,
    privacyVersion:p.privacy_version,termsUrl:p.terms_url};
}
async function oauth(){
  if(cached&&cached.until>Date.now()+10000)return cached.token;
  if(authentication)return authentication;
  authentication=(async()=>{
    const id=Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_ID")??"";
    const secret=Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_SECRET")??"";
    if(id.length<8||secret.length<8)throw Error("WALLET_KEYS_MISSING");
    const res=await fetch(ROOT+"/oauth2/token",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{"Content-Type":"application/json",Accept:"application/json"},
      body:JSON.stringify({grant_type:"client_credentials",
        client_id:id,client_secret:secret})
    });
    if(!res.ok) {
      // Status code only. Never record bearer, OAuth payload or provider body.
      console.warn("GAIA_WALLET_OAUTH_HTTP_STATUS",res.status);
      throw Error("PIC_PAY_AUTH_UNAVAILABLE");
    }
    if(Number(res.headers.get("content-length")??"0")>8192)
      throw Error("PIC_PAY_AUTH_UNAVAILABLE");
    const raw=await res.text();if(raw.length>8192)throw Error("PIC_PAY_AUTH_UNAVAILABLE");
    const data=JSON.parse(raw);
    if(typeof data.access_token!=="string"||data.access_token.length<20||
       !Number.isInteger(data.expires_in)||data.expires_in<30)
      throw Error("PIC_PAY_AUTH_UNAVAILABLE");
    cached={token:data.access_token,until:Date.now()+data.expires_in*1000};
    return data.access_token;
  })();
  try{return await authentication;}finally{authentication=undefined;}
}
async function picpayGet(uri:string){
  const bearer=await oauth();
  const res=await fetch(uri,{
    method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{Authorization:"Bearer "+bearer,Accept:"application/json"}
  });
  if(!res.ok) {
    // Read-only reconciliation logging: endpoint class + HTTP status only.
    // Never log URL, order reference, buyer identity, headers or response body.
    console.warn("GAIA_WALLET_RECONCILE_PROVIDER_HTTP",uri.endsWith("/status")?"status":"details",res.status);
    if(res.status===401||res.status===403)
      throw Error("PIC_PAY_PROVIDER_AUTHORIZATION_DENIED");
    if(res.status===404)
      throw Error("PIC_PAY_REFERENCE_NOT_FOUND");
    throw Error("PIC_PAY_READ_FAILED");
  }
  if(Number(res.headers.get("content-length")??0)>16384)
    throw Error("PIC_PAY_READ_FAILED");
  const raw=await res.text();
  if(raw.length>16384)throw Error("PIC_PAY_READ_FAILED");
  const data=JSON.parse(raw);
  if(!data||typeof data!=="object"||Array.isArray(data))
    throw Error("PIC_PAY_READ_FAILED");
  return data;
}
function minor(value:unknown):number{
  if(typeof value!=="number"||!Number.isFinite(value)||value<0||
     value>100000||Math.abs(value*100-Math.round(value*100))>0.001)
    throw Error("PAYMENT_VALUE_UNTRUSTED");
  return Math.round(value*100);
}
async function providerPaymentState(ref:string,expected:number){
  if(!UUID.test(ref))throw Error("REFERENCE_INVALID");
  const id=encodeURIComponent(ref);
  // PicPay's published OpenAPI defines summary.paid/refunded in BRL.
  const [status,details]=await Promise.all([
    picpayGet(PAYMENTS+"/"+id+"/status"),
    picpayGet(PAYMENTS+"/"+id)
  ]);
  if((status.referenceId!==undefined&&status.referenceId!==ref)||
     details.referenceId!==ref||
     status.status!==details.status||
     !["created","expired","authorized","paid","refunded","chargeback","analysis"]
       .includes(status.status)||
     !details.summary || typeof details.summary!=="object")
    throw Error("PROVIDER_RECEIPT_MISMATCH");
  // PicPay status summary and authorizationId are optional in its OpenAPI.
  // The independent details response contains the authoritative amounts.
  // Compare additional status fields only when present, never invent zeros.
  const b=minor(details.summary.paid),br=minor(details.summary.refunded);
  const a=status.summary?.paid===undefined?b:minor(status.summary.paid);
  const ar=status.summary?.refunded===undefined?br:minor(status.summary.refunded);
  if(a!==b||ar!==br||ar>a||br>b||
     (status.authorizationId!==undefined&&
      details.authorizationId!==status.authorizationId)||
     (details.authorizationId!==undefined&&
       (typeof details.authorizationId!=="string"||
        details.authorizationId.length<1)))
    throw Error("PROVIDER_RECEIPT_MISMATCH");
  // Enforce zero refunds even if the provider omitted a refunds array.
  const paid=status.status==="paid"&&a===expected&&ar===0&&
    (!Array.isArray(details.refunds)||details.refunds.length===0);
  return Object.freeze({status:status.status,paidMinor:a,refundedMinor:ar,
    paid,authorizationId:typeof details.authorizationId==="string"?
      details.authorizationId:null});
}
async function checkout(id:string,input:unknown){
  const config=await policy();
  if(!config.enabled)return {http:503,code:"WALLET_CHARGES_DISABLED"};
  if(!input||typeof input!=="object"||Array.isArray(input))
    return {http:400,code:"INVALID_REQUEST"};
  const data=input as Record<string,unknown>;
  const buyer=data.buyer as Record<string,unknown>|undefined;
  if(Object.keys(data).some(k=>!["plan","idempotencyKey","termsVersion",
    "privacyVersion","acceptedPolicies","buyer"].includes(k))||
    typeof data.plan!=="string"||!Object.hasOwn(PRICES,data.plan)||
    typeof data.idempotencyKey!=="string"||!UUID.test(data.idempotencyKey)||
    data.termsVersion!==config.termsVersion||
    data.privacyVersion!==config.privacyVersion||
    data.acceptedPolicies!==true||!buyer||
    typeof buyer.firstName!=="string"||!NAME.test(buyer.firstName)||
    typeof buyer.lastName!=="string"||!NAME.test(buyer.lastName)||
    !validCpf(buyer.document))
    return {http:400,code:"CONSENT_OR_BUYER_INVALID"};
  const m=await membership(id);
  if(!m)return {http:403,code:"BILLING_MEMBERSHIP_REQUIRED"};
  const tenant=m.tenant_id as string;
  const referenceId=crypto.randomUUID(),amount=PRICES[data.plan];
  const now=new Date(),end=new Date(Date.now()+30*DAY);
  const expiresAt=new Date(Date.now()+20*60000).toISOString();
  let intent;
  try{
    intent=await db().begin(async tx=>{
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${tenant},71))`;
      const old=await tx`SELECT reference_id,plan_code,amount_minor,
         status,payment_url FROM gaia_licensing.wallet_orders
        WHERE tenant_id=${tenant} AND buyer_id=${id}
          AND idempotency_key=${data.idempotencyKey} LIMIT 1`;
      if(old.length){
        if(old[0].plan_code!==data.plan||old[0].amount_minor!==amount)
          return {type:"conflict"};
        return {type:"existing",order:old[0]};
      }
      const opened=await tx`SELECT 1 FROM gaia_licensing.wallet_orders
        WHERE tenant_id=${tenant}
          AND status IN ('created','creating','pending','uncertain','needs_review') LIMIT 1`;
      if(opened.length)return {type:"open"};
      const daily=await tx`SELECT count(*)::int AS total
        FROM gaia_licensing.wallet_orders WHERE tenant_id=${tenant}
        AND created_at>now()-interval '24 hours'`;
      if(Number(daily[0]?.total??0)>=5)return {type:"too_many"};
      await tx`INSERT INTO gaia_licensing.wallet_orders
       (reference_id,tenant_id,buyer_id,plan_code,amount_minor,
        billing_period_start,billing_period_end,status,
        terms_version,privacy_version,accepted_policies_at,
        idempotency_key,create_attempted_at)
       VALUES(${referenceId},${tenant},${id},${data.plan},${amount},
        ${now.toISOString()},${end.toISOString()},'creating',
        ${data.termsVersion},${data.privacyVersion},now(),
        ${data.idempotencyKey},now())`;
      return {type:"new"};
    });
  }catch{return {http:503,code:"ORDER_RESERVATION_FAILED"};}
  if(intent.type==="existing"){
    const x=intent.order;
    if(x.status==="pending"&&typeof x.payment_url==="string")
      return {http:200,code:"PAYMENT_ALREADY_CREATED",
        paymentUrl:x.payment_url,referenceId:x.reference_id,licenseActivated:false};
    return {http:409,code:"RECONCILE_BEFORE_RETRY"};
  }
  if(intent.type!=="new")
    return {http:intent.type==="too_many"?429:409,code:"ORDER_IN_PROGRESS"};
  let stage="oauth";
  try{
    const token=await oauth();
    stage="provider_create";
    const res=await fetch(PAYMENTS,{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{"Content-Type":"application/json",Accept:"application/json",
        Authorization:"Bearer "+token},
      body:JSON.stringify({referenceId,callbackUrl:CALLBACK,
        returnUrl:RETURN,expiresAt,value:amount/100,
        buyer:{firstName:buyer.firstName,lastName:buyer.lastName,
          document:buyer.document}})
    });
    if(!res.ok) {
      // Record only the HTTP status, not PicPay's possibly sensitive error body.
      console.warn("GAIA_WALLET_CREATE_PROVIDER_HTTP",res.status);
      throw Error("PROVIDER_RESULT_UNCERTAIN");
    }
    stage="provider_response";
    if(Number(res.headers.get("content-length")??0)>16384)
      throw Error("PROVIDER_RESULT_UNCERTAIN");
    const raw=await res.text();
    if(raw.length>16384)throw Error("PROVIDER_RESULT_UNCERTAIN");
    const result=JSON.parse(raw);
    if(result.referenceId!==referenceId||typeof result.paymentUrl!=="string")
      throw Error("PROVIDER_RESULT_UNCERTAIN");
    const paymentURL=new URL(result.paymentUrl);
    if(paymentURL.protocol!=="https:"||paymentURL.hostname!=="app.picpay.com"||
       !paymentURL.pathname.startsWith("/checkout/")||
       paymentURL.username||paymentURL.password||paymentURL.port)
      throw Error("PROVIDER_RESULT_UNCERTAIN");
    stage="db_record";
    const recorded=await db()`UPDATE gaia_licensing.wallet_orders
       SET status='pending',payment_url=${paymentURL.toString()},
         provider_intent_created_at=now(),updated_at=now()
       WHERE reference_id=${referenceId} AND status='creating'
       RETURNING reference_id`;
    if(recorded.length!==1)throw Error("DB_RECORD_UNCERTAIN");
    return {http:201,code:"PAYMENT_PENDING",referenceId,
      paymentUrl:paymentURL.toString(),amountMinor:amount,
      paymentVerified:false,licenseActivated:false};
  }catch{
    // No second POST is allowed. Stage is a fixed internal label.
    console.warn("GAIA_WALLET_CREATE_UNCERTAIN_STAGE",stage);
    try{await db()`UPDATE gaia_licensing.wallet_orders SET status='uncertain',
      updated_at=now() WHERE reference_id=${referenceId}
      AND status='creating'`;}catch{console.warn("GAIA_WALLET_UNCERTAIN_STATE_NOT_RECORDED");}
    return {http:503,code:"PAYMENT_CREATION_UNCERTAIN_DO_NOT_REPEAT"};
  }
}
async function reconcile(referenceId:string,id:string|null){
  if(!UUID.test(referenceId))
    return {http:400,code:"REFERENCE_INVALID"};
  const m=id?await membership(id):null;
  if(id&&!m)return {http:403,code:"MEMBERSHIP_INVALID"};
  const orders=await db()`SELECT reference_id,tenant_id,buyer_id,
     plan_code,amount_minor,status
     FROM gaia_licensing.wallet_orders
     WHERE reference_id=${referenceId}`;
  if(orders.length!==1)return {http:404,code:"ORDER_NOT_FOUND"};
  const order=orders[0];
  if(PRICES[order.plan_code]!==order.amount_minor)
    return {http:409,code:"PLAN_PRICE_MISMATCH"};
  if(id&&(order.buyer_id!==id||order.tenant_id!==m!.tenant_id))
    return {http:403,code:"NOT_YOUR_ORDER"};
  let receipt;
  try{receipt=await providerPaymentState(referenceId,Number(order.amount_minor));}
  catch(error) {
    // Merchant API 403 and a missing PicPay reference are different failures.
    // Neither is proof of nonpayment; keep the durable intent locked until
    // an operator verifies it. No automatic retry and no paid entitlement.
    const failure=error instanceof Error?error.message:"";
    if(failure==="PIC_PAY_REFERENCE_NOT_FOUND")
      return {http:409,code:"PROVIDER_REFERENCE_NOT_FOUND_REVIEW_REQUIRED"};
    return {http:503,code:failure==="PIC_PAY_PROVIDER_AUTHORIZATION_DENIED"
        ?"PROVIDER_AUTHORIZATION_DENIED":"PROVIDER_STATUS_UNAVAILABLE"};
  }
  try{
    const updated=await db().begin(async tx=>{
      const current=await tx`SELECT reference_id,tenant_id,buyer_id,
        plan_code,amount_minor,status FROM gaia_licensing.wallet_orders
        WHERE reference_id=${referenceId} FOR UPDATE`;
      if(current.length!==1||current[0].tenant_id!==order.tenant_id||
         current[0].amount_minor!==order.amount_minor ||
         current[0].buyer_id!==order.buyer_id)
        throw Error("ORDER_BINDING_CHANGED");
      await tx`INSERT INTO gaia_licensing.wallet_provider_status_observations
        (reference_id,provider_status,paid_minor,refunded_minor)
        VALUES(${referenceId},${receipt.status},${receipt.paidMinor},
          ${receipt.refundedMinor}) ON CONFLICT DO NOTHING`;
      if(receipt.paid && ["refunded","chargeback"].includes(current[0].status)) {
        return {code:"WALLET_REVERSAL_REVIEW_REQUIRED",status:"suspended"};
      }
      if(receipt.paid){
        await tx`UPDATE gaia_licensing.wallet_orders
          SET status='paid',paid_at=COALESCE(paid_at,now()),
              reconciled_at=now(),updated_at=now()
          WHERE reference_id=${referenceId}
            AND status NOT IN ('refunded','chargeback')`;
        // Idempotency: the SAME provider reference never extends time twice.
        // Existing active plan renewals add 30 days; inactive plans start today.
        await tx`INSERT INTO gaia_licensing.wallet_entitlements
          (tenant_id,buyer_id,plan_code,source_reference_id,
           active_from,active_until,state,last_provider_checked_at)
          VALUES(${order.tenant_id},${order.buyer_id},${order.plan_code},
                 ${referenceId},now(),now()+interval '30 days','active',now())
          ON CONFLICT(tenant_id) DO UPDATE SET
            buyer_id=EXCLUDED.buyer_id,
            plan_code=EXCLUDED.plan_code,
            source_reference_id=EXCLUDED.source_reference_id,
            active_until=CASE WHEN
              gaia_licensing.wallet_entitlements.source_reference_id=
              EXCLUDED.source_reference_id
              THEN gaia_licensing.wallet_entitlements.active_until
              ELSE GREATEST(now(),gaia_licensing.wallet_entitlements.active_until)
                + interval '30 days' END,
            state='active',last_provider_checked_at=now(),updated_at=now()`;
        // Compatibility with the existing license issuer: only an audited
        // receipt can populate the paid order's binding_verified_at.
        const bound=await tx`UPDATE gaia_licensing.wallet_orders
           SET binding_verified_at=COALESCE(binding_verified_at,now()),
               billing_period_end=(SELECT e.active_until FROM
                 gaia_licensing.wallet_entitlements e
                 WHERE e.tenant_id=${order.tenant_id}),
               updated_at=now()
           WHERE reference_id=${referenceId} AND status='paid'
           RETURNING reference_id`;
        if(bound.length!==1)throw Error("BINDING_NOT_PERSISTED");
        return {code:"WALLET_PAID_ENTITLEMENT_ACTIVE",status:"active"};
      }
      if(["refunded","chargeback"].includes(receipt.status)||
         receipt.refundedMinor>0){
        await tx`UPDATE gaia_licensing.wallet_orders
           SET status=${receipt.status==="chargeback"?"chargeback":"refunded"},
             reconciled_at=now(),updated_at=now()
           WHERE reference_id=${referenceId}`;
        await tx`UPDATE gaia_licensing.wallet_entitlements SET
            state='suspended',last_provider_checked_at=now(),updated_at=now()
          WHERE tenant_id=${order.tenant_id}
          AND source_reference_id=${referenceId}`;
        return {code:"WALLET_PAYMENT_REVERSED",status:"suspended"};
      }
      const next=receipt.status==="expired"?"expired":
        receipt.status==="authorized"?"pending":"pending";
      await tx`UPDATE gaia_licensing.wallet_orders
        SET status=CASE WHEN status IN ('paid','refunded','chargeback')
          THEN status ELSE ${next} END,
          reconciled_at=now(),updated_at=now()
        WHERE reference_id=${referenceId}`;
      return {code:"WALLET_PAYMENT_NOT_PAID",status:"pending"};
    });
    return {http:200,...updated,referenceId,paidEntitlementActive:updated.status==="active",deviceLicenseIssued:false};
  }catch{
    return {http:503,code:"WALLET_RECONCILIATION_FAILED"};
  }
}
async function walletConnectionTest(id:string){
  const m=await membership(id);
  if(!m)return {http:403,code:"BILLING_MEMBERSHIP_REQUIRED"};
  const tenant=m.tenant_id as string;
  const now=Date.now();
  if(now-(diagnosticAttemptAt.get(tenant)??0)<60000)
    return {http:429,code:"DIAGNOSTIC_RATE_LIMIT"};
  if(diagnosticAttemptAt.size>128)diagnosticAttemptAt.clear();
  diagnosticAttemptAt.set(tenant,now);

  // Fresh OAuth exchange after merchant key rotation. Do not use the
  // previously cached token to claim newly saved credentials are valid.
  cached=undefined;
  let token:string;
  try{token=await oauth();}
  catch{return {http:503,code:"WALLET_OAUTH_NOT_CONFIRMED"};}

  // Scope the read to an order that belongs to this authenticated buyer.
  // A successful OAuth exchange alone is NOT proof of Wallet API permission.
  let refs;
  try{
    refs=await db()`SELECT reference_id FROM gaia_licensing.wallet_orders
      WHERE tenant_id=${tenant} AND buyer_id=${id}
      ORDER BY created_at DESC LIMIT 1`;
  }catch{return {http:503,code:"WALLET_DIAGNOSTIC_DB_UNAVAILABLE"};}
  if(!refs.length)return {http:200,code:"WALLET_OAUTH_CONFIRMED_NO_ORDER"};
  const referenceId=refs[0].reference_id as string;
  if(!UUID.test(referenceId))
    return {http:503,code:"WALLET_REFERENCE_UNSUPPORTED"};
  const uri=PAYMENTS+"/"+encodeURIComponent(referenceId);
  try{
    const status=await Promise.all([uri+"/status",uri].map(url=>fetch(url,{
      method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{Authorization:"Bearer "+token,Accept:"application/json"}
    }).then(r=>r.status)));
    // No bodies, references, credentials or buyer details are returned.
    if(status.every(code=>code===200))
      return {http:200,code:"WALLET_API_READ_CONFIRMED"};
    if(status.some(code=>code===401||code===403))
      return {http:503,code:"WALLET_API_ACCESS_DENIED"};
    if(status.some(code=>code===404))
      return {http:200,code:"WALLET_OLD_REFERENCE_NOT_VISIBLE"};
    return {http:503,code:"WALLET_API_READ_UNAVAILABLE"};
  }catch{return {http:503,code:"WALLET_API_READ_UNAVAILABLE"};}
}

// Return ONLY an already created PicPay checkout owned by this authenticated
// purchaser. Never POST again, expose a link for a different tenant or copy it
// into logs. Query strings are allowed: PicPay uses them on real checkout URLs.
async function pendingCheckout(id:string) {
  const member=await membership(id);
  if(!member)return {http:403,code:"BILLING_MEMBERSHIP_REQUIRED"};
  const orders=await db()`SELECT payment_url
    FROM gaia_licensing.wallet_orders
    WHERE tenant_id=${member.tenant_id} AND buyer_id=${id}
      AND status='pending' AND payment_url IS NOT NULL
    ORDER BY created_at DESC LIMIT 1`;
  if(orders.length===0)return {http:404,code:"NO_PENDING_WALLET_CHECKOUT"};
  let url:URL;
  try{url=new URL(orders[0].payment_url);}
  catch{return {http:503,code:"PENDING_WALLET_URL_INVALID"};}
  if(url.protocol!=="https:"||url.hostname!=="app.picpay.com"||
     url.port||url.username||url.password||url.hash||
     !url.pathname.startsWith("/checkout/"))
    return {http:503,code:"PENDING_WALLET_URL_INVALID"};
  return {http:200,code:"EXISTING_PAYMENT_URL",paymentUrl:url.toString()};
}

async function subscription(id:string){
  const m=await membership(id);
  if(!m)return {http:409,code:"ACCOUNT_ENROLLMENT_REQUIRED"};
  const list=await db()`SELECT reference_id,plan_code,status,
    billing_period_end FROM gaia_licensing.wallet_orders
    WHERE tenant_id=${m.tenant_id} AND buyer_id=${id}
    ORDER BY created_at DESC LIMIT 20`;
  const entitlement=await db()`SELECT plan_code,state,active_until,
    source_reference_id FROM gaia_licensing.wallet_entitlements
    WHERE tenant_id=${m.tenant_id} LIMIT 1`;
  const rights=entitlement[0];
  const active=rights?.state==="active"&&new Date(rights.active_until).getTime()>Date.now();
  const config=await policy();
  return {http:200,plan:active?rights.plan_code:"free",
    status:active?"active":"none",
    expiresAt:active?rights.active_until:null,
    deviceLinked:false,deviceLimit:1,
    paymentsEnabled:config.enabled,
    oneTimePayments:false,automaticRecurrence:false,
    transactions:list.map(x=>({referenceId:x.reference_id,
      plan:x.plan_code,status:x.status,expiresAt:x.billing_period_end}))
  };
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin");
  if(!originAllowed(origin))return response(403,{code:"ORIGIN_FORBIDDEN"});
  if(req.method==="OPTIONS")
    return new Response(null,{status:204,headers:{
      "Access-Control-Allow-Origin":origin??"",
      "Access-Control-Allow-Methods":"POST,GET,OPTIONS",
      "Access-Control-Allow-Headers":"authorization,apikey,content-type",
      "Vary":"Origin"
    }});
  const path=new URL(req.url).pathname;
  if(req.method==="GET"&&path.endsWith("/health")){
    let enabled:boolean;
    try{enabled=(await policy()).enabled;}catch{enabled=false;}
    return response(200,{service:"gaia-wallet-live-gateway",
      chargesEnabled:enabled,paymentMode:"production_wallet_prepaid",
      guestCheckoutEnabled:Deno.env.get("GAIA_WALLET_GUEST_CHECKOUT_ENABLED")==="true",
      automaticRecurrence:false,paidEntitlementOnConfirmedPayment:true,deviceLicenseIssued:false},origin);
  }
  // Trusted callback worker: NO user privileges, only exact project service key.
  if(path.endsWith("/internal/reconcile")&&req.method==="POST"){
    const operator="Bearer "+(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"");
    if(!secureEqual(req.headers.get("authorization")??"",operator))
      return response(403,{code:"OPERATOR_REQUIRED"},origin);
    let body;
    try{body=await req.json();}catch{return response(400,{code:"INVALID_INPUT"},origin);}
    const result=await reconcile(String(body?.referenceId??""),null);
    const {http,...out}=result;return response(http,out,origin);
  }
  // Password-free checkout keeps the same authenticated tenant/order locks.
  // Requires explicitly enabled server feature and Supabase anonymous sign-ins.
  // Never bypass order reconciliation or grant a license from browser state.
  if(path.includes("/v1/wallet/guest-")){
    // Disabling NEW guest purchases must not revoke previously paid access.
    // Existing identities may still read receipts, resume a pending link,
    // and safely reconcile their own order. New checkout/enrollment remains off.
    const recoveryOnly=
      (req.method==="GET"&&(
        path.endsWith("/v1/wallet/guest-subscription")||
        path.endsWith("/v1/wallet/guest-pending-checkout")))||
      (req.method==="POST"&&path.endsWith("/v1/wallet/guest-reconcile"));
    if(!recoveryOnly &&
       Deno.env.get("GAIA_WALLET_GUEST_CHECKOUT_ENABLED")!=="true")
      return response(503,{code:"GUEST_CHECKOUT_NOT_ENABLED"},origin);
    const id=await userId(req,true);
    if(!id)return response(401,{code:"GUEST_SESSION_REQUIRED"},origin);
    try{
      if(req.method==="POST"&&path.endsWith("/v1/wallet/guest-enroll")){
        const result=await enroll(id);
        return response(result.created?201:200,{created:result.created},origin);
      }
      if(req.method==="GET"&&path.endsWith("/v1/wallet/guest-subscription")){
        const result=await subscription(id);
        const {http,...out}=result;return response(http,out,origin);
      }
      if(req.method==="GET"&&path.endsWith("/v1/wallet/guest-pending-checkout")){
        const result=await pendingCheckout(id);
        const {http,...out}=result;return response(http,out,origin);
      }
      if(req.method==="POST"&&path.endsWith("/v1/wallet/guest-reconcile")){
        const raw=await req.text();
        if(raw.length>256)return response(413,{code:"INVALID_INPUT"},origin);
        let data;
        try{data=JSON.parse(raw);}catch{return response(400,{code:"INVALID_INPUT"},origin);}
        const result=await reconcile(String(data?.referenceId??""),id);
        const {http,...out}=result;return response(http,out,origin);
      }
      if(req.method==="POST"&&path.endsWith("/v1/wallet/guest-checkout")){
        const raw=await req.text();
        if(raw.length>4096)return response(413,{code:"INPUT_TOO_LARGE"},origin);
        let data;
        try{data=JSON.parse(raw);}catch{return response(400,{code:"INVALID_INPUT"},origin);}
        const result=await checkout(id,data);
        const {http,...out}=result;return response(http,out,origin);
      }
      return response(404,{code:"NOT_FOUND"},origin);
    }catch{return response(503,{code:"SERVICE_UNAVAILABLE"},origin);}
  }
  const id=await userId(req);
  if(!id)return response(401,{code:"CONFIRMED_USER_REQUIRED"},origin);
  try{
    if(req.method==="POST"&&path.endsWith("/v1/account/enroll")){
      const result=await enroll(id);
      return response(result.created?201:200,result,origin);
    }
    if(req.method==="GET"&&path.endsWith("/v1/wallet/connection-test")){
      const result=await walletConnectionTest(id);
      const {http,...out}=result;return response(http,out,origin);
    }
    if(req.method==="GET"&&path.endsWith("/v1/wallet/pending-checkout")){
      const result=await pendingCheckout(id);
      const {http,...out}=result;return response(http,out,origin);
    }
    if(req.method==="GET"&&path.endsWith("/v1/wallet/my-subscription")){
      const result=await subscription(id);
      const {http,...out}=result;return response(http,out,origin);
    }
    if(req.method==="POST"&&path.endsWith("/v1/wallet/checkout")){
      const raw=await req.text();if(raw.length>4096)return response(413,{code:"INPUT_TOO_LARGE"},origin);
      let data:unknown;
      try{data=JSON.parse(raw);}catch{return response(400,{code:"INVALID_INPUT"},origin);}
      const result=await checkout(id,data);
      const {http,...out}=result;return response(http,out,origin);
    }
    if(req.method==="POST"&&path.endsWith("/v1/wallet/reconcile")){
      const raw=await req.text();if(raw.length>256)return response(413,{code:"INVALID_INPUT"},origin);
      let data;
      try{data=JSON.parse(raw);}catch{return response(400,{code:"INVALID_INPUT"},origin);}
      const result=await reconcile(String(data?.referenceId??""),id);
      const {http,...out}=result;return response(http,out,origin);
    }
    return response(404,{code:"NOT_FOUND"},origin);
  }catch{
    return response(503,{code:"SERVICE_UNAVAILABLE"},origin);
  }
});
