// PicPay Checkout webhook ingress. Backend only, no payment entitlement.
// PicPay Checkout sends a fixed webhook token in Authorization header and
// an event-type: TransactionUpdateMessage header.
// Treat all payload fields only as UNTRUSTED hints for provider-side polling.
import {createHash,timingSafeEqual} from "node:crypto";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUS=/^[A-Z_]{2,35}$/;
const PAYMENT_TYPE=new Set(["CREDIT","WALLET","PIX"]);
const MAX_BYTES=16384;

function allowedId(x) {return typeof x==="string"&&UUID.test(x);}
function constantEqual(a,b){
  if(typeof a!=="string"||typeof b!=="string"||b.length<24||b.length>256)return false;
  const x=createHash("sha256").update(a).digest(),y=createHash("sha256").update(b).digest();
  return timingSafeEqual(x,y)&&a.length===b.length;
}

export function parsePicPayCheckoutWebhook({authorization,eventType,rawBody,webhookToken}){
  // Check authentication before parsing attacker-controlled content.
  if(!constantEqual(authorization,webhookToken))
    throw new Error("CHECKOUT_WEBHOOK_UNAUTHORIZED");
  if(eventType!=="TransactionUpdateMessage")
    throw new Error("CHECKOUT_WEBHOOK_EVENT_UNSUPPORTED");
  if(typeof rawBody!=="string"||Buffer.byteLength(rawBody,"utf8")>MAX_BYTES||
     !rawBody.length)throw new Error("CHECKOUT_WEBHOOK_BODY_INVALID");
  let payload;
  try{payload=JSON.parse(rawBody);}catch{throw new Error("CHECKOUT_WEBHOOK_BODY_INVALID");}
  if(!payload||typeof payload!=="object"||Array.isArray(payload)||
     payload.type!=="PAYMENT"||!allowedId(payload.id)||
     !payload.data||typeof payload.data!=="object"||
     !allowedId(payload.data.merchantChargeId)||
     !STATUS.test(payload.data.status??"")||
     !Number.isSafeInteger(payload.data.amount)||payload.data.amount<0||
     !Array.isArray(payload.data.transactions)||payload.data.transactions.length>30)
    throw new Error("CHECKOUT_WEBHOOK_PAYLOAD_INVALID");
  const charges=payload.data.transactions.map(t=>{
    if(!t||typeof t!=="object"||!allowedId(t.transactionId)||
       !PAYMENT_TYPE.has(t.paymentType)||!STATUS.test(t.status??"")||
       !Number.isSafeInteger(t.amount)||t.amount<0||
       !Number.isSafeInteger(t.refundedAmount??0)||t.refundedAmount<0)
      throw new Error("CHECKOUT_WEBHOOK_TRANSACTION_INVALID");
    return Object.freeze({providerTransactionId:t.transactionId,
      statusHint:t.status,amountHint:t.amount,refundedAmountHint:t.refundedAmount??0});
  });
  if(charges.length===0)throw new Error("CHECKOUT_WEBHOOK_TRANSACTION_INVALID");
  // No name, email, card details, CPF, phone or raw webhook body persisted.
  return Object.freeze({
    eventFingerprint:createHash("sha256").update(rawBody).digest("hex"),
    providerChargeId:payload.id,
    merchantChargeId:payload.data.merchantChargeId,
    chargeStatusHint:payload.data.status,
    amountHint:payload.data.amount,
    transactions:Object.freeze(charges),
    entitlementVerified:false,
    licenseActivated:false
  });
}

export function checkoutWebhookInbox({store,webhookToken,enabled=false}){
  if(typeof store?.enqueueWebhookHint!=="function")
    throw new Error("CHECKOUT_WEBHOOK_STORE_REQUIRED");
  return Object.freeze({
    async receive({authorization,eventType,rawBody}){
      if(enabled!==true)throw new Error("CHECKOUT_WEBHOOK_DISABLED");
      const event=parsePicPayCheckoutWebhook({authorization,eventType,rawBody,webhookToken});
      const result=await store.enqueueWebhookHint(event);
      return Object.freeze({accepted:result===true,
        status:result===true?"queued_for_reconciliation":"duplicate",
        licenseActivated:false,
        paymentVerified:false
      });
    }
  });
}
