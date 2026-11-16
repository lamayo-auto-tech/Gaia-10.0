import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const schema=readFileSync(new URL("../../services/licensing/wallet-schema.sql",import.meta.url),"utf8");
test("canonical Wallet SQL is one complete transactional snapshot",()=>{
  assert.equal((schema.match(/\bBEGIN;/g)||[]).length,1);
  assert.equal((schema.match(/\bCOMMIT;/g)||[]).length,1);
  assert.equal((schema.match(/CREATE TABLE IF NOT EXISTS gaia_licensing\.wallet_orders/g)||[]).length,1);
  assert.equal((schema.match(/CREATE TABLE IF NOT EXISTS gaia_licensing\.wallet_callback_inbox/g)||[]).length,1);
  assert.match(schema,/provider_authorization_id text/);
  assert.match(schema,/wallet_orders_terms_acceptance_consistency CHECK/);
  assert.ok(schema.includes("AND privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'"));
  assert.match(schema,/AND accepted_policies_at IS NOT NULL\)\s*\),\s*provider_authorization_id text/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS gaia_licensing\.wallet_device_keys/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS gaia_licensing\.wallet_device_challenges/);
  assert.match(schema,/wallet_device_challenges ENABLE ROW LEVEL SECURITY/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS gaia_licensing\\.wallet_device_transfer_requests/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS gaia_licensing\\.wallet_device_transfer_audit/);
  assert.match(schema,/ALTER TABLE gaia_licensing\.wallet_orders ENABLE ROW LEVEL SECURITY/);
  assert.match(schema,/FROM PUBLIC,anon,authenticated/);
});
