import {
  NativeExecution,
  NativeWorker,
} from "../modules/marketing/native-execution.js";
import { Operations } from "../modules/marketing/operations.js";
import { Inventory, InventoryWorker } from "../modules/marketing/inventory.js";
import { Dashboard } from "../modules/marketing/dashboard.js";
import { PlatformRegistry } from "../modules/marketing/platform-registry.js";
import { Destinations } from "../modules/marketing/destinations.js";
import pg from "pg";
import { Messaging } from "../modules/messaging/application.js";
import { Voice } from "../modules/commands/voice.js";
import { LiveVoice } from "../modules/commands/live-voice.js";
import { Recovery, type NativeRecovery } from "../modules/auth/recovery.js";
import { AutomaticCampaigns } from "../modules/marketing/automation.js";
import { Decisions } from "../modules/marketing/decisions.js";
import { Execution, MarketingWorker } from "../modules/marketing/execution.js";
import { Metrics } from "../modules/marketing/metrics.js";
import { MediaFiles } from "../adapters/media/files.js";
import { Advertising } from "../adapters/providers/advertising.js";
import { Plans } from "../modules/marketing/plans.js";
import { Media } from "../modules/marketing/media.js";
import { Resources } from "../modules/marketing/resources.js";
import { Policies } from "../modules/policies/application.js";
import { Commands } from "../modules/commands/application.js";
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
import { Billing } from "../modules/billing/application.js";
import type { StripeBillingConfig } from "../modules/billing/domain.js";
export async function createProduct(
  appPool: pg.Pool,
  authUrl: string,
  security: KeyringConfig,
  transport: Transport | undefined,
  mediaRoot: string,
  nativeRecovery?: NativeRecovery,
  ssl: false | { ca: string; rejectUnauthorized: true } = false,
  billingOptions: {
    config?: StripeBillingConfig;
    required?: boolean;
    fetcher?: typeof fetch;
  } = {}
) {
  const authPool = new pg.Pool({
    connectionString: authUrl,
    max: 2,
    connectionTimeoutMillis: 5000,
    query_timeout: 30000,
    ssl,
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
  const billing = new Billing(
    authPool,
    store,
    billingOptions.config,
    billingOptions.required,
    billingOptions.fetcher
  );
  try {
    await auth.initialize();
    await billing.initialize();
  } catch (error) {
    await authPool.end();
    throw error;
  }
  const plans = new Plans(workspaces),
    policies = new Policies(workspaces),
    advertising = new Advertising(connections.gateway),
    media = new Media(workspaces, new MediaFiles(mediaRoot)),
    resources = new Resources(connections, advertising.resources, vault, store),
    metrics = new Metrics(plans),
    commands = new Commands(plans, policies, connections, vault, metrics);
  const execution = new Execution(
    plans,
    policies,
    connections,
    resources,
    media,
    advertising,
    vault,
    auth,
    authPool
  );
  const decisions = new Decisions(execution, metrics),
    automation = new AutomaticCampaigns(execution, decisions),
    messaging = new Messaging(execution, vault),
    worker = new MarketingWorker(execution, automation, messaging);
  const inventory = new Inventory(
      workspaces,
      store,
      connections,
      auth,
      authPool
    ),
    inventoryWorker = new InventoryWorker(inventory);
  const nativeExecution = new NativeExecution(
      workspaces,
      store,
      connections,
      auth,
      policies,
      vault,
      authPool
    ),
    nativeWorker = new NativeWorker(nativeExecution);
  nativeWorker.start();
  billing.start();
  worker.start();
  inventoryWorker.start();
  const registry = new PlatformRegistry(nativeExecution.registry),
    destinations = new Destinations(plans),
    liveVoice = new LiveVoice(workspaces, connections, vault);
  return {
    billing,
    nativeExecution,
    nativeWorker,
    operations: new Operations(plans, execution, vault, auth, destinations),
    inventory,
    inventoryWorker,
    dashboard: new Dashboard(plans, destinations, registry, execution),
    registry,
    destinations,
    messaging,
    voice: new Voice(workspaces, connections, vault),
    liveVoice,
    recovery: new Recovery(auth, workspaces, nativeRecovery),
    decisions,
    execution,
    worker,
    metrics,
    plans,
    policies,
    advertising,
    media,
    resources,
    commands,
    auth,
    store,
    audit,
    workspaces,
    campaigns,
    connections,
    assistant: new Assistant(store, connections, campaigns, vault, audit),
    close: async () => {
      await liveVoice.close();
      await billing.stop();
      await nativeWorker.stop();
      await inventoryWorker.stop();
      await worker.stop();
      await authPool.end();
    },
  };
}
export type Product = Awaited<ReturnType<typeof createProduct>>;
