import test from "node:test";
import assert from "node:assert/strict";
import {walletPostgresStore} from "../../services/licensing/wallet-storage.mjs";

const tenantId="123e4567-e89b-42d3-a456-426614174000";
const buyerId="123e4567-e89b-42d3-a456-426614174001";
const referenceId="123e4567-e89b-42d3-a456-426614174002";
const order={
  referenceId,tenantId,buyerId,plan:"starter",amountMinor:3990,
  periodStart:new Date("2026-11-16T12:00:00Z"),
  periodEnd:new Date("2026-12-16T12:00:00Z"),
  termsVersion:"gaia-terms-2026.11.16",privacyVersion:"gaia-privacy-2026.11.16",
  acceptedPoliciesAt:new Date("2026-11-16T12:00:00Z")
};
function pool(reply) {
  const statements=[];
  const client={
    async query(sql,args=[]) {
      statements.push({sql:String(sql),args});
      return reply(String(sql),args);
    },
    release(){}
  };
  return {statements,connect:async()=>client};
}
const empty={rowCount:0,rows:[]};
test("new checkout is inserted once under tenant advisory lock",async()=>{
  const x=pool(sql=>{
    if(sql.includes("INSERT INTO gaia_licensing.wallet_orders"))return {rowCount:1,rows:[{reference_id:referenceId}]};
    return empty;
  });
  const id=await walletPostgresStore(x).registerOrder(order);
  assert.equal(id,referenceId);
  assert.ok(x.statements.some(x=>x.sql.includes("pg_advisory_xact_lock")));
  assert.ok(x.statements.some(x=>x.sql==="COMMIT"));
});
test("checkout locks manual-review orders against duplicate financial intent",async()=>{
  const x=pool(sql=>sql.includes("SELECT reference_id FROM gaia_licensing.wallet_orders")
    ? {rowCount:1,rows:[{reference_id:"needs-review"}]}:empty);
  await assert.rejects(walletPostgresStore(x).registerOrder(order),/WALLET_ACTIVE_ORDER_EXISTS/);
  const query=x.statements.find(x=>x.sql.includes("SELECT reference_id FROM gaia_licensing.wallet_orders"));
  assert.ok(query);
  assert.ok(query.sql.includes("status IN ('created','creating','pending','uncertain','needs_review')"));
  assert.equal(x.statements.some(x=>x.sql.includes("INSERT INTO gaia_licensing.wallet_orders")),false);
});
test("duplicate or paid tenant cannot initiate another checkout",async()=>{
  const x=pool(sql=>sql.includes("SELECT reference_id FROM gaia_licensing.wallet_orders")
    ? {rowCount:1,rows:[{reference_id:"already-open"}]}:empty);
  await assert.rejects(walletPostgresStore(x).registerOrder(order),/WALLET_ACTIVE_ORDER_EXISTS/);
  assert.ok(x.statements.some(x=>x.sql==="ROLLBACK"));
  assert.equal(x.statements.some(x=>x.sql.includes("INSERT INTO gaia_licensing.wallet_orders")),false);
});
test("provider-confirmed expiry closes pending orders, not paid subscriptions",async()=>{
  const x=pool(sql=>sql.includes("SELECT * FROM gaia_licensing.wallet_orders")
    ?{rowCount:1,rows:[{status:"pending"}]}:empty);
  await walletPostgresStore(x).applyResult({
    id:7,referenceId,authorizationId:"no-authorization",decision:"not_paid",providerStatus:"expired"
  });
  assert.ok(x.statements.some(x=>x.sql.includes("SET status='expired'")&&x.sql.includes("status IN ('pending','uncertain','creating','needs_review')")));
  assert.ok(x.statements.some(x=>x.sql==="COMMIT"));
});
test("paid promotion requires reference, amount, server intent and buyer",async()=>{
  const current={
    status:"pending",provider_intent_created_at:"2026-11-16T12:00:00Z",
    tenant_id:tenantId,buyer_id:buyerId,amount_minor:3990,plan_code:"starter"
  };
  const make=()=>pool(sql=>{
    if(sql.includes("SELECT * FROM gaia_licensing.wallet_orders"))
      return {rowCount:1,rows:[current]};
    if(sql.includes("SET status='paid',provider_authorization_id"))
      return {rowCount:1,rows:[]};
    return empty;
  });
  const denied=make();
  await assert.rejects(walletPostgresStore(denied).applyResult({
    id:7,referenceId,authorizationId:"no-authorization",decision:"verify_order_binding",
    proof:{referenceId,authorizationId:"auth123",amountMinor:100}
  }),/BINDING_NOT_VERIFIED/);
  assert.ok(denied.statements.some(x=>x.sql==="ROLLBACK"));
  const approved=make();
  await walletPostgresStore(approved).applyResult({
    id:7,referenceId,authorizationId:"auth123",decision:"verify_order_binding",
    proof:{referenceId,authorizationId:"auth123",amountMinor:3990}
  });
  assert.ok(approved.statements.some(x=>x.sql.includes("binding_verified_at=COALESCE")));
  assert.ok(approved.statements.some(x=>x.sql==="COMMIT"));
});
test("manual-review order can settle only with independently verified proof",async()=>{
  const current={
    status:"needs_review",provider_intent_created_at:"2026-11-16T12:00:00Z",
    tenant_id:tenantId,buyer_id:buyerId,amount_minor:3990,plan_code:"starter"
  };
  const x=pool(sql=>{
    if(sql.includes("SELECT * FROM gaia_licensing.wallet_orders"))
      return {rowCount:1,rows:[current]};
    if(sql.includes("SET status='paid',provider_authorization_id"))
      return {rowCount:1,rows:[]};
    return empty;
  });
  await walletPostgresStore(x).applyResult({
    id:7,referenceId,authorizationId:"valid-auth",decision:"verify_order_binding",
    proof:{referenceId,authorizationId:"valid-auth",amountMinor:3990}
  });
  assert.ok(x.statements.some(x=>x.sql.includes("status IN ('pending','uncertain','needs_review','paid')")));
  assert.ok(x.statements.some(x=>x.sql==="COMMIT"));
});
test("zero-row paid promotion cannot silently process callback or grant access",async()=>{
  const current={
    status:"needs_review",provider_intent_created_at:"2026-11-16T12:00:00Z",
    tenant_id:tenantId,buyer_id:buyerId,amount_minor:3990,plan_code:"starter"
  };
  const x=pool(sql=>sql.includes("SELECT * FROM gaia_licensing.wallet_orders")
    ? {rowCount:1,rows:[current]}:empty);
  await assert.rejects(walletPostgresStore(x).applyResult({
    id:7,referenceId,authorizationId:"valid-auth",decision:"verify_order_binding",
    proof:{referenceId,authorizationId:"valid-auth",amountMinor:3990}
  }),/WALLET_PAYMENT_STATE_TRANSITION_REJECTED/);
  assert.ok(x.statements.some(x=>x.sql==="ROLLBACK"));
  assert.equal(x.statements.some(x=>x.sql.includes("SET status='processed'")),false);
});
test("paid device binding requires an attested, unrevoked key locked with the order",async()=>{
  const x=pool(sql=>{
    if(sql.includes("SELECT o.reference_id,o.plan_code,o.billing_period_end,o.device_id"))
      return {rowCount:0,rows:[]}; // revoked/missing TPM registration
    return empty;
  });
  const result=await walletPostgresStore(x).bindPaidWalletDevice({
    referenceId,tenantId,buyerId,deviceId:"a".repeat(64)
  });
  assert.equal(result,null);
  const gate=x.statements.find(x=>x.sql.includes("FROM gaia_licensing.wallet_orders o"));
  assert.ok(gate?.sql.includes("JOIN gaia_licensing.wallet_device_keys k"));
  assert.ok(gate.sql.includes("k.revoked_at IS NULL"));
  assert.ok(gate.sql.includes("k.hardware_attestation_verified_at IS NOT NULL"));
  assert.ok(gate.sql.includes("FOR UPDATE OF o,k"));
  assert.equal(x.statements.some(x=>x.sql.includes("INSERT INTO gaia_licensing.wallet_device_bindings")),false);
  assert.ok(x.statements.some(x=>x.sql==="ROLLBACK"));
});
test("another device ID never replaces tenant's first binding",async()=>{
  const first="a".repeat(64),second="b".repeat(64);
  const x=pool(sql=>{
    if(sql.includes("SELECT o.reference_id,o.plan_code,o.billing_period_end,o.device_id"))
      return {rowCount:1,rows:[{reference_id:referenceId}]};
    if(sql.includes("SELECT device_id FROM gaia_licensing.wallet_device_bindings"))
      return {rowCount:1,rows:[{device_id:first}]};
    return empty;
  });
  const result=await walletPostgresStore(x).bindPaidWalletDevice({
    referenceId,tenantId,buyerId,deviceId:second
  });
  assert.equal(result,null);
  assert.ok(x.statements.some(x=>x.sql==="ROLLBACK"));
  assert.equal(x.statements.some(x=>x.sql.includes("SET device_id=COALESCE")),false);
});
