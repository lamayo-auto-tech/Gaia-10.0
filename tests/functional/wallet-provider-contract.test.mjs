import test from "node:test";
import assert from "node:assert/strict";
import { walletStatusClient } from "../../services/licensing/wallet-provider.mjs";

// No network and no actual credentials: contract checks for the PicPay Wallet
// read-only client. Payment creation and license issuance are not in scope.
const referenceId = "123e4567-e89b-42d3-a456-426614174000";
const clientId = "unit-only-client-id";
const clientSecret = "unit-only-client-secret";
const access = "synthetic-access-token-which-is-not-real";

function providerTransport({ oauthStatus=200, oauthBody, statusBody, detailsBody }={}) {
  const requests = [];
  const fakeFetch = async (url, options) => {
    requests.push({url,options});
    assert.equal(options.redirect, "error");
    assert.equal(options.signal instanceof AbortSignal, true);
    assert.ok(url.startsWith("https://api.picpay.com/"));
    if (url.endsWith("/oauth2/token")) {
      assert.equal(options.method, "POST");
      assert.equal(options.headers["Content-Type"], "application/json");
      assert.deepEqual(JSON.parse(options.body), {
        grant_type:"client_credentials", client_id:clientId, client_secret:clientSecret
      });
      return new Response(JSON.stringify(oauthBody??{
        access_token:access,expires_in:300
      }),{status:oauthStatus,headers:{"Content-Type":"application/json"}});
    }
    assert.equal(options.method, "GET");
    assert.equal(options.headers.Authorization, "Bearer "+access);
    assert.equal(options.body, undefined);
    if (url.endsWith("/status")) {
      return Response.json(statusBody??{status:"created"});
    }
    return Response.json(detailsBody??{
      referenceId,status:"paid",authorizationId:"authorization-123",
      summary:{authorized:39.9,paid:39.9,refunded:0}
    });
  };
  return {requests,client:walletStatusClient({clientId,clientSecret,fetchImpl:fakeFetch})};
}

test("Wallet OAuth uses documented JSON contract and coalesces parallel reads",async()=>{
  const {requests,client}=providerTransport();
  const [status,details]=await Promise.all([
    client.getStatus(referenceId),client.getDetails(referenceId)
  ]);
  assert.deepEqual(status,{status:"created"});
  assert.equal(details.referenceId,referenceId);
  assert.equal(details.summary.paid,39.9);
  assert.equal(requests.filter(x=>x.url.endsWith("/oauth2/token")).length,1);
  assert.equal(requests.length,3);
  await client.getStatus(referenceId);
  assert.equal(requests.filter(x=>x.url.endsWith("/oauth2/token")).length,1,
    "cached unexpired token must be reused");
});

test("Wallet read-only client rejects untrusted reference before any network call",async()=>{
  const {requests,client}=providerTransport();
  for(const bad of ["../fraud","one?x=1","contains/slash","", "a".repeat(65)]) {
    await assert.rejects(client.getStatus(bad),/WALLET_REFERENCE_INVALID/);
    await assert.rejects(client.getDetails(bad),/WALLET_REFERENCE_INVALID/);
  }
  assert.equal(requests.length,0);
});

test("Wallet OAuth failure cannot be treated as payment confirmation",async()=>{
  const unauthorized=providerTransport({oauthStatus:401,oauthBody:{error:"unauthorized"}});
  await assert.rejects(unauthorized.client.getStatus(referenceId),/WALLET_PROVIDER_UNAVAILABLE/);
  assert.equal(unauthorized.requests.length,1);
  const bad=providerTransport({oauthBody:{access_token:"short",expires_in:300}});
  await assert.rejects(bad.client.getDetails(referenceId),/WALLET_OAUTH_INVALID/);
  assert.equal(bad.requests.length,1);
});

test("Wallet rejects mismatched payment detail reference",async()=>{
  const {client}=providerTransport({detailsBody:{
    referenceId:"wrong-order",status:"paid",authorizationId:"authorization-123",
    summary:{authorized:39.9,paid:39.9,refunded:0}
  }});
  await assert.rejects(client.getDetails(referenceId),/WALLET_DETAILS_INVALID/);
});
