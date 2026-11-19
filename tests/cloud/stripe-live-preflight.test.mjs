import test from "node:test";
import assert from "node:assert/strict";
import {stripeLivePreflight} from "../../infra/aws/stripe-live-preflight.mjs";
const webhookUrl="https://gaia.example.com/api/stripe/webhook";
const account={id:"acct_fixture",charges_enabled:true,payouts_enabled:true,
  details_submitted:true,requirements:{disabled_reason:null,currently_due:[]}};
const events=["checkout.session.completed","checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed","invoice.paid","invoice.payment_failed",
  "customer.subscription.updated","customer.subscription.deleted","charge.refunded",
  "charge.dispute.created"];
const webhooks={has_more:false,data:[{url:webhookUrl,status:"enabled",livemode:true,
  api_version:"2026-09-30.preview",enabled_events:events}]};
const methods={data:[{active:true,livemode:true,card:{available:true},
  pix:{available:false,display_preference:{value:"off"}}}]};
const prices={
  starter:{id:"price_starter123",livemode:true,active:true,currency:"brl",
    unit_amount:3990,type:"recurring",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}},
  pro:{id:"price_pro12345",livemode:true,active:true,currency:"brl",
    unit_amount:7990,type:"recurring",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}},
  studio:{id:"price_studio123",livemode:true,active:true,currency:"brl",
    unit_amount:15990,type:"recurring",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}}
};
function fixtureFetch({dup=false,badPrice=false}={}){
  return async uri=>{
    const u=new URL(uri);
    assert.equal(u.protocol,"https:");
    assert.equal(u.hostname,"api.stripe.com");
    let data;
    if(u.pathname==="/v1/account")data=account;
    else if(u.pathname==="/v1/webhook_endpoints")data=dup?
      {...webhooks,data:[...webhooks.data,...webhooks.data]}:webhooks;
    else if(u.pathname==="/v1/payment_method_configurations")data=methods;
    else if(u.pathname.startsWith("/v1/prices/")){
      data=Object.values(prices).find(x=>x.id===u.pathname.split("/").at(-1));
      if(badPrice&&data?.id===prices.starter.id)data={...data,unit_amount:100};
    }
    if(!data)throw Error("UNEXPECTED_TEST_API");
    return {ok:true,text:async()=>JSON.stringify(data)};
  };
}
const ids=Object.fromEntries(Object.entries(prices).map(([p,v])=>[p,v.id]));
test("Stripe TEST key cannot be used to green-light LIVE, no API called",async()=>{
  let count=0;
  const report=await stripeLivePreflight({
    key:"sk_test_fixture_fixture",webhookUrl,priceIds:ids,
    fetchImpl:async()=>{count++;throw Error("NEVER_CALL")}
  });
  assert.equal(report.readyForCommercialRelease,false);
  assert.equal(report.checks.liveKey,false);
  assert.equal(count,0);
});
test("all read-only checks show warnings but never approve real charging",async()=>{
  const result=await stripeLivePreflight({
    key:"sk_live_fixturefixturefixture",webhookUrl,priceIds:ids,
    fetchImpl:fixtureFetch()
  });
  assert.equal(result.checks.merchantLiveAccount,true);
  assert.equal(result.checks.cardAvailable,true);
  assert.equal(result.checks.dedicatedWebhook,true);
  assert.equal(result.checks.planCatalog,true);
  assert.equal(result.checks.pixAvailable,false);
  assert.equal(result.checks.livePaymentE2E,false);
  assert.equal(result.readyForCommercialRelease,false);
  assert.equal(JSON.stringify(result).includes("sk_live_"),false);
});
test("reject duplicate webhook URLs and mismatched price totals",async()=>{
  const duplicate=await stripeLivePreflight({
    key:"sk_live_fixturefixturefixture",webhookUrl,priceIds:ids,
    fetchImpl:fixtureFetch({dup:true})
  });
  assert.equal(duplicate.checks.dedicatedWebhook,false);
  const badPrice=await stripeLivePreflight({
    key:"sk_live_fixturefixturefixture",webhookUrl,priceIds:ids,
    fetchImpl:fixtureFetch({badPrice:true})
  });
  assert.equal(badPrice.checks.planPrices.starter,false);
  assert.equal(badPrice.checks.planCatalog,false);
});
test("reject invalid callback URL and avoid calling Stripe",async()=>{
  let calls=0;
  const x=await stripeLivePreflight({
    key:"sk_live_fixturefixturefixture",webhookUrl:"http://localhost/payment",
    fetchImpl:async()=>{calls++;throw Error("NO")}
  });
  assert.equal(calls,0);
  assert.equal(x.checks.webhookUrl,false);
});
