export const inventoryTables = [
  "ad_accounts",
  "ad_account_grants",
  "ad_inventory_jobs",
  "ad_campaign_inventory",
];
export const dropInventorySql =
  "DROP FUNCTION IF EXISTS gaia_business.claim_inventory_job(); DROP FUNCTION IF EXISTS gaia_business.fail_inventory_job(uuid,uuid,uuid,text); DROP TABLE IF EXISTS gaia_business.ad_campaign_inventory,gaia_business.ad_account_grants,gaia_business.ad_inventory_jobs,gaia_business.ad_accounts CASCADE; ";
export function stripInventory(data) {
  for (const name of inventoryTables) delete data["gaia_business." + name];
}
