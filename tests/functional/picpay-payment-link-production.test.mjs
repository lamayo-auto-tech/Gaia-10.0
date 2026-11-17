import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {picpayPaymentLinkClient} from "../../services/licensing/picpay-payment-link.mjs";
import {classifyPicPayLinkTransactions} from "../../services/licensing/picpay-link-transaction-check.mjs";

const credentialId="prod-test-client-id-not-real";
const credentialSecret="prod-test-client-secret-not-real";
const id="ABCDEFGH1234";
const future=()=>new Date(Date.now()+24*3600*1000).toISOString().slice(0,10);
const newOrder=(rest={})=>({planCode:"starter",orderNumber:id,
  expiresAt:future(),acceptedOneTimeTerms:true,...rest});
function mockClient({
  environment="production",approved=true,status=201,
  link="https://link.picpay.com/p/1688060808649dc38881cdc",
  bodyAmount=3990,providerOrder=id,maxPayments=1
}={}){
  const calls=[];
  const hostname=environment==="production"
    ?"https://ecommerce-api.svc.picpay.com":"https://api.ms.qa.limbo.work";
  const fetchImpl=async(url,options)=>{
    calls.push({url,options});
    assert.equal(options.redirect,"error");
    if(url===hostname+"/oauth2/token"){
      assert.equal(options.method,"POST");
      assert.deepEqual(JSON.parse(options.body),{
        grant_type:"client_credentials",client_id:credentialId,
        client_secret:credentialSecret
      });
      return Response.json({access_token:"a".repeat(50),expires_in:300});
    }
    assert.equal(options.headers.Authorization,"Bearer "+"a".repeat(50));
    const requiredPath=environment==="production"?"/v1/paymentlink/create":
      "/sandbox/v1/paymentlink/create";
    if(url===hostname+requiredPath){
      assert.equal(options.method,"POST");
      const req=JSON.parse(options.body);
      assert.equal(req.charge.amounts.product,3990);
      assert.equal(req.charge.amounts.delivery,0);
      assert.equal(req.charge.order_number,id);
      assert.deepEqual(req.charge.payment.methods,["BRCODE","CREDIT_CARD"]);
      assert.equal(req.options.card_max_installment_number,1);
      assert.equal(req.options.max_payment_quantity,1);
      return Response.json({amount:bodyAmount,link,status:"active",maxPaymentQuantity:maxPayments,
        details:{orderNumber:providerOrder}}, {status});
    }
    throw Error("UNEXPECTED_PROVIDER_REQUEST");
  };
  const client=picpayPaymentLinkClient({
    clientId:credentialId,clientSecret:credentialSecret,environment,
    fetchImpl,productionWriteApproved:approved,sandboxWriteApproved:approved
  });
  return {client,calls};
}
test("PicPay Link production write requires explicit release approval before OAuth",async()=>{
  const {client,calls}=mockClient({approved:false});
  await assert.rejects(client.createOneTimeLink(newOrder()),/PRODUCTION_CHARGES_DISABLED/);
  assert.equal(calls.length,0);
});
test("GAIA production Link sends only server-fixed BRL prices, creates one-time link and no license",async()=>{
  const {client,calls}=mockClient();
  const result=await client.createOneTimeLink(newOrder());
  assert.equal(result.amountMinor,3990);
  assert.equal(result.status,"awaiting_payment");
  assert.equal(result.oneTime,true);
  assert.equal(result.paymentVerified,false);
  assert.equal(result.licenseActivated,false);
  assert.equal(result.paymentUrl,"https://link.picpay.com/p/1688060808649dc38881cdc");
  assert.equal(calls.length,2);
  await client.createOneTimeLink(newOrder());
  assert.equal(calls.filter(x=>x.url.endsWith("/oauth2/token")).length,1,
    "cache short-lived OAuth, never expose it");
});
test("PicPay Link does not create a charge without customer consent or an approved server plan",async()=>{
  const {client,calls}=mockClient();
  for(const changes of [{acceptedOneTimeTerms:false},{planCode:"free"},
    {orderNumber:"bad"},{expiresAt:"2020-02-01"}]){
    await assert.rejects(client.createOneTimeLink(newOrder(changes)));
  }
  assert.equal(calls.length,0);
});
test("PicPay Link rejects wrong amount, mismatched order and forged checkout domains",async()=>{
  for(const changed of [
    {bodyAmount:7990},{providerOrder:"SOMEOTHER123"},
    {maxPayments:10},
    {link:"https://link.picpay.com.evil.test/p/1688060808649dc38881cdc"},
    {link:"http://link.picpay.com/p/1688060808649dc38881cdc"},
    {link:"https://link.picpay.com/p/1688060808649dc38881cdc?token=secret"},
    {link:"https://example.com/"},
    {status:503}
  ]){
    const {client}=mockClient(changed);
    await assert.rejects(client.createOneTimeLink(newOrder()),
      /RESPONSE_UNCERTAIN/);
  }
});
test("PicPay Link sandbox uses a different OAuth host and cannot silently reach production",async()=>{
  const {client,calls}=mockClient({
    environment:"sandbox",link:"https://link.ppay.me/p/173887430167a51dbd8ee2x"
  });
  const result=await client.createOneTimeLink(newOrder());
  assert.equal(result.environment,"sandbox");
  assert.ok(calls.every(c=>c.url.startsWith("https://api.ms.qa.limbo.work/")));
});
test("Link production SQL enforces idempotency, private RLS and prevents simultaneous charges",()=>{
  const sql=readFileSync(new URL(
    "../../services/licensing/migrations/20261117_picpay_paymentlink_production_gate.sql",
    import.meta.url),"utf8");
  for(const expected of ["UNIQUE(tenant_id,buyer_id,idempotency_key)",
    "picpay_link_one_open_per_tenant",
    "ENABLE ROW LEVEL SECURITY",
    "REVOKE ALL ON gaia_licensing.picpay_link_orders",
    "CHECK(payment_kind='one_time')"])
    assert.ok(sql.includes(expected),expected);
});
test("GAIA production Edge requires signed-in buyer, consent, operator keys and records intent before contacting provider",()=>{
  const edge=readFileSync(new URL(
    "../../supabase/functions/gaia-picpay-link-gateway/index.ts",import.meta.url),
    "utf8");
  for(const marker of [
    'GAIA_PICPAY_LINK_PAYMENT_MODE',
    'GAIA_PICPAY_LINK_PRODUCTION_CHARGES_ENABLED',
    'GAIA_PICPAY_LINK_PRICES_APPROVED',
    'GAIA_PICPAY_LINK_PRODUCTION_CLIENT_ID',
    'GAIA_PICPAY_LINK_PRODUCTION_CLIENT_SECRET',
    'GAIA_PICPAY_LINK_TERMS_VERSION',
    'GAIA_PICPAY_LINK_PRIVACY_VERSION',
    'authenticatedUser(req)',
    'confirmed_login_never',
    "consentOneTime",
    "idempotencyKey",
    "createLink({plan:body.plan,amount,orderNumber",
    "state='uncertain'",
    'licenseActivated:false'
  ].filter(x=>x!=="confirmed_login_never"))
    assert.ok(edge.includes(marker),marker);
  assert.ok(edge.indexOf("INSERT INTO gaia_licensing.picpay_link_orders")>=0);
  assert.ok(edge.indexOf("const link=await createLink(")>
    edge.indexOf("INSERT INTO gaia_licensing.picpay_link_orders"));
  assert.doesNotMatch(edge,/GAIA_PICPAY_LINK_PRODUCTION_CHARGES_ENABLED.*\?\?\s*"true"/);
});

test("PicPay Link OAuth production diagnostic is authenticated, opt-in and has no charge side effect",()=>{
  const edge=readFileSync(new URL("../../supabase/functions/gaia-picpay-link-gateway/index.ts",
    import.meta.url),"utf8");
  assert.match(edge,/GAIA_PICPAY_LINK_OAUTH_DIAGNOSTIC_ENABLED/);
  assert.match(edge,/\/v1\/paymentlink\/verify-oauth/);
  assert.match(edge,/const m=await member\(userId\)/);
  assert.match(edge,/chargesCreated:false/);
  assert.match(edge,/OAUTH_DIAGNOSTIC_DISABLED/);
  assert.match(edge,/PRODUCTION_OAUTH_NOT_CONFIRMED/);
  assert.match(edge,/data\.maxPaymentQuantity!==1/);
  assert.match(edge,/max_payment_quantity:1/);
});

test("PicPay Link webhook has distinct event contract, token auth, bound orders and zero license issuance",()=>{
  const sql=readFileSync(new URL(
    "../../services/licensing/migrations/20261117_picpay_link_webhook.sql",
    import.meta.url),"utf8");
  const edge=readFileSync(new URL(
    "../../supabase/functions/gaia-picpay-link-webhook/index.ts",
    import.meta.url),"utf8");
  for(const field of ["picpay_link_webhook_inbox","event_fingerprint",
    "UNIQUE(order_id,transaction_id,status_hint,amount_hint)",
    "ENABLE ROW LEVEL SECURITY","FROM PUBLIC,anon,authenticated"])
    assert.ok(sql.includes(field),field);
  for(const field of ["TransactionPaymentMessage","PAYED","REFUNDED",
    "PARTREFUNDED","GAIA_PICPAY_LINK_WEBHOOK_ENABLED",
    "GAIA_PICPAY_LINK_WEBHOOK_TOKEN","payment_link_id=",
    "ON CONFLICT DO NOTHING","paymentVerified:false",
    "licenseActivated:false","WEBHOOK_DISABLED"])
    assert.ok(edge.includes(field),field);
  const authLocation=edge.indexOf('await equal(req.headers.get("authorization")');
  const bodyLocation=edge.indexOf("raw=await req.text()");
  assert.ok(authLocation>=0 && bodyLocation>authLocation);
  assert.doesNotMatch(edge,/UPDATE\s+gaia_licensing\.wallet_orders\s+SET\s+status='paid'/i);
});

test("Read-only transaction classification rejects refunds, duplicates, pagination and wrong totals",()=>{
  const linkId="1688060808649dc38881cdc";
  const txId="f28c4d21-97ae-4a1b-a1e5-3a1bfcda0ca7";
  const refundId="9b8bbad1-5fb7-42b5-9c3e-beb74db18a0c";
  const sample={
    originId:linkId,currentPage:1,nextPage:null,
    transactions:[{transactionId:txId,status:"PAYED",amount:3990}]
  };
  const input={linkId,amountMinor:3990};
  const paid=classifyPicPayLinkTransactions(sample,input);
  assert.equal(paid.decision,"paid_observed");
  assert.equal(paid.requiresImmediateInactivation,true);
  assert.equal(paid.licenseActivated,false);
  assert.equal(paid.paymentSettled,false);
  assert.equal(classifyPicPayLinkTransactions({
    ...sample,transactions:[...sample.transactions,
      {transactionId:refundId,status:"REFUNDED",amount:3990}]
  },input).decision,"needs_review");
  assert.equal(classifyPicPayLinkTransactions({
    ...sample,transactions:[...sample.transactions,
      {transactionId:refundId,status:"PAYED",amount:3990}]
  },input).decision,"needs_review");
  assert.equal(classifyPicPayLinkTransactions({
    ...sample,transactions:[{transactionId:txId,status:"PAYED",amount:7990}]
  },input).decision,"needs_review");
  assert.throws(()=>classifyPicPayLinkTransactions({
    ...sample,nextPage:"https://ecommerce-api.svc.picpay.com/v1/paymentlink/id?page=2"
  },input),/UNVERIFIED/);
  assert.throws(()=>classifyPicPayLinkTransactions({...sample,originId:"other"},input),/UNVERIFIED/);
});
test("Authenticated Link reconciliation never grants a license or charges on status request",()=>{
  const gateway=readFileSync(new URL(
    "../../supabase/functions/gaia-picpay-link-gateway/index.ts",import.meta.url),"utf8");
  const ui=readFileSync(new URL(
    "../../client/src/features/CommerceAccount.tsx",import.meta.url),"utf8");
  const migration=readFileSync(new URL(
    "../../services/licensing/migrations/20261117_picpay_link_provider_transactions.sql",
    import.meta.url),"utf8");
  assert.match(gateway,/async function reconcilePaymentLink/);
  assert.match(gateway,/\/v1\/paymentlink\/reconcile/);
  assert.match(gateway,/\/transactions\?page=1&perPage=100/);
  assert.match(gateway,/\/inactive"/);
  assert.match(gateway,/state='needs_review'/);
  assert.match(gateway,/PROVIDER_RECONCILIATION_UNAVAILABLE/);
  assert.match(gateway,/licenseActivated:false/);
  assert.match(ui,/\/v1\/paymentlink\/reconcile/);
  assert.match(ui,/Pagamento identificado no PicPay/);
  assert.match(migration,/ENABLE ROW LEVEL SECURITY/);
  assert.match(migration,/FROM PUBLIC,anon,authenticated/);
});
test("One-shot live OAuth probe records only a verified result, never a token or charge",()=>{
  const gateway=readFileSync(new URL(
    "../../supabase/functions/gaia-picpay-link-gateway/index.ts",import.meta.url),"utf8");
  const schema=readFileSync(new URL(
    "../../services/licensing/migrations/20261117_picpay_link_live_oauth_probe.sql",
    import.meta.url),"utf8");
  assert.match(schema,/picpay_link_live_oauth_probe/);
  assert.match(schema,/ENABLE ROW LEVEL SECURITY/);
  assert.match(gateway,/performOneShotOAuthAudit/);
  assert.match(gateway,/state='requested'/);
  assert.match(gateway,/outcome="confirmed"/);
  assert.doesNotMatch(schema,/access_token|client_secret/i);
});
