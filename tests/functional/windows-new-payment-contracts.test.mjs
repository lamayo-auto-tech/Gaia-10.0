import test from "node:test";
import assert from "node:assert/strict";
import {
  stripeWindowsCheckoutRequest,
  safeStripeWindowsCheckoutUrl,
  verifyStripeWindowsWebhook,
  assessStripeWindowsReceipt
} from "../../services/licensing/stripe-windows-contract.mjs";
import {
  validCnpjPixKey,
  pixTxidForOrder,
  pixCnpjChargeRequest,
  assessPixCnpjReceipt
} from "../../services/licensing/pix-cnpj-contract.mjs";

const orderId="123e4567-e89b-42d3-a456-426614174002";
const ownerId="987e4567-e89b-42d3-a456-426614174003";
const order={
  provider:"stripe",environment:"test",checkoutAttemptClaimed:true,
  orderId,ownerId,planCode:"starter",amountMinor:3990,
  currency:"BRL",periodDays:30,providerReference:"cs_test_123456"
};
const metadata={
  gaia_order:orderId,gaia_buyer:ownerId,gaia_plan:"starter",
  gaia_environment:"test",gaia_product:"windows_30d"
};

test("Stripe Windows quote is server-priced, 30-day, hosted and one-time",()=>{
  const {params,requestOptions}=stripeWindowsCheckoutRequest(order,{
    returnOrigin:"https://example.com",now:1794960000000
  });
  assert.equal(params.mode,"payment");
  assert.equal(params.ui_mode,"hosted_page");
  assert.deepEqual(params.allowed_payment_method_types,["card"]);
  assert.equal(params.line_items[0].price_data.unit_amount,3990);
  assert.equal(params.line_items[0].quantity,1);
  assert.equal(params.subscription_data,undefined);
  assert.equal(params.expires_at,1794963600);
  assert.deepEqual(params.metadata,metadata);
  assert.deepEqual(params.payment_intent_data.metadata,metadata);
  assert.equal(requestOptions.idempotencyKey,"gaia-windows-30d-"+orderId);
  for(const p of [{environment:"live"},{checkoutAttemptClaimed:false},
    {amountMinor:100},{periodDays:31},{planCode:"free"}])
    assert.throws(()=>stripeWindowsCheckoutRequest({...order,...p},{
      returnOrigin:"https://example.com"
    }));
  assert.throws(()=>stripeWindowsCheckoutRequest(order,{
    returnOrigin:"http://example.com"
  }));
});

test("Checkout URL rejects counterfeit domains and unsafe schemes",()=>{
  const url="https://checkout.stripe.com/c/pay/cs_test_abc#opaque";
  assert.equal(safeStripeWindowsCheckoutUrl(url),url);
  for(const candidate of ["https://checkout.stripe.com.evil.test/c/pay/abc",
    "http://checkout.stripe.com/c/pay/abc",
    "https://checkout.stripe.com/unrelated",
    "https://user@checkout.stripe.com/c/pay/abc",null])
    assert.equal(safeStripeWindowsCheckoutUrl(candidate),null);
});

test("Raw Stripe signature is necessary and never directly activates a license",()=>{
  const common={
    payload:Buffer.from("raw"),
    signature:"t=123,v1=aaaaa",webhookSecret:"whsec_abcdefghij"
  };
  const stripe={webhooks:{constructEvent(raw,sig,secret,tol){
    assert.equal(raw.toString(),"raw");
    assert.equal(tol,300);
    return {id:"evt_123456",type:"checkout.session.completed",
      livemode:false,data:{object:{id:"cs_test_123456"}}};
  }}};
  assert.deepEqual(verifyStripeWindowsWebhook({...common,stripe}),{
    eventId:"evt_123456",eventType:"checkout.session.completed",
    objectId:"cs_test_123456",environment:"test",grantsLicense:false
  });
  assert.throws(()=>verifyStripeWindowsWebhook({...common,stripe:{
    webhooks:{constructEvent(){throw Error("invalid signature");}}
  }}),/WEBHOOK_INVALID/);
  assert.throws(()=>verifyStripeWindowsWebhook({...common,stripe:{
    webhooks:{constructEvent(){return {id:"evt_123456",livemode:true,
      type:"charge.refunded",data:{object:{id:"ch_123"}}};}}
  }}),/WEBHOOK_UNTRUSTED/);
});

test("Stripe settlement requires four linked backend records and no refund",()=>{
  const session={
    id:order.providerReference,livemode:false,mode:"payment",
    ui_mode:"hosted_page",client_reference_id:orderId,
    currency:"brl",amount_total:3990,metadata,
    status:"complete",payment_status:"paid",payment_intent:"pi_test_123"
  };
  const paymentIntent={id:"pi_test_123",livemode:false,metadata,
    status:"succeeded",currency:"brl",amount:3990,
    amount_received:3990,latest_charge:"ch_test_123"};
  const charge={id:"ch_test_123",livemode:false,
    payment_intent:"pi_test_123",currency:"brl",amount:3990,
    amount_captured:3990,paid:true,captured:true,
    amount_refunded:0,disputed:false,created:1794960000};
  const lineItems={has_more:false,data:[{
    quantity:1,amount_total:3990,currency:"brl"
  }]};
  const verify=changes=>assessStripeWindowsReceipt({
    order,session,paymentIntent,charge,lineItems,...changes
  });
  assert.equal(verify().consistent,true);
  assert.equal(verify({session:{...session,payment_status:"unpaid"}}).consistent,false);
  assert.equal(verify({paymentIntent:{...paymentIntent,status:"requires_action"}}).consistent,false);
  assert.equal(verify({charge:{...charge,amount_refunded:100}}).consistent,false);
  assert.equal(verify({charge:{...charge,disputed:true}}).consistent,false);
  assert.equal(verify({charge:{...charge,created:NaN}}).consistent,false);
  assert.equal(verify({lineItems:{...lineItems,has_more:true}}).consistent,false);
});

const syntheticCnpj=()=>{
  const prefix="123456780001";
  const digit=(v,weights)=>{
    const sum=[...v].reduce((n,c,i)=>n+Number(c)*weights[i],0);
    return sum%11<2?0:11-sum%11;
  };
  const a=digit(prefix,[5,4,3,2,9,8,7,6,5,4,3,2]);
  return prefix+a+digit(prefix+a,[6,5,4,3,2,9,8,7,6,5,4,3,2]);
};
test("Pix CNPJ produces stable txid but never fabricates QR or activation",()=>{
  const key=syntheticCnpj();
  assert.equal(validCnpjPixKey(key),true);
  assert.equal(validCnpjPixKey("00000000000000"),false);
  // Since July 2026, new CNPJ registrations may contain A-Z as Pix keys.
  const prefix="12A4567800B1";
  const vals=[...prefix].map(c=>c.charCodeAt(0)-48);
  const check=(digits,weights)=>{
    const mod=digits.reduce((s,n,i)=>s+n*weights[i],0)%11;
    return mod<2?0:11-mod;
  };
  const dv1=check(vals,[5,4,3,2,9,8,7,6,5,4,3,2]);
  const alphaKey=prefix+dv1+
    check([...vals,dv1],[6,5,4,3,2,9,8,7,6,5,4,3,2]);
  assert.equal(validCnpjPixKey(alphaKey),true);
  assert.equal(validCnpjPixKey(alphaKey.toLowerCase()),false);
  const txid=pixTxidForOrder(orderId);
  const pixOrder={...order,provider:"pix_cnpj",planCode:"studio",
    amountMinor:15990,providerReference:txid};
  const receiver={cnpjKey:key,registeredWithPsp:true,
    pspAccountRef:"psp_account_test_123"};
  const request=pixCnpjChargeRequest(pixOrder,receiver);
  assert.equal(request.request.valor.original,"159.90");
  assert.equal(request.txid,txid);
  assert.equal(request.qrCodeAvailable,false);
  assert.equal(request.licenseActivated,false);
  assert.throws(()=>pixCnpjChargeRequest(pixOrder,{
    ...receiver,registeredWithPsp:false
  }));
  const settled={
    source:"authenticated_psp_query",environment:"test",
    status:"settled",txid,beneficiaryCnpjKey:key,
    beneficiaryAccountRef:receiver.pspAccountRef,
    orderId,ownerId,endToEndId:"E12345678901234567890123456789012",
    amountMinor:15990,currency:"BRL",refundedMinor:0,
    settledAt:"2026-11-18T02:00:00Z"
  };
  assert.equal(assessPixCnpjReceipt(pixOrder,settled,receiver).consistent,true);
  assert.equal(assessPixCnpjReceipt(pixOrder,{
    ...settled,source:"screenshot"
  },receiver).consistent,false);
  assert.equal(assessPixCnpjReceipt(pixOrder,{
    ...settled,status:"pending"
  },receiver).consistent,false);
  assert.equal(assessPixCnpjReceipt(pixOrder,{
    ...settled,refundedMinor:15990
  },receiver).consistent,false);
});
