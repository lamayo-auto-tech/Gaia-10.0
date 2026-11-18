import { assessProviderSettlement, windowsPrepaidQuote } from "./payment-provider-contract.mjs";

// GAIA Windows only; intentionally not wired to Express, Supabase or desktop.
// All functions below accept server-side persisted orders. The HTTP layer
// must authenticate the owner, atomically reserve an attempt and retain
// uncertain attempts for reconciliation instead of blindly retrying.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const metadataFor=order=>({
  gaia_order:order.orderId,gaia_buyer:order.ownerId,
  gaia_plan:order.planCode,gaia_environment:order.environment,
  gaia_product:"windows_30d"
});
const sameMeta=(actual,expected)=>
  Object.entries(expected).every(([name,value])=>actual?.[name]===value);

export function safeStripeWindowsCheckoutUrl(raw) {
  if(typeof raw!=="string"||raw.length>8192)return null;
  try {
    const u=new URL(raw);
    // Stripe Checkout URLs may legitimately include a URL fragment.
    if(u.protocol!=="https:"||u.hostname!=="checkout.stripe.com"||
       u.username||u.password||u.port||!u.pathname.startsWith("/c/pay/"))
      return null;
    return u.href;
  }catch{return null;}
}
function originUrl(value) {
  if(typeof value!=="string")throw new Error("STRIPE_RETURN_ORIGIN_INVALID");
  const u=new URL(value);
  if(u.protocol!=="https:"||u.hostname==="localhost"||
     u.hostname==="127.0.0.1"||u.hostname===""||
     u.username||u.password||u.port||u.pathname!=="/"||
     u.search||u.hash||u.origin!==value)
    throw new Error("STRIPE_RETURN_ORIGIN_INVALID");
  return u.origin;
}

/** Build one test-mode Stripe request from a previously reserved SERVER order.
 * Does not call Stripe, issue a license, or change the current GAIA checkout. */
export function stripeWindowsCheckoutRequest(order,{returnOrigin,now=Date.now()}={}) {
  if(!order||order.provider!=="stripe"||order.environment!=="test"||
     !uuid.test(order.orderId??"")||!uuid.test(order.ownerId??"")||
     order.checkoutAttemptClaimed!==true)
    throw new Error("STRIPE_CHECKOUT_NOT_AUTHORIZED_OR_RESERVED");
  if(!Number.isSafeInteger(now)||now<=0)
    throw new Error("STRIPE_CHECKOUT_CLOCK_INVALID");
  const quote=windowsPrepaidQuote(order.planCode,"stripe");
  if(order.amountMinor!==quote.amountMinor||order.currency!=="BRL"||
     order.periodDays!==30)
    throw new Error("STRIPE_CHECKOUT_ORDER_MISMATCH");
  const origin=originUrl(returnOrigin);
  const metadata=metadataFor(order);
  return Object.freeze({
    params:{
      mode:"payment",ui_mode:"hosted_page",currency:"brl",
      allowed_payment_method_types:["card"],
      adaptive_pricing:{enabled:false},automatic_tax:{enabled:false},
      allow_promotion_codes:false,client_reference_id:order.orderId,
      line_items:[{
        price_data:{
          currency:"brl",unit_amount:quote.amountMinor,
          product_data:{name:"GAIA "+order.planCode.toUpperCase()+" | 30 dias"}
        },quantity:1
      }],
      payment_intent_data:{metadata},metadata,
      success_url:origin+"/?gaia_checkout=return&session_id={CHECKOUT_SESSION_ID}",
      cancel_url:origin+"/?gaia_checkout=cancel",
      expires_at:Math.floor(now/1000)+3600
    },
    requestOptions:{idempotencyKey:"gaia-windows-30d-"+order.orderId}
  });
}

/** Authenticates a raw Stripe webhook; caller must enqueue durably before ACK.
 * Signed events notify only. They NEVER grant entitlements directly. */
export function verifyStripeWindowsWebhook({stripe,payload,signature,webhookSecret}) {
  if(!stripe?.webhooks?.constructEvent||!Buffer.isBuffer(payload)||
     payload.length===0||payload.length>262144||
     typeof signature!=="string"||signature.length<10||signature.length>4096||
     typeof webhookSecret!=="string"||!/^whsec_[A-Za-z0-9_=-]{8,}$/.test(webhookSecret))
    throw new Error("STRIPE_WINDOWS_WEBHOOK_INVALID");
  let event;
  try{event=stripe.webhooks.constructEvent(payload,signature,webhookSecret,300);}
  catch{throw new Error("STRIPE_WINDOWS_WEBHOOK_INVALID");}
  if(!event||event.livemode!==false||event.account||
     typeof event.id!=="string"||!/^evt_[A-Za-z0-9_]{5,}$/.test(event.id)||
     typeof event.type!=="string"||
     typeof event.data?.object?.id!=="string")
    throw new Error("STRIPE_WINDOWS_WEBHOOK_UNTRUSTED");
  return Object.freeze({
    eventId:event.id,eventType:event.type,objectId:event.data.object.id,
    environment:"test",grantsLicense:false
  });
}
const stripeId=value=>typeof value==="string"?value:value?.id;

/** Compare fresh, authenticated Stripe SDK GETs: Checkout Session,
 * PaymentIntent, Charge and line items. Never use a webhook payload here.
 * A match requires separate durable ledger uniqueness and license issuance. */
export function assessStripeWindowsReceipt({order,session,paymentIntent,charge,lineItems}) {
  const fail=reason=>Object.freeze({consistent:false,reason});
  if(!order||order.provider!=="stripe"||order.environment!=="test"||
     typeof order.providerReference!=="string"||
     !order.providerReference.startsWith("cs_test_"))
    return fail("STRIPE_ORDER_INVALID");
  const expected=metadataFor(order);
  const quote=(()=>{try{return windowsPrepaidQuote(order.planCode,"stripe");}
                   catch{return null;}})();
  if(!quote||order.amountMinor!==quote.amountMinor||
     order.currency!=="BRL"||order.periodDays!==30)
    return fail("STRIPE_CATALOG_MISMATCH");
  if(session?.livemode!==false||session.id!==order.providerReference||
     session.mode!=="payment"||session.ui_mode!=="hosted_page"||
     session.client_reference_id!==order.orderId||
     session.currency!=="brl"||session.amount_total!==quote.amountMinor||
     !sameMeta(session.metadata,expected))
    return fail("STRIPE_SESSION_MISMATCH");
  if(lineItems?.has_more!==false||lineItems.data?.length!==1||
     lineItems.data[0].quantity!==1||
     lineItems.data[0].amount_total!==quote.amountMinor||
     lineItems.data[0].currency!=="brl")
    return fail("STRIPE_LINE_ITEMS_MISMATCH");
  if(session.status!=="complete"||session.payment_status!=="paid")
    return fail("STRIPE_PAYMENT_PENDING");
  if(paymentIntent?.livemode!==false||
     stripeId(session.payment_intent)!==paymentIntent.id||
     !sameMeta(paymentIntent.metadata,expected)||
     paymentIntent.status!=="succeeded"||paymentIntent.currency!=="brl"||
     paymentIntent.amount_received!==quote.amountMinor||
     paymentIntent.amount!==quote.amountMinor)
    return fail("STRIPE_PAYMENT_INTENT_MISMATCH");
  if(charge?.livemode!==false||
     stripeId(paymentIntent.latest_charge)!==charge.id||
     stripeId(charge.payment_intent)!==paymentIntent.id||
     charge.currency!=="brl"||charge.amount!==quote.amountMinor||
     charge.amount_captured!==quote.amountMinor||
     !charge.paid||!charge.captured)
    return fail("STRIPE_CHARGE_MISMATCH");
  if(!Number.isSafeInteger(charge.created)||charge.created<=0||
     charge.created*1000>Date.now()+300000)
    return fail("STRIPE_CHARGE_TIME_INVALID");
  return assessProviderSettlement(order,{
    environment:"test",provider:"stripe",providerReference:session.id,
    planCode:order.planCode,orderId:order.orderId,ownerId:order.ownerId,
    amountMinor:charge.amount_captured,currency:"BRL",
    status:"settled",refundedMinor:charge.amount_refunded,
    disputed:charge.disputed,providerPaymentId:charge.id,
    settledAt:new Date(charge.created*1000).toISOString()
  });
}
