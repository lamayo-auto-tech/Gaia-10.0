import { isAdConnection } from "../../adapters/providers/ad-connections.js";
import { isAiProvider, validAiModel } from "../../adapters/providers/ai.js";
import { randomUUID } from "node:crypto";
import type { Actor, Tenant } from "../../adapters/postgres/transactions.js";
import { Vault, type Envelope } from "../../adapters/security/vault.js";
import {
  ProviderGateway,
  type ProviderSecret,
  type Verification,
} from "../../adapters/providers/gateway.js";
import { ApplicationError } from "../../domain/errors.js";
import { Workspaces } from "../workspaces/application.js";
import { normalizedName } from "../workspaces/domain.js";
interface Row {
  id: string;
  provider: ProviderSecret["provider"];
  label: string;
  status: string;
  version: number;
  credential_id: string | null;
  credential_version: number | null;
  settings: Record<string, unknown>;
  accounts: Verification["accounts"];
  checked_at: Date | null;
  check_code: string | null;
  created_at: Date;
  updated_at: Date;
}
const selection =
  "SELECT i.*,c.version AS credential_version FROM gaia_business.integrations i LEFT JOIN gaia_business.credentials c ON c.workspace_id=i.workspace_id AND c.id=i.credential_id";
const dto = (r: Row) => ({
  id: r.id,
  provider: r.provider,
  label: r.label,
  status: r.status,
  version: r.version,
  configured: r.credential_id !== null,
  credentialVersion: r.credential_version,
  settings: r.settings,
  accounts: r.accounts,
  checkedAt: r.checked_at?.toISOString() ?? null,
  checkCode: r.check_code,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});
export class Integrations {
  constructor(
    private readonly workspaces: Workspaces,
    private readonly vault: Vault,
    readonly gateway: ProviderGateway
  ) {}
  async list(t: Tenant) {
    return {
      items: (
        await t.client.query<Row>(
          selection +
            " WHERE i.workspace_id=$1 ORDER BY i.created_at DESC,i.id LIMIT 100",
          [t.workspaceId]
        )
      ).rows.map(dto),
    };
  }
  async row(t: Tenant, id: string) {
    const r = (
      await t.client.query<Row>(
        selection + " WHERE i.workspace_id=$1 AND i.id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!r) throw new ApplicationError("NOT_FOUND");
    return r;
  }
  private context(t: Tenant, r: Row) {
    return {
      workspaceId: t.workspaceId,
      integrationId: r.id,
      credentialId: r.credential_id,
      provider: r.provider,
      version: r.credential_version,
    };
  }
  async secret(t: Tenant, id: string) {
    const r = await this.row(t, id);
    if (!r.credential_id)
      throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
    const value = (
      await t.client.query<{ envelope: Envelope }>(
        "SELECT envelope FROM gaia_business.credentials WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, r.credential_id]
      )
    ).rows[0];
    if (!value) throw new ApplicationError("PERMISSION_MISSING");
    return {
      ...(JSON.parse(
        this.vault.open("credential", this.context(t, r), value.envelope)
      ) as ProviderSecret),
      ...r.settings,
    };
  }
  async save(
    t: Tenant,
    body: ProviderSecret & { label: string; version?: number },
    key: string,
    id?: string
  ) {
    const label = normalizedName(body.label);
    const secret: ProviderSecret = isAdConnection(body.provider)
      ? {
          provider: body.provider,
          accessToken: body.accessToken!,
          ...(body.accountId ? { accountId: body.accountId } : {}),
          ...(body.clientId ? { clientId: body.clientId } : {}),
          ...(body.developerToken
            ? { developerToken: body.developerToken }
            : {}),
          ...(body.region ? { region: body.region } : {}),
        }
      : body.provider === "whatsapp"
        ? {
            provider: "whatsapp",
            accessToken: body.accessToken!,
            phoneNumberId: body.phoneNumberId!,
            businessAccountId: body.businessAccountId!,
            appSecret: body.appSecret!,
            webhookVerifyToken: body.webhookVerifyToken!,
          }
        : body.provider === "meta"
          ? { provider: body.provider, accessToken: body.accessToken! }
          : body.provider === "google_ads"
            ? {
                provider: body.provider,
                clientId: body.clientId!,
                clientSecret: body.clientSecret!,
                refreshToken: body.refreshToken!,
                developerToken: body.developerToken!,
                ...(body.loginCustomerId
                  ? {
                      loginCustomerId: body.loginCustomerId.replaceAll("-", ""),
                    }
                  : {}),
              }
            : {
                provider: body.provider,
                apiKey: body.apiKey!,
                ...(body.model ? { model: body.model } : {}),
              };
    for (const value of Object.values(secret))
      if (
        !value.trim() ||
        [0, 10, 13].some(code => value.includes(String.fromCharCode(code)))
      )
        throw new ApplicationError("INVALID_INPUT");
    const settings = isAdConnection(body.provider)
      ? {
          ...(body.accountId ? { accountId: body.accountId } : {}),
          ...(body.clientId ? { clientId: body.clientId } : {}),
          ...(body.region ? { region: body.region } : {}),
        }
      : body.provider === "whatsapp"
        ? {
            phoneNumberId: body.phoneNumberId!,
            businessAccountId: body.businessAccountId!,
          }
        : body.provider === "google_ads"
          ? {
              clientId: body.clientId!,
              ...(body.loginCustomerId
                ? { loginCustomerId: body.loginCustomerId.replaceAll("-", "") }
                : {}),
            }
          : isAiProvider(body.provider) && body.model
            ? { model: body.model }
            : {};
    return this.workspaces.mutation(
      t,
      "connection.save:" + (id ?? "new"),
      key,
      body,
      async () => {
        const prior = id ? await this.row(t, id) : null;
        if (
          prior &&
          (prior.version !== body.version || prior.provider !== body.provider)
        )
          throw new ApplicationError("CONFLICT");
        if (
          !prior &&
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.integrations WHERE workspace_id=$1 LIMIT 100",
              [t.workspaceId]
            )
          ).rowCount! >= 100
        )
          throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
        const integrationId = id ?? randomUUID(),
          credentialId = prior?.credential_id ?? randomUUID(),
          version = (prior?.credential_version ?? 0) + 1;
        const context = {
          workspaceId: t.workspaceId,
          integrationId,
          credentialId,
          provider: body.provider,
          version,
        };
        const envelope = this.vault.seal(
          "credential",
          context,
          JSON.stringify(secret)
        );
        if (prior)
          await t.client.query(
            "UPDATE gaia_business.integrations SET label=$1,status='not_verified',settings=$2,accounts='[]',checked_at=NULL,check_code=NULL,credential_id=$3,version=version+1,updated_at=now() WHERE workspace_id=$4 AND id=$5",
            [label, settings, credentialId, t.workspaceId, integrationId]
          );
        else
          await t.client.query(
            "INSERT INTO gaia_business.integrations(workspace_id,id,provider,label,status,credential_id,settings) VALUES($1,$2,$3,$4,'not_verified',$5,$6)",
            [
              t.workspaceId,
              integrationId,
              body.provider,
              label,
              credentialId,
              settings,
            ]
          );
        await t.client.query(
          "INSERT INTO gaia_business.credentials(workspace_id,id,integration_id,provider,version,envelope,nonce,key_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(workspace_id,id) DO UPDATE SET version=EXCLUDED.version,envelope=EXCLUDED.envelope,nonce=EXCLUDED.nonce,key_id=EXCLUDED.key_id,updated_at=now()",
          [
            t.workspaceId,
            credentialId,
            integrationId,
            body.provider,
            version,
            envelope,
            envelope.nonce,
            envelope.keyId,
          ]
        );
        await this.workspaces.audit.append(
          t,
          "connection.saved",
          integrationId,
          { provider: body.provider }
        );
        return dto(await this.row(t, integrationId));
      }
    );
  }
  async disconnect(t: Tenant, id: string, version: number, key: string) {
    return this.workspaces.mutation(
      t,
      "connection.disconnect:" + id,
      key,
      { version },
      async () => {
        const r = await this.row(t, id);
        if (r.version !== version) throw new ApplicationError("CONFLICT");
        await t.client.query(
          "UPDATE gaia_business.integrations SET credential_id=NULL,status='disconnected',accounts='[]',settings='{}',checked_at=NULL,check_code=NULL,version=version+1,updated_at=now() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, id]
        );
        if (r.credential_id)
          await t.client.query(
            "DELETE FROM gaia_business.credentials WHERE workspace_id=$1 AND id=$2",
            [t.workspaceId, r.credential_id]
          );
        await this.workspaces.audit.append(t, "connection.disconnected", id, {
          provider: r.provider,
        });
        return dto(await this.row(t, id));
      }
    );
  }
  async verify(actor: Actor, workspaceId: string, id: string, version: number) {
    const store = this.workspaces.store;
    const snapshot = await store.run(actor, workspaceId, "editor", async t => {
      const row = await this.row(t, id);
      if (row.version !== version) throw new ApplicationError("CONFLICT");
      return {
        secret: await this.secret(t, id),
        credentialVersion: row.credential_version,
      };
    });
    let result: Verification = { accounts: [], models: [], hasMore: false },
      code: string | null = null;
    try {
      result = await this.gateway.verify(snapshot.secret);
    } catch (error) {
      if (!(error instanceof ApplicationError)) throw error;
      code = error.code;
    }
    return store.run(actor, workspaceId, "editor", async t => {
      const current = await this.row(t, id);
      if (
        current.version !== version ||
        current.credential_version !== snapshot.credentialVersion
      )
        throw new ApplicationError("CONFLICT");
      const usable = isAiProvider(current.provider)
        ? result.models.length > 0
        : result.accounts.length > 0;
      const settings: Record<string, unknown> = {
        ...current.settings,
        ...(isAiProvider(current.provider) ? { models: result.models } : {}),
        hasMore: result.hasMore,
      };
      if (
        isAiProvider(current.provider) &&
        !result.models.includes(String(settings.model ?? ""))
      )
        delete settings.model;
      await t.client.query(
        "UPDATE gaia_business.integrations SET status=$1,accounts=$2,settings=$3,checked_at=now(),check_code=$4,version=version+1,updated_at=now() WHERE workspace_id=$5 AND id=$6",
        [
          code ? "error" : usable ? "connected" : "attention",
          JSON.stringify(result.accounts),
          settings,
          code,
          t.workspaceId,
          id,
        ]
      );
      await this.workspaces.audit.append(t, "connection.checked", id, {
        provider: current.provider,
        result: code ?? (usable ? "connected" : "no_resources"),
      });
      return dto(await this.row(t, id));
    });
  }
  async model(
    t: Tenant,
    id: string,
    model: string,
    version: number,
    key: string
  ) {
    return this.workspaces.mutation(
      t,
      "connection.model:" + id,
      key,
      { model, version },
      async () => {
        const r = await this.row(t, id);
        const models = r.settings.models as unknown;
        if (r.version !== version) throw new ApplicationError("CONFLICT");
        if (
          !isAiProvider(r.provider) ||
          !Array.isArray(models) ||
          !models.includes(model) ||
          !validAiModel(r.provider, model)
        )
          throw new ApplicationError("INVALID_INPUT");
        await t.client.query(
          "UPDATE gaia_business.integrations SET settings=settings||jsonb_build_object('model',$1::text),version=version+1,updated_at=now() WHERE workspace_id=$2 AND id=$3",
          [model, t.workspaceId, id]
        );
        await this.workspaces.audit.append(t, "connection.model_selected", id, {
          model,
        });
        return dto(await this.row(t, id));
      }
    );
  }
}
