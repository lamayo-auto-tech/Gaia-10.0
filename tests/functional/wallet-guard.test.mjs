import test from "node:test";
import assert from "node:assert/strict";
import { parseWalletCallback, classifyWalletStatus, mayIssueWalletLicense } from "../../services/licensing/wallet-guard.mjs";

const secret = "example_for_test_only_wallet_token_0123456789";
test("callback requires correct seller token and a valid reference", () => {
  const payload = {referenceId:"gaia-order_001", authorizationId:"authorization_123"};
  assert.deepEqual(parseWalletCallback({sellerToken:secret,expectedSellerToken:secret,payload}),
    {referenceId:"gaia-order_001",authorizationId:"authorization_123",requiresAuthenticatedLookup:true});
  assert.throws(() => parseWalletCallback({sellerToken:"wrong",expectedSellerToken:secret,payload}),/UNAUTHORIZED/);
  assert.throws(() => parseWalletCallback({sellerToken:secret,expectedSellerToken:secret,payload:{referenceId:"../oops",authorizationId:"abc"}}),/INVALID/);
});
test("webhook alone never means payment has settled", () => {
  const event=parseWalletCallback({sellerToken:secret,expectedSellerToken:secret,payload:{referenceId:"ord-123",authorizationId:"a123"}});
  assert.equal(event.requiresAuthenticatedLookup,true);
  assert.equal(Object.hasOwn(event,"paid"),false);
});
test("state classification is fail-closed", () => {
  for(const status of ["created","analysis","authorized","expired"])
    assert.equal(classifyWalletStatus({referenceId:"ord-123", expectedReferenceId:"ord-123",statusResponse:{status}}),"not_paid");
  for(const status of ["refunded","chargeback"])
    assert.equal(classifyWalletStatus({referenceId:"ord-123", expectedReferenceId:"ord-123",statusResponse:{status}}),"revoke_after_order_binding");
  assert.equal(classifyWalletStatus({referenceId:"ord-123", expectedReferenceId:"ord-123",statusResponse:{status:"paid"}}),"verify_order_binding");
  assert.equal(classifyWalletStatus({referenceId:"ord-123", expectedReferenceId:"other",statusResponse:{status:"paid"}}),"review");
  assert.equal(classifyWalletStatus({referenceId:"ord-123", expectedReferenceId:"ord-123",statusResponse:{status:"unexpected"}}),"review");
});
test("license requires tenant, period, amount, and confirmed authenticated lookup", () => {
  const order={provider:"picpay_wallet",paymentStatus:"paid",tenantVerified:true,periodVerified:true,amountMinor:3990,expectedAmountMinor:3990,currency:"BRL"};
  assert.equal(mayIssueWalletLicense({decision:"verify_order_binding",order,verified:true}),true);
  for(const patch of [{amountMinor:100},{tenantVerified:false},{periodVerified:false},{currency:"USD"},{paymentStatus:"created"},{provider:"other"}])
    assert.equal(mayIssueWalletLicense({decision:"verify_order_binding",order:{...order,...patch},verified:true}),false);
  assert.equal(mayIssueWalletLicense({decision:"verify_order_binding",order,verified:false}),false);
  assert.equal(mayIssueWalletLicense({decision:"not_paid",order,verified:true}),false);
});
