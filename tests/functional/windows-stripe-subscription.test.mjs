import test from "node:test";
import assert from "node:assert/strict";
import {
  validMonthlyStripePrice,
  stripeWindowsSubscriptionCheckout,
  verifyStripeSubscriptionWebhook,
  assessStripeSubscriptionPayment,
} from "../../services/licensing/windows-stripe-subscription.mjs";
import { trustedStripeWindowsCheckoutUrl } from "../../desktop/checkout-url.mjs";

const order = Object.freeze({
  provider: "stripe", environment: "test",
  orderId: "11111111-1111-4111-8111-111111111111",
  tenantId: "22222222-2222-4222-8222-222222222222",
  buyerId: "33333333-3333-4333-8333-333333333333",
  ownerAuthenticated: true, membershipVerified: true, attemptClaimed: true,
  planCode: "starter", amountMinor: 3990, currency: "BRL",
});
const price = Object.freeze({
  id: "price_TESTMONTHLY1234", active: true, livemode: false,
  currency: "brl", unit_amount: 3990, type: "recurring",
  recurring: {interval: "month", interval_count: 1},
  billing_scheme: "per_unit",
});
const meta = {
  gaia_product: "windows_subscription",
  gaia_order: order.orderId,
  gaia_tenant: order.tenantId,
  gaia_buyer: order.buyerId,
  gaia_plan: order.planCode,
  gaia_environment: "test",
};
function receipt() {
  const now = Math.floor(Date.now() / 1000);
  return {
    order: {...order}, price: {...price},
    session: {
      livemode: false, mode: "subscription", status: "complete",
      payment_status: "paid", client_reference_id: order.orderId,
      metadata: {...meta}, subscription: "sub_TEST_1", customer: "cus_TEST_1",
      // Stripe can clear this URL after successful Checkout.
      url: null,
    },
    subscription: {
      id: "sub_TEST_1", livemode: false, status: "active",
      customer: "cus_TEST_1", metadata: {...meta},
      items: {data: [{price: price.id, quantity: 1, current_period_end: now + 2592000}]},
    },
    invoice: {
      id: "in_TEST_1", livemode: false, status: "paid", paid: true,
      amount_paid: 3990, amount_remaining: 0, currency: "brl",
      customer: "cus_TEST_1", subscription: "sub_TEST_1", payment_intent: "pi_TEST_1",
      status_transitions: {paid_at: now - 60},
    },
    paymentIntent: {
      id: "pi_TEST_1", livemode: false, status: "succeeded",
      currency: "brl", amount_received: 3990, latest_charge: "ch_TEST_1",
    },
    charge: {
      id: "ch_TEST_1", livemode: false, payment_intent: "pi_TEST_1",
      currency: "brl", amount_captured: 3990, paid: true, captured: true,
      amount_refunded: 0, disputed: false,
    },
    lineItems: {
      has_more: false, data: [{price: price.id, quantity: 1}],
    },
  };
}
const expectDenied = (fixture, message) => {
  const result = assessStripeSubscriptionPayment(fixture);
  assert.equal(result.verified, false, message);
  assert.equal(result.grantsPremium, false, message);
};
test("checkout quote is server-authoritative and uses a recurring Stripe Price", () => {
  assert.equal(validMonthlyStripePrice(price, "starter"), true);
  for (const tamper of [
    {active:false}, {livemode:true}, {unit_amount:1},
    {currency:"usd"}, {type:"one_time"},
    {recurring:{interval:"year",interval_count:1}},
    {recurring:{interval:"month",interval_count:2}},
  ]) {
    assert.equal(validMonthlyStripePrice({...price,...tamper},"starter"),false);
  }
});
test("valid reserved TEST order produces hosted monthly Checkout only", () => {
  const request = stripeWindowsSubscriptionCheckout({
    order, price, origin: "https://gaia.example.org",
  });
  assert.equal(request.params.mode, "subscription");
  assert.equal(request.params.line_items[0].price, price.id);
  assert.equal(request.params.subscription_data.metadata.gaia_buyer, order.buyerId);
  assert.equal(request.grantsPremium, false);
  assert.match(request.requestOptions.idempotencyKey,/^gaia-windows-sub-test-/);
  assert.equal(request.params.success_url.includes("{CHECKOUT_SESSION_ID}"), true);
});
test("guest request cannot claim an authenticated server order", () => {
  for (const change of [
    {ownerAuthenticated:false}, {membershipVerified:false},
    {attemptClaimed:false}, {environment:"live"}, {planCode:"free"},
    {amountMinor:1}, {buyerId:"attacker"}
  ]) {
    assert.throws(() => stripeWindowsSubscriptionCheckout({
      order:{...order,...change},price,origin:"https://gaia.example.org"
    }));
  }
});
test("return URLs reject insecure schemes, credentials, localhost and unexpected paths", () => {
  for (const origin of [
    "http://gaia.example.org","https://localhost",
    "https://gaia.example.org/thanks",
    "https://gaia.example.org?next=evil",
    "https://evil@gaia.example.org",
  ]) assert.throws(() => stripeWindowsSubscriptionCheckout({order,price,origin}));
});
test("Electron allows only hosted Stripe Checkout, not arbitrary destinations", () => {
  assert.equal(trustedStripeWindowsCheckoutUrl("https://checkout.stripe.com/c/pay/cs_test_sample#checkout"),true);
  for(const url of [
    "http://checkout.stripe.com/c/pay/sample",
    "https://checkout.stripe.com.evil.test/c/pay/sample",
    "https://checkout.stripe.com/redirect?evil=1",
    "file:///C:/tmp",
    "https://other.example/c/pay/sample",
  ])assert.equal(trustedStripeWindowsCheckoutUrl(url),false,url);
});
test("webhook rejects invalid signatures and live-mode events", () => {
  const rawBody = Buffer.from('{"id":"evt_TEST123","type":"invoice.paid"}');
  const signature = "t=123,v1=0123456789abcdef";
  const secret = "whsec_TEST123456789";
  assert.throws(() => verifyStripeSubscriptionWebhook({
    stripe:{webhooks:{constructEvent(){throw Error("bad mac");}}},
    rawBody,signature,webhookSecret:secret
  }),/INVALID_SIGNATURE/);
  assert.throws(() => verifyStripeSubscriptionWebhook({
    stripe:{webhooks:{constructEvent(){return {
      id:"evt_TEST123",livemode:true,type:"invoice.paid",
      data:{object:{id:"in_TEST123"}}
    };}}},rawBody,signature,webhookSecret:secret
  }),/UNTRUSTED/);
});
test("signed webhook always requires backend reconciliation, never grants Premium", () => {
  const result = verifyStripeSubscriptionWebhook({
    stripe:{webhooks:{constructEvent(){return {
      id:"evt_TEST123",livemode:false,type:"invoice.paid",
      data:{object:{id:"in_TEST123"}}
    };}}},
    rawBody:Buffer.from("{}"),signature:"t=123,v1=0123456789",
    webhookSecret:"whsec_TEST123456789"
  });
  assert.equal(result.reconcileRequired,true);
  assert.equal(result.grantsPremium,false);
});
test("verified TEST invoice + active subscription remains a proof only, not a license", () => {
  const result = assessStripeSubscriptionPayment(receipt());
  assert.equal(result.verified, true);
  assert.equal(result.grantsPremium, false);
  assert.equal(result.requiresDurableLedgerAndDeviceProof, true);
});
test("pending, unpaid, incomplete and wrong buyer never activate", () => {
  for(const [field,change] of [
    ["session",{payment_status:"unpaid"}],
    ["session",{status:"open"}],
    ["session",{metadata:{...meta,gaia_buyer:"attacker"}}],
    ["subscription",{status:"past_due"}],
    ["subscription",{livemode:true}],
    ["invoice",{paid:false}],
    ["invoice",{amount_paid:1}],
    ["invoice",{customer:"cus_EVIL"}],
    ["paymentIntent",{status:"requires_action"}],
    ["charge",{amount_refunded:3990}],
    ["charge",{disputed:true}],
    ["lineItems",{has_more:true}],
  ]) {
    const fixture=receipt();
    fixture[field]={...fixture[field],...change};
    expectDenied(fixture,field+" "+JSON.stringify(change));
  }
});
test("expired subscription, different Price or duplicate lines are rejected", () => {
  let data=receipt();
  data.subscription.items.data[0].current_period_end=Math.floor(Date.now()/1000)-10;
  expectDenied(data,"expired");
  data=receipt();
  data.lineItems.data[0].price="price_EVIL99999";
  expectDenied(data,"wrong price");
  data=receipt();
  data.subscription.items.data.push({...data.subscription.items.data[0]});
  expectDenied(data,"duplicate subscription line");
});

test("Stripe 2026 InvoicePayment object is accepted without removed invoice fields",()=>{
  const data=receipt();
  delete data.invoice.paid;
  delete data.invoice.payment_intent;
  delete data.invoice.subscription;
  data.invoice.parent={subscription_details:{subscription:data.subscription.id}};
  data.invoicePayments={
    has_more:false,
    data:[{
      id:"inpay_TEST12345",invoice:data.invoice.id,livemode:false,
      status:"paid",amount_paid:data.order.amountMinor,
      payment:{type:"payment_intent",payment_intent:data.paymentIntent.id}
    }]
  };
  const result=assessStripeSubscriptionPayment(data);
  assert.equal(result.verified,true);
  assert.equal(result.grantsPremium,false);
});
test("Stripe 2026 InvoicePayment spoofing, partial payments and duplicates fail closed",()=>{
  const variants=[
    {status:"open"},{livemode:true},{amount_paid:1},
    {invoice:"in_OTHER12345"},
    {payment:{type:"charge",charge:"ch_FAKE12345"}},
    {payment:{type:"payment_intent",payment_intent:"pi_OTHER12345"}}
  ];
  for(const change of variants){
    const data=receipt();
    delete data.invoice.paid;
    delete data.invoice.payment_intent;
    delete data.invoice.subscription;
    data.invoice.parent={subscription_details:{subscription:data.subscription.id}};
    data.invoicePayments={has_more:false,data:[{
      id:"inpay_TEST12345",invoice:data.invoice.id,livemode:false,
      status:"paid",amount_paid:data.order.amountMinor,
      payment:{type:"payment_intent",payment_intent:data.paymentIntent.id},
      ...change
    }]};
    expectDenied(data,"invoice payment "+JSON.stringify(change));
  }
  for(const shape of [{has_more:true}, {data:[]}, {data:[{},{}]}]){
    const data=receipt();
    delete data.invoice.paid;
    delete data.invoice.payment_intent;
    delete data.invoice.subscription;
    data.invoice.parent={subscription_details:{subscription:data.subscription.id}};
    data.invoicePayments={
      has_more:false,data:[{
        id:"inpay_TEST12345",invoice:data.invoice.id,livemode:false,
        status:"paid",amount_paid:data.order.amountMinor,
        payment:{type:"payment_intent",payment_intent:data.paymentIntent.id}
      }],
      ...shape
    };
    expectDenied(data,"invoice payment list "+JSON.stringify(shape));
  }
});
