import test from "node:test";
import assert from "node:assert/strict";
import {
  windowsPrepaidQuote,assessProviderSettlement,
  NEW_WINDOWS_PAYMENT_PROVIDERS,WINDOWS_PREPAID_DAYS
} from "../../services/licensing/payment-provider-contract.mjs";

const order=Object.freeze({
  orderId:"order-123",ownerId:"buyer-456",planCode:"starter",
  provider:"stripe",providerReference:"cs_test_123",
  amountMinor:3990,currency:"BRL",periodDays:30,environment:"test"
});
const evidence=Object.freeze({
  orderId:order.orderId,ownerId:order.ownerId,
  planCode:order.planCode,provider:order.provider,
  providerReference:order.providerReference,
  environment:order.environment,amountMinor:3990,currency:"BRL",
  status:"settled",refundedMinor:0,disputed:false,
  providerPaymentId:"pi_test_123",settledAt:"2026-11-18T00:00:00.000Z"
});

test("Windows prepaid quotes use server catalog and preserve 30 days/manual renewal",()=>{
  assert.deepEqual(NEW_WINDOWS_PAYMENT_PROVIDERS,["stripe","pix_cnpj"]);
  for(const provider of NEW_WINDOWS_PAYMENT_PROVIDERS)
    for(const [planCode,amountMinor] of [["starter",3990],["pro",7990],["studio",15990]]){
      const q=windowsPrepaidQuote(planCode,provider);
      assert.deepEqual([q.amountMinor,q.currency,q.periodDays,q.renewal,q.checkoutEnabled],
        [amountMinor,"BRL",WINDOWS_PREPAID_DAYS,"manual",false]);
    }
});

test("PicPay legacy, Free and arbitrary tiers cannot initiate new quotes",()=>{
  for(const provider of ["picpay_legacy","picpay",null,"unknown"])
    assert.throws(()=>windowsPrepaidQuote("starter",provider),/NOT_AVAILABLE/);
  for(const plan of ["free","enterprise","starter-plus",null])
    assert.throws(()=>windowsPrepaidQuote(plan,"stripe"),/PLAN_UNAVAILABLE/);
});

test("normalized independently-authenticated settlement fields must all match",()=>{
  assert.deepEqual(assessProviderSettlement(order,evidence),{
    consistent:true,reason:"SETTLEMENT_FIELDS_CONSISTENT",
    deduplicationKey:"stripe:pi_test_123"
  });
  const badCases=[
    [{...order,amountMinor:1},evidence,"ORDER_CATALOG_MISMATCH"],
    [{...order,periodDays:31},evidence,"ORDER_CATALOG_MISMATCH"],
    [order,{...evidence,environment:"live"},"PAYMENT_ENVIRONMENT_MISMATCH"],
    [order,{...evidence,orderId:"wrong"},"PAYMENT_BINDING_MISMATCH"],
    [order,{...evidence,ownerId:"other"},"PAYMENT_BINDING_MISMATCH"],
    [order,{...evidence,providerReference:"other"},"PAYMENT_BINDING_MISMATCH"],
    [order,{...evidence,planCode:"studio"},"PAYMENT_PLAN_OR_PROVIDER_MISMATCH"],
    [order,{...evidence,provider:"pix_cnpj"},"PAYMENT_PLAN_OR_PROVIDER_MISMATCH"],
    [order,{...evidence,currency:"USD"},"PAYMENT_AMOUNT_MISMATCH"],
    [order,{...evidence,amountMinor:3989},"PAYMENT_AMOUNT_MISMATCH"],
    [order,{...evidence,status:"pending"},"PAYMENT_NOT_SETTLED"],
    [order,{...evidence,status:"requires_action"},"PAYMENT_NOT_SETTLED"],
    [order,{...evidence,refundedMinor:10},"PAYMENT_REVERSAL_OR_DISPUTE"],
    [order,{...evidence,disputed:true},"PAYMENT_REVERSAL_OR_DISPUTE"],
    [order,{...evidence,providerPaymentId:""},"PAYMENT_PROVIDER_ID_MISSING"],
    [order,{...evidence,settledAt:"not a date"},"PAYMENT_SETTLEMENT_TIME_INVALID"],
    [null,evidence,"MISSING_FINANCIAL_EVIDENCE"]
  ];
  for(const [o,e,reason] of badCases)
    assert.equal(assessProviderSettlement(o,e).reason,reason);
});

test("Pix/CNPJ uses same rule only after independent PSP settlement",()=>{
  const pixOrder={...order,provider:"pix_cnpj",providerReference:"TXID123"};
  const pixEvidence={...evidence,provider:"pix_cnpj",providerReference:"TXID123",providerPaymentId:"E2E123"};
  assert.equal(assessProviderSettlement(pixOrder,pixEvidence).consistent,true);
  assert.equal(assessProviderSettlement(pixOrder,{...pixEvidence,status:"created"}).consistent,false);
});
