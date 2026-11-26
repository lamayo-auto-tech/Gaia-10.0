export const billingTables = [
  "billing_installation",
  "billing_accounts",
  "billing_operations",
  "billing_events",
  "billing_audit",
];
// Only for disposable legacy-upgrade fixtures, never a customer database.
export const dropBillingSql =
  "DROP TABLE IF EXISTS gaia_identity.password_recovery; ALTER TABLE gaia_identity.security_events DROP CONSTRAINT security_events_action_check; ALTER TABLE gaia_identity.security_events ADD CONSTRAINT security_events_action_check CHECK (action IN ('registered','login','login_failed','logout','refresh_replay','session_revoked','password_changed')); " +
  "DROP FUNCTION IF EXISTS gaia_business.billing_projection(uuid); DROP FUNCTION IF EXISTS gaia_business.billing_audit_immutable() CASCADE; DROP TABLE IF EXISTS gaia_business.billing_audit,gaia_business.billing_events,gaia_business.billing_operations,gaia_business.billing_accounts,gaia_business.billing_installation CASCADE; ";
export function stripBilling(data) {
  for (const name of billingTables) delete data["gaia_business." + name];
}
export const nativeTables = [
  "native_destinations",
  "native_reviews",
  "native_jobs",
  "native_steps",
  "native_observations",
];
export const dropNativeSql =
  dropBillingSql +
  "DROP VIEW IF EXISTS gaia_business.native_exposure; DROP FUNCTION IF EXISTS gaia_business.claim_native_job(),gaia_business.finish_native_failure(uuid,uuid,uuid,text),gaia_business.native_receipt(uuid,uuid,text,text,jsonb,uuid); DROP TABLE IF EXISTS gaia_business.native_observations,gaia_business.native_steps,gaia_business.native_jobs,gaia_business.native_reviews,gaia_business.native_destinations CASCADE; ";
export function stripNative(data) {
  stripBilling(data);
  for (const name of nativeTables) delete data["gaia_business." + name];
}
export const inventoryTables = [
  "ad_accounts",
  "ad_account_grants",
  "ad_inventory_jobs",
  "ad_campaign_inventory",
];
export const dropInventorySql =
  dropNativeSql +
  "DROP TABLE IF EXISTS gaia_business.ad_operation_children,gaia_business.ad_operations,gaia_business.ad_operation_reviews CASCADE; " +
  "DROP FUNCTION IF EXISTS gaia_business.claim_inventory_job(); DROP FUNCTION IF EXISTS gaia_business.fail_inventory_job(uuid,uuid,uuid,text); DROP TABLE IF EXISTS gaia_business.ad_campaign_inventory,gaia_business.ad_account_grants,gaia_business.ad_inventory_jobs,gaia_business.ad_accounts CASCADE; ";
export function stripInventory(data) {
  stripOperations(data);
  for (const name of inventoryTables) delete data["gaia_business." + name];
}

export const operationTables = [
  "ad_operation_reviews",
  "ad_operations",
  "ad_operation_children",
];
export const dropOperationsSql =
  dropNativeSql +
  "DROP TABLE IF EXISTS gaia_business.ad_operation_children,gaia_business.ad_operations,gaia_business.ad_operation_reviews CASCADE; ";
export function stripOperations(data) {
  stripNative(data);
  for (const name of operationTables) delete data["gaia_business." + name];
}
