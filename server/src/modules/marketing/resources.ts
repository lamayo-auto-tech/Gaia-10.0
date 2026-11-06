import type { Actor, Tenant } from "../../adapters/postgres/transactions.js";
import { Vault } from "../../adapters/security/vault.js";
import {
  PlatformResources,
  accountId,
} from "../../adapters/providers/resources.js";
import { Integrations } from "../integrations/application.js";
import { ApplicationError } from "../../domain/errors.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import type { Resource } from "./domain.js";
export class Resources {
  constructor(
    private readonly connections: Integrations,
    private readonly platforms: PlatformResources,
    private readonly vault: Vault,
    private readonly store: import("../../adapters/postgres/transactions.js").TenantStore
  ) {}
  async query(
    actor: Actor,
    workspaceId: string,
    integrationId: string,
    input: components["schemas"]["ResourceQuery"]
  ) {
    const snapshot = await this.store.run(
      actor,
      workspaceId,
      "editor",
      async t => {
        const row = await this.connections.row(t, integrationId);
        if (
          row.provider === "gemini" ||
          !row.credential_id ||
          row.status !== "connected"
        )
          throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
        const id = accountId(row.provider, input.accountId);
        if (!row.accounts.some(a => a.id === id))
          throw new ApplicationError("RESOURCE_NOT_VERIFIED");
        return {
          secret: await this.connections.secret(t, integrationId),
          id,
          version: row.credential_version,
        };
      }
    );
    const result = await this.platforms.query(
      snapshot.secret,
      snapshot.id,
      input.kind,
      input.query,
      input.countryCode
    );
    const checkedAt = new Date().toISOString();
    await this.store.run(actor, workspaceId, "editor", async t => {
      const row = await this.connections.row(t, integrationId);
      if (row.credential_version !== snapshot.version)
        throw new ApplicationError("CONFLICT");
      const queryHash = this.vault.hash("resources-query", input);
      for (const resource of result.items)
        await t.client.query(
          "INSERT INTO gaia_business.platform_resources(workspace_id,integration_id,account_id,kind,id,data,credential_version,query_hash,checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(workspace_id,integration_id,account_id,kind,id) DO UPDATE SET data=EXCLUDED.data,credential_version=EXCLUDED.credential_version,query_hash=EXCLUDED.query_hash,checked_at=EXCLUDED.checked_at",
          [
            workspaceId,
            integrationId,
            snapshot.id,
            input.kind,
            resource.id,
            resource,
            snapshot.version,
            queryHash,
            checkedAt,
          ]
        );
    });
    return { ...result, checkedAt };
  }
  async verified(
    t: Tenant,
    integrationId: string,
    account: string,
    kind: Resource["kind"],
    id: string,
    credentialVersion: number
  ) {
    const row = (
      await t.client.query<{ data: Resource }>(
        "SELECT data FROM gaia_business.platform_resources WHERE workspace_id=$1 AND integration_id=$2 AND account_id=$3 AND kind=$4 AND id=$5 AND credential_version=$6 AND checked_at>now()-interval '30 minutes'",
        [t.workspaceId, integrationId, account, kind, id, credentialVersion]
      )
    ).rows[0];
    if (!row?.data.usable) throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    return row.data;
  }
}
