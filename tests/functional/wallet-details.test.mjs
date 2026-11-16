import test from "node:test";
import assert from "node:assert/strict";
import {picpayBrlToMinor,verifyWalletPaidDetails,parseWalletCallback} from "../../services/licensing/wallet-guard.mjs";

const referenceId="123e4567-e89b-42d3-a456-426614174002";
const authorizationId="44445555666677778888";
const order={
  reference_id:referenceId,
  tenant_id:"123e4567-e89b-42d3-a456-426614174000",
  buyer_id:"123e4567-e89b-42d3-a456-426614174001",
  status:"pending",provider_intent_created_at:"2026-11-16T12:00:00Z",
  amount_minor:3990
};
const event={reference_id:referenceId,authorization_id:authorizationId};
const details={referenceId,authorizationId,status:"paid",summary:{authorized:39.9,paid:39.9,refunded:0}};
test("BRL amounts are converted to exact cents with no rounding",()=>{
  assert.equal(picpayBrlToMinor(39.9),3990);
  assert.equal(picpayBrlToMinor(159.90),15990);
  assert.equal(picpayBrlToMinor(0),0);
  assert.equal(picpayBrlToMinor(0.001),null);
  assert.equal(picpayBrlToMinor(-1),null);
});
test("full authenticated details allow matching paid order only",()=>{
  assert.equal(verifyWalletPaidDetails({order,event,details}),true);
  for(const modified of [
    {referenceId:"wrong"},
    {authorizationId:"wrong"},
    {status:"authorized"},
    {summary:{authorized:39.9,paid:3.99,refunded:0}},
    {summary:{authorized:39.9,paid:39.9,refunded:0.01}}
  ]) assert.equal(verifyWalletPaidDetails({order,event,details:{...details,...modified}}),false);
  assert.equal(verifyWalletPaidDetails({order:{...order,buyer_id:null},event,details}),false);
  assert.equal(verifyWalletPaidDetails({order:{...order,provider_intent_created_at:null},event,details}),false);
  assert.equal(verifyWalletPaidDetails({order:{...order,status:"chargeback"},event,details}),false);
});
test("PicPay may omit optional authorization ID on callbacks",()=>{
  const secret="test-secret-of-sufficient-length-value";
  const hint=parseWalletCallback({
    sellerToken:secret,expectedSellerToken:secret,payload:{referenceId}
  });
  assert.equal(hint.authorizationId,"no-authorization");
  assert.equal(verifyWalletPaidDetails({
    order,event:{...event,authorization_id:"no-authorization"},details
  }),true);
});
