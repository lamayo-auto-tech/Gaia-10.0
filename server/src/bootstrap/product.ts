import pg from "pg";
import { Vault, type KeyringConfig } from "../adapters/security/vault.js";
import { TenantStore } from "../adapters/postgres/transactions.js";
import {
  ProviderGateway,
  type Transport,
} from "../adapters/providers/gateway.js";
import { Audit } from "../modules/audit/application.js";
import { Authentication } from "../modules/auth/application.js";
import { Workspaces } from "../modules/workspaces/application.js";
import { Campaigns } from "../modules/campaigns/application.js";
import { Integrations } from "../modules/integrations/application.js";
import { Assistant } from "../modules/assistant/application.js";
export async function createProduct(
  appPool: pg.Pool,
  authUrl: string,
  security: KeyringConfig,
  transport?: Transport
) {
  const authPool = new pg.Pool({
    connectionString: authUrl,
    max: 2,
    connectionTimeoutMillis: 5000,
    query_timeout: 30000,
  });
  authPool.on("error", () => {});
  const vault = new Vault(security),
    store = new TenantStore(appPool),
    audit = new Audit(vault),
    workspaces = new Workspaces(store, vault, audit),
    campaigns = new Campaigns(workspaces),
    connections = new Integrations(
      workspaces,
      vault,
      new ProviderGateway(transport)
    );
  const auth = new Authentication(authPool, vault, security, workspaces);
  try {
    await auth.initialize();
  } catch (error) {
    await authPool.end();
    throw error;
  }
  return {
    auth,
    store,
    audit,
    workspaces,
    campaigns,
    connections,
    assistant: new Assistant(store, connections, campaigns, vault, audit),
    close: () => authPool.end(),
  };
}
export type Product = Awaited<ReturnType<typeof createProduct>>;
