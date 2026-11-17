// PicPay Link de Pagamento webhook. NOT Checkout Recurrence.
// Strictly opt-in, provider-token authenticated, does not process charges,
// confirm financial settlement or grant software licenses.
import postgres from "npm:postgres@3.4.3";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LINK_ID=/^[A-Za-z0-9_-]{8,100}$/;
const TYPES=new Set(["PAYED","REFUNDED","PARTREFUNDED"]);
const encoder=new TextEncoder();
let sql:ReturnType<typeof postgres>|undefined;
function reply(status:number,code:string){
  return new Response(JSON.stringify({code,reconciliationPending:true,
    paymentVerified:false,licenseActivated:false,chargesCreated:false}),
    {status,headers:{"Content-Type":"application/json; charset=utf-8",
      "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
async function equal(a:string,b:string){
  if(!a||!b||b.length<24||b.length>256||a.length!==b.length)return false;
  const [ah,bh]=await Promise.all([a,b].map(x=>crypto.subtle.digest("SHA-256",encoder.encode(x))));
  let diff=0;const x=new Uint8Array(ah),y=new Uint8Array(bh);
  for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
  return diff===0;
}
function valid(input:unknown):input is {
  type:string;
  data:{transaction:{id:string,status:string,amount:number};
    charge:{paymentLinkId:string,amount:number}}
}{
  if(!input||typeof input!=="object"||Array.isArray(input))return false;
  const b=input as Record<string,unknown>;
  if(!["PAYMENT","REFUND"].includes(String(b.type)))return false;
  const data=b.data as Record<string,unknown>|undefined;
  const t=data?.transaction as Record<string,unknown>|undefined;
  const charge=data?.charge as Record<string,unknown>|undefined;
  return !!data&&!!t&&!!charge&&
    typeof t.id==="string"&&UUID.test(t.id)&&
    typeof t.status==="string"&&TYPES.has(t.status)&&
    Number.isSafeInteger(t.amount)&&Number(t.amount)>0&&
    typeof charge.paymentLinkId==="string"&&LINK_ID.test(charge.paymentLinkId)&&
    Number.isSafeInteger(charge.amount)&&Number(charge.amount)>0;
}
Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return reply(405,"METHOD_NOT_ALLOWED");
  if(Deno.env.get("GAIA_PICPAY_LINK_PAYMENT_MODE")!=="production" ||
     Deno.env.get("GAIA_PICPAY_LINK_WEBHOOK_ENABLED")!=="true")
    return reply(503,"WEBHOOK_DISABLED");
  const secret=Deno.env.get("GAIA_PICPAY_LINK_WEBHOOK_TOKEN")??"";
  if(!(await equal(req.headers.get("authorization")??"",secret)))
    return reply(403,"WEBHOOK_UNAUTHORIZED");
  if(req.headers.get("event-type")!=="TransactionPaymentMessage")
    return reply(422,"EVENT_TYPE_UNSUPPORTED");
  if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return reply(415,"JSON_REQUIRED");
  if(Number(req.headers.get("content-length")??"0")>16384)
    return reply(413,"TOO_LARGE");
  let raw:string;
  try{raw=await req.text();}catch{return reply(400,"PAYLOAD_INVALID");}
  if(!raw||encoder.encode(raw).byteLength>16384)
    return reply(413,"TOO_LARGE");
  let payload:unknown;
  try{payload=JSON.parse(raw);}catch{return reply(400,"PAYLOAD_INVALID");}
  if(!valid(payload))return reply(422,"PAYLOAD_INVALID");
  const uri=Deno.env.get("SUPABASE_DB_URL");
  if(!uri)return reply(503,"DATABASE_UNAVAILABLE");
  const fingerprint=Array.from(new Uint8Array(
    await crypto.subtle.digest("SHA-256",encoder.encode(raw))))
    .map(x=>x.toString(16).padStart(2,"0")).join("");
  try{
    sql??=postgres(uri,{max:1,prepare:false,ssl:"require",
      idle_timeout:10,connect_timeout:5});
    // An unknown payment link is NOT associated with the GAIA tenant.
    // Never retain the raw webhook, customer PII, PAN, CVV or any bearer key.
    const inserted=await sql`
      INSERT INTO gaia_licensing.picpay_link_webhook_inbox
      (event_fingerprint,order_id,payment_link_id,transaction_id,
       provider_event_type,status_hint,amount_hint)
      SELECT ${fingerprint},o.id,${payload.data.charge.paymentLinkId},
             ${payload.data.transaction.id},'TransactionPaymentMessage',
             ${payload.data.transaction.status},${payload.data.transaction.amount}
      FROM gaia_licensing.picpay_link_orders o
      WHERE o.payment_link_id=${payload.data.charge.paymentLinkId}
        AND o.amount_minor=${payload.data.charge.amount}
        AND o.state IN ('pending','paid_observed','needs_review')
      ON CONFLICT DO NOTHING RETURNING event_fingerprint`;
    if(inserted.length)return reply(202,"QUEUED_FOR_PROVIDER_RECONCILIATION");
    const exists=await sql`
      SELECT 1 FROM gaia_licensing.picpay_link_orders
      WHERE payment_link_id=${payload.data.charge.paymentLinkId}
        AND amount_minor=${payload.data.charge.amount}
      LIMIT 1`;
    if(!exists.length)return reply(503,"ORDER_BINDING_NOT_CONFIRMED");
    return reply(202,"WEBHOOK_ALREADY_QUEUED");
  }catch{return reply(503,"WEBHOOK_STORAGE_UNAVAILABLE");}
});
