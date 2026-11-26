// GAIA 1.6 Stripe TEST webhook (staging). Strictly no live charges or
// entitlement grants. Persists signed event IDs; reconciliation is separate.
// To activate receipt ingestion, set BOTH server-side secrets:
// GAIA_STRIPE_TEST_WEBHOOK_SECRET and GAIA_STRIPE_160_TEST_WEBHOOK_ENABLED=true
// and register this URL in Stripe TEST webhook destinations.
import postgres from "npm:postgres@3.4.5";

const name = "gaia-stripe-160-test-webhook";
const encoder = new TextEncoder();
const idPattern = /^evt_[A-Za-z0-9_]{5,}$/;
const signingSecret = () => Deno.env.get("GAIA_STRIPE_TEST_WEBHOOK_SECRET") ?? "";
const enabled = () => Deno.env.get("GAIA_STRIPE_160_TEST_WEBHOOK_ENABLED") === "true";
const types = new Set([
  "checkout.session.completed",
  "invoice.paid", "invoice.payment_failed",
  "customer.subscription.updated", "customer.subscription.deleted",
  "charge.refunded", "charge.dispute.created"
]);
function json(status: number, data: Record<string, unknown>, headers: Record<string,string> = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: {"content-type":"application/json; charset=utf-8",
      "cache-control":"no-store", ...headers}
  });
}
function bytesFromHex(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const result = new Uint8Array(32);
  for (let i=0;i<32;i++)result[i]=parseInt(hex.slice(i*2,i*2+2),16);
  return result;
}
function parseSignature(header: string): {stamp:string, signatures:Uint8Array[]} | null {
  if(header.length<20||header.length>1024)return null;
  const fields=header.split(",");
  const stamps=fields.filter(f=>f.startsWith("t=")).map(f=>f.slice(2));
  const signatures=fields.filter(f=>f.startsWith("v1="))
    .map(f=>bytesFromHex(f.slice(3))).filter((x):x is Uint8Array=>!!x);
  if(stamps.length!==1 || !/^\d{10,11}$/.test(stamps[0]) ||
     signatures.length<1 || signatures.length>4)return null;
  return {stamp:stamps[0],signatures};
}
async function signedPayload(bytes:Uint8Array, signatureHeader:string, secret:string){
  const parsed=parseSignature(signatureHeader);
  if(!parsed||!/^whsec_[A-Za-z0-9_=-]{8,}$/.test(secret))return false;
  const ts=Number(parsed.stamp);
  if(!Number.isSafeInteger(ts) || Math.abs(Math.floor(Date.now()/1000)-ts)>300)
    return false;
  const prefix=encoder.encode(parsed.stamp+".");
  const message=new Uint8Array(prefix.length+bytes.length);
  message.set(prefix);message.set(bytes,prefix.length);
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),
    {name:"HMAC",hash:"SHA-256"},false,["verify"]);
  for(const sig of parsed.signatures){
    if(await crypto.subtle.verify("HMAC",key,sig,message))return true;
  }
  return false;
}
async function sha256hex(data:Uint8Array){
  const result=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
  return [...result].map(b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async (req: Request)=>{
  const url=new URL(req.url);
  if(req.method==="GET"&&url.pathname.endsWith("/health")){
    return json(200,{service:name,environment:"test",version:"1.6.0",
      billingEnabled:false,licenseIssuanceEnabled:false});
  }
  if(req.method!=="POST"||!url.pathname.endsWith("/"+name)){
    return json(405,{error:"METHOD_NOT_ALLOWED"},{allow:"POST"});
  }
  const secret=signingSecret();
  const dbUrl=Deno.env.get("SUPABASE_DB_URL") ?? "";
  if(!enabled()||!secret||!dbUrl){
    return json(503,{error:"STRIPE_TEST_WEBHOOK_NOT_CONFIGURED"},
      {"retry-after":"120"});
  }
  const length=Number(req.headers.get("content-length")??"0");
  if(!Number.isFinite(length)||length>262144||length<0)
    return json(413,{error:"PAYLOAD_TOO_LARGE"});
  let bytes:Uint8Array;
  try{bytes=new Uint8Array(await req.arrayBuffer());}
  catch{return json(400,{error:"INVALID_BODY"});}
  if(bytes.length<2 || bytes.length>262144)
    return json(413,{error:"INVALID_BODY_SIZE"});
  let verified:boolean;
  try{verified=await signedPayload(bytes,req.headers.get("stripe-signature")??"",secret);}
  catch{return json(400,{error:"WEBHOOK_SIGNATURE_INVALID"});}
  if(!verified)return json(400,{error:"WEBHOOK_SIGNATURE_INVALID"});
  let event:{id?:unknown;livemode?:unknown;account?:unknown;type?:unknown;data?:{object?:{id?:unknown}}};
  try{event=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}
  catch{return json(400,{error:"WEBHOOK_JSON_INVALID"});}
  if(typeof event?.id!=="string"||!idPattern.test(event.id)||event.livemode!==false||
      event.account ||typeof event.type!=="string"||
      typeof event.data?.object?.id!=="string"||
      event.data.object.id.length>255)
    return json(400,{error:"WEBHOOK_TEST_EVENT_UNTRUSTED"});
  const kind=types.has(event.type)?event.type:"ignored";
  const hash=await sha256hex(bytes);
  // No acknowledgement before the event is committed to durable storage.
  // No payment or license is activated by this endpoint.
  const sql=postgres(dbUrl,{max:1,prepare:false,connect_timeout:5,idle_timeout:1});
  try{
    const inserted=await sql`
      INSERT INTO gaia_licensing.windows_stripe_webhook_inbox
        (event_id,event_kind,object_id,event_sha256,environment,state)
      VALUES (${event.id},${kind},${event.data.object.id},${hash},
              'test',${kind==="ignored"?"ignored":"queued"})
      ON CONFLICT (event_id) DO NOTHING RETURNING event_id
    `;
    if(!inserted.length){
      const previous=await sql`
        SELECT event_sha256 FROM gaia_licensing.windows_stripe_webhook_inbox
        WHERE event_id=${event.id}
      `;
      if(previous.length!==1 ||
         String(previous[0].event_sha256).trim()!==hash)
        return json(409,{error:"WEBHOOK_EVENT_ID_COLLISION"});
    }
    return json(202,{accepted:true,duplicate:inserted.length===0,
      environment:"test",licenseIssued:false});
  }catch{
    // Never acknowledge an event that was not persisted.
    return json(503,{error:"WEBHOOK_INBOX_UNAVAILABLE"},
      {"retry-after":"120"});
  }finally{
    try{await sql.end({timeout:5});}catch{console.error("STRIPE_TEST_WEBHOOK_DB_CLOSE_FAILED");}
  }
});
