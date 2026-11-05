import { randomBytes, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import {
  TenantStore,
  type Actor,
  type Tenant,
} from "../../adapters/postgres/transactions.js";
import { Vault, type Envelope } from "../../adapters/security/vault.js";
import { ApplicationError } from "../../domain/errors.js";
import { assertToken, normalizedEmail, uuid } from "../auth/domain.js";
import { Audit } from "../audit/application.js";
import {
  authorizeInvitation,
  authorizeMemberChange,
  normalizedName,
  type Role,
} from "./domain.js";

interface WorkspaceRow {
  created_by: string;
  id: string;
  name: string;
  role: Role;
  version: number;
  created_at: Date;
}
export const workspaceDto = (row: WorkspaceRow) => ({
  id: row.id,
  name: row.name,
  role: row.role,
  version: row.version,
  createdAt: row.created_at.toISOString(),
});
export class Workspaces {
  constructor(
    readonly store: TenantStore,
    private readonly vault: Vault,
    readonly audit: Audit
  ) {}
  async list(actor: Actor) {
    return this.store.user(actor, async client => ({
      items: (
        await client.query<WorkspaceRow>(
          "SELECT w.*,gaia_business.member_role(w.id) AS role FROM gaia_business.workspaces w ORDER BY w.created_at,w.id LIMIT 100"
        )
      ).rows.map(workspaceDto),
    }));
  }
  async mutation<T>(
    tenant: Tenant,
    operation: string,
    key: string,
    body: unknown,
    perform: () => Promise<T>
  ): Promise<T> {
    uuid(key);
    const keyHash = this.vault.hash("idempotency-key", key),
      bodyHash = this.vault.hash("request", body);
    const context = {
      workspaceId: tenant.workspaceId,
      actorId: tenant.actor.userId,
      operation,
      keyHash,
    };
    const previous = await tenant.client.query<{
      body_hash: string;
      result: Envelope;
    }>(
      "SELECT body_hash,result FROM gaia_business.http_idempotency WHERE workspace_id=$1 AND actor_id=$2 AND operation=$3 AND key_hash=$4",
      [tenant.workspaceId, tenant.actor.userId, operation, keyHash]
    );
    const cached = previous.rows[0];
    if (cached) {
      if (cached.body_hash !== bodyHash)
        throw new ApplicationError("IDEMPOTENCY_CONFLICT");
      return JSON.parse(
        this.vault.open("idempotency", context, cached.result)
      ) as T;
    }
    const result = await perform();
    const sealed = this.vault.seal(
      "idempotency",
      context,
      JSON.stringify(result)
    );
    await tenant.client.query(
      "INSERT INTO gaia_business.http_idempotency(workspace_id,actor_id,operation,key_hash,body_hash,result) VALUES($1,$2,$3,$4,$5,$6)",
      [
        tenant.workspaceId,
        tenant.actor.userId,
        operation,
        keyHash,
        bodyHash,
        sealed,
      ]
    );
    return result;
  }
  async create(actor: Actor, name: string, key: string) {
    const workspaceId = uuid(key),
      label = normalizedName(name);
    return this.store.user(actor, async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        actor.userId,
      ]);
      const previous = await client.query<WorkspaceRow>(
        "SELECT w.*,gaia_business.member_role(w.id) AS role FROM gaia_business.workspaces w WHERE id=$1",
        [workspaceId]
      );
      const row = previous.rows[0];
      if (row) {
        if (row.name !== label || row.created_by !== actor.userId)
          throw new ApplicationError("IDEMPOTENCY_CONFLICT");
        return workspaceDto(row);
      }
      await client.query("SELECT gaia_business.create_workspace($1,$2)", [
        workspaceId,
        label,
      ]);
      await client.query("SELECT set_config('gaia.workspace_id',$1,true)", [
        workspaceId,
      ]);
      await this.audit.append(
        { actor, workspaceId, role: "owner", client },
        "workspace.created",
        workspaceId,
        { name: label }
      );
      return workspaceDto(
        (
          await client.query<WorkspaceRow>(
            "SELECT w.*,gaia_business.member_role(w.id) AS role FROM gaia_business.workspaces w WHERE id=$1",
            [workspaceId]
          )
        ).rows[0]!
      );
    });
  }
  async members(tenant: Tenant) {
    const result = await tenant.client.query<{
      user_id: string;
      name: string;
      email: string;
      role: Role;
      created_at: Date;
    }>(
      "SELECT * FROM gaia_business.member_profiles($1) ORDER BY created_at,user_id",
      [tenant.workspaceId]
    );
    return {
      items: result.rows.map(row => ({
        userId: row.user_id,
        name: row.name,
        email: row.email,
        role: row.role,
        createdAt: row.created_at.toISOString(),
      })),
    };
  }
  async invite(tenant: Tenant, email: string, role: Role, key: string) {
    authorizeInvitation(tenant.role, role);
    const address = normalizedEmail(email);
    return this.mutation(
      tenant,
      "invite",
      key,
      { email: address, role },
      async () => {
        const token = randomBytes(32).toString("base64url"),
          id = randomUUID(),
          expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
        await tenant.client.query(
          "INSERT INTO gaia_business.invitations(workspace_id,id,email,role,token_hash,issued_by,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [
            tenant.workspaceId,
            id,
            address,
            role,
            this.vault.hash("invite", token),
            tenant.actor.userId,
            expiresAt,
          ]
        );
        await this.audit.append(tenant, "member.invited", id, { role });
        return { id, email: address, role, expiresAt, inviteCode: token };
      }
    );
  }
  async accept(actor: Actor, token: string) {
    assertToken(token);
    return this.store.user(actor, async client =>
      this.acceptWithClient(client, actor, token)
    );
  }
  async acceptWithClient(client: PoolClient, actor: Actor, token: string) {
    const result = await client.query<{ workspace_id: string }>(
      "SELECT gaia_business.accept_invitation($1) AS workspace_id",
      [this.vault.hash("invite", token)]
    );
    const workspaceId = result.rows[0]!.workspace_id;
    await client.query("SELECT set_config('gaia.workspace_id',$1,true)", [
      workspaceId,
    ]);
    const role = (
      await client.query<{ role: Role }>(
        "SELECT gaia_business.member_role($1) AS role",
        [workspaceId]
      )
    ).rows[0]!.role;
    await this.audit.append(
      { actor, workspaceId, role, client },
      "member.joined",
      actor.userId,
      { role }
    );
    return { workspaceId };
  }
  async changeMember(
    tenant: Tenant,
    targetId: string,
    role: Role | undefined,
    key: string
  ) {
    uuid(targetId);
    const target = (
      await tenant.client.query<{ role: Role }>(
        "SELECT role FROM gaia_business.memberships WHERE workspace_id=$1 AND user_id=$2",
        [tenant.workspaceId, targetId]
      )
    ).rows[0];
    if (!target) throw new ApplicationError("NOT_FOUND");
    authorizeMemberChange(
      tenant.actor.userId,
      targetId,
      tenant.role,
      target.role,
      role
    );
    return this.mutation(
      tenant,
      "member-change:" + targetId,
      key,
      { role: role ?? null },
      async () => {
        const changed = role
          ? await tenant.client.query(
              "UPDATE gaia_business.memberships SET role=$1 WHERE workspace_id=$2 AND user_id=$3",
              [role, tenant.workspaceId, targetId]
            )
          : await tenant.client.query(
              "DELETE FROM gaia_business.memberships WHERE workspace_id=$1 AND user_id=$2",
              [tenant.workspaceId, targetId]
            );
        if (changed.rowCount !== 1) throw new ApplicationError("CONFLICT");
        await this.audit.append(
          tenant,
          role ? "member.role_changed" : "member.removed",
          targetId,
          { before: target.role, after: role ?? null }
        );
        return { userId: targetId, role: role ?? null };
      }
    );
  }
}
