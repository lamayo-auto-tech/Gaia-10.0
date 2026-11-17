// GAIA Checkout sandbox webhook. Authenticates PicPay's fixed webhook
// Authorization token before parsing. No financial entitlement/charge action.
// Disabled by default even though a public HTTPS endpoint must accept PicPay.
import postgres from "npm:postgres@3.4.3";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statusCode = /^[A-Z_]{2,35}$/;
const allowedPaymentTypes = new Set(["CREDIT","WALLET","PIX"]);
const encode = new TextEncoder();
let pool: ReturnType<typeof postgres> | undefined;

function reply(status:number,result:string) {
  return new Response(JSON.stringify({result,
    paymentVerified:false,licenseActivated:false,chargesCreated:false
  }),{status,headers:{"Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
async function equalsSecret(value:string,secret:string) {
  if(!value||!secret||secret.length<32||secret.length>256||value.length!==secret.length)
    return false;
  const hashes=await Promise.all([value,secret].map(x=>crypto.subtle.digest("SHA-256",encode.encode(x))));
  const a=new Uint8Array(hashes[0]),b=new Uint8Array(hashes[1]);
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  return diff===0;
}
function validWebhook(value:unknown): value is {
  type:"PAYMENT"; id:string;
  data:{merchantChargeId:string;status:string;amount:number;transactions:Array<{
    transactionId:string;paymentType:string;status:string;amount:number;refundedAmount?:number;
  }>};
} {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const v=value as Record<string,unknown>;
  if(v.type!=="PAYMENT"||typeof v.id!=="string"||!uuid.test(v.id))return false;
  const x=v.data as Record<string,unknown>|undefined;
  if(!x||typeof x!=="object"||Array.isArray(x)||
    typeof x.merchantChargeId!=="string"||!uuid.test(x.merchantChargeId)||
    typeof x.status!=="string"||!statusCode.test(x.status)||
    !Number.isSafeInteger(x.amount)||Number(x.amount)<0||
    !Array.isArray(x.transactions)||x.transactions.length<1||x.transactions.length>30)return false;
  return x.transactions.every((item:unknown)=>{
    if(!item||typeof item!=="object")return false;
    const t=item as Record<string,unknown>;
    return typeof t.transactionId==="string"&&uuid.test(t.transactionId) &&
      typeof t.paymentType==="string"&&allowedPaymentTypes.has(t.paymentType) &&
      typeof t.status==="string"&&statusCode.test(t.status) &&
      Number.isSafeInteger(t.amount)&&Number(t.amount)>=0&&
      (t.refundedAmount===undefined||(Number.isSafeInteger(t.refundedAmount)&&Number(t.refundedAmount)>=0));
  });
}

Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return reply(405,"METHOD_NOT_ALLOWED");
  if(Deno.env.get("GAIA_COMMERCE_MODE")!=="sandbox"||
     Deno.env.get("GAIA_CHECKOUT_WEBHOOK_ENABLED")!=="true")
    return reply(503,"WEBHOOK_DISABLED");
  const token=Deno.env.get("GAIA_PICPAY_CHECKOUT_SANDBOX_WEBHOOK_TOKEN")??"";
  if(!(await equalsSecret(req.headers.get("authorization")??"",token)))
    return reply(403,"WEBHOOK_UNAUTHORIZED");
  if(req.headers.get("event-type")!=="TransactionUpdateMessage")
    return reply(422,"EVENT_TYPE_NOT_SUPPORTED");
  if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return reply(415,"JSON_REQUIRED");
  if(Number(req.headers.get("content-length")??"0")>16384)
    return reply(413,"WEBHOOK_TOO_LARGE");
  const raw=await req.text().catch(()=>null);
  if(raw===null||encode.encode(raw).byteLength>16384||raw.length===0)
    return reply(413,"WEBHOOK_TOO_LARGE");
  let payload:unknown;
  try{payload=JSON.parse(raw);}catch{return reply(400,"INVALID_WEBHOOK");}
  if(!validWebhook(payload))return reply(422,"INVALID_WEBHOOK");
  const db=Deno.env.get("SUPABASE_DB_URL");
  if(!db)return reply(503,"WEBHOOK_DATABASE_UNAVAILABLE");
  const checksum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encode.encode(raw))))
    .map(x=>x.toString(16).padStart(2,"0")).join("");
  try{
    pool??=postgres(db,{max:1,prepare:false,ssl:"require",idle_timeout:10,connect_timeout:5});
    // Do NOT persist raw webhook, card number, customer document/name/email,
    // or trusted payment status. Only a hint to later query the PicPay API.
    const rows=await pool`
      INSERT INTO gaia_licensing.checkout_recurrence_webhook_inbox
      (event_fingerprint,provider_charge_id,merchant_charge_id,charge_status_hint,amount_hint)
      VALUES (${checksum},${payload.id},${payload.data.merchantChargeId},
              ${payload.data.status},${payload.data.amount})
      ON CONFLICT (event_fingerprint) DO NOTHING
      RETURNING event_fingerprint
    `;
    return reply(202,rows.length?"WEBHOOK_QUEUED":"WEBHOOK_ALREADY_RECEIVED");
  }catch{
    // Force PicPay to retry rather than lying that a webhook was stored.
    return reply(503,"WEBHOOK_STORAGE_UNAVAILABLE");
  }
});
