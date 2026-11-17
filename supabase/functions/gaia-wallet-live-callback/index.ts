// PicPay Wallet V2 production callback. The PicPay x-seller-token is
// required and checked before parsing. No charge or license is issued here.
import postgres from "npm:postgres@3.4.3";
const enc=new TextEncoder();
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let dbClient:ReturnType<typeof postgres>|undefined;
function reply(status:number,code:string){
  return new Response(JSON.stringify({code,licenseActivated:false,
    paymentVerified:false,chargesCreated:false}),{status,
    headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
}
async function secretEqual(a:string,b:string){
  if(a.length!==b.length||b.length<16||b.length>256)return false;
  const hashes=await Promise.all([a,b].map(x=>crypto.subtle.digest("SHA-256",enc.encode(x))));
  const aa=new Uint8Array(hashes[0]),bb=new Uint8Array(hashes[1]);let diff=0;
  for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];return diff===0;
}
Deno.serve(async req=>{
  if(req.method!=="POST")return reply(405,"METHOD_NOT_ALLOWED");
  const expected=Deno.env.get("GAIA_PICPAY_WALLET_SELLER_TOKEN")??"";
  if(!await secretEqual(req.headers.get("x-seller-token")??"",expected))
    return reply(403,"SELLER_TOKEN_INVALID");
  if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return reply(415,"JSON_REQUIRED");
  if(Number(req.headers.get("content-length")??"0")>4096)
    return reply(413,"BODY_TOO_LARGE");
  const raw=await req.text().catch(()=>null);
  if(raw===null||enc.encode(raw).byteLength>4096)
    return reply(413,"BODY_TOO_LARGE");
  let parsed:unknown;
  try{parsed=JSON.parse(raw);}catch{return reply(400,"PAYLOAD_INVALID");}
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))
    return reply(422,"PAYLOAD_INVALID");
  const body=parsed as Record<string,unknown>;
  const ref=body.referenceId;
  // PicPay may omit authorizationId on expired or unapproved orders.
  // It is never used as proof that an order was paid.
  const authorizationId=body.authorizationId??"no-authorization";
  if(typeof ref!=="string"||!UUID.test(ref)||
     typeof authorizationId!=="string"||
     !/^[A-Za-z0-9_-]{1,128}$/.test(authorizationId))
    return reply(422,"PAYLOAD_INVALID");
  const databaseUrl=Deno.env.get("SUPABASE_DB_URL");
  if(!databaseUrl)return reply(503,"DATABASE_UNAVAILABLE");
  try{
    dbClient??=postgres(databaseUrl,{max:1,prepare:false,ssl:"require",
      idle_timeout:10,connect_timeout:5});
    const rows=await dbClient`
      INSERT INTO gaia_licensing.wallet_callback_inbox(reference_id,authorization_id)
      SELECT o.reference_id,${authorizationId}
      FROM gaia_licensing.wallet_orders o
      WHERE o.reference_id=${ref}
        AND o.status IN ('pending','uncertain','paid','needs_review')
      ON CONFLICT(reference_id,authorization_id) DO UPDATE
        SET status=CASE WHEN gaia_licensing.wallet_callback_inbox.status='processing'
          THEN 'processing' ELSE 'queued' END,
          next_attempt_at=now()
      RETURNING reference_id`;
    if(rows.length!==1)return reply(503,"ORDER_NOT_FOUND");
    // Process a provider-verified status immediately when the PicPay callback
    // arrives. Do NOT authorize licenses from the callback payload itself.
    // The protected worker re-reads PicPay's status AND payment details.
    const operator=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
    const url=Deno.env.get("SUPABASE_URL")??"";
    if(operator.length>40 && url.startsWith("https://")) {
      try {
        const response=await fetch(url+
          "/functions/v1/gaia-wallet-live-gateway/internal/reconcile",{
          method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
          headers:{"Content-Type":"application/json",
            "Authorization":"Bearer "+operator},
          body:JSON.stringify({referenceId:ref})
        });
        if(response.ok)return reply(200,"PROVIDER_STATUS_RECONCILED");
      }catch{ /* queued event is durable; payment MUST NOT be marked paid */ }
    }
    return reply(200,"QUEUED_FOR_AUTHENTICATED_PROVIDER_STATUS_CHECK");
  }catch{return reply(503,"CALLBACK_STORAGE_UNAVAILABLE");}
});