import type { Pool, PoolClient } from "pg";
import { ApplicationError } from "../../domain/errors.js";
import { uuid } from "../../modules/auth/domain.js";
import {
  requireEditor,
  requireOwner,
  type Role,
} from "../../modules/workspaces/domain.js";
export interface Actor {
  userId: string;
  sessionId: string | null;
}
export interface Tenant {
  actor: Actor;
  workspaceId: string;
  role: Role;
  client: PoolClient;
}

export function databaseError(error: unknown): Error {
  if (error instanceof ApplicationError) return error;
  const value =
    typeof error === "object" && error !== null
      ? (error as Record<string, unknown>)
      : {};
  if (value.code === "23505") return new ApplicationError("CONFLICT");
  if (value.code === "23514") {
    if (value.message === "LAST_OWNER_REQUIRED")
      return new ApplicationError("LAST_OWNER_REQUIRED");
    if (value.message === "INVITATION_INVALID")
      return new ApplicationError("INVITATION_INVALID");
    if (value.message === "WORKSPACE_LIMIT")
      return new ApplicationError("WORKSPACE_LIMIT");
    return new ApplicationError("INVALID_INPUT");
  }
  if (value.code === "42501") return new ApplicationError("PERMISSION_MISSING");
  return new ApplicationError("DEPENDENCY_UNAVAILABLE");
}
export async function transaction<T>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<T>
): Promise<T> {
  if (pool.waitingCount >= 128) throw new ApplicationError("QUEUE_FULL");
  const client = await pool.connect();
  let discard: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // A connection with an unconfirmed rollback may still contain a
      // transaction-local tenant identity. Do not return it to the pool.
      discard = new Error("TRANSACTION_ROLLBACK_FAILED");
    }
    throw databaseError(error);
  } finally {
    if (discard) client.release(discard);
    else client.release();
  }
}
export async function setIdentity(
  client: PoolClient,
  userId: string,
  workspaceId?: string
): Promise<void> {
  await client.query(
    "SELECT set_config('gaia.user_id',$1,true),set_config('gaia.workspace_id',$2,true)",
    [uuid(userId), workspaceId ? uuid(workspaceId) : ""]
  );
}
export class TenantStore {
  constructor(readonly pool: Pool) {}
  user<T>(
    actor: Actor,
    operation: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    return transaction(this.pool, async client => {
      await setIdentity(client, actor.userId);
      return operation(client);
    });
  }
  run<T>(
    actor: Actor,
    workspaceId: string,
    access: "read" | "member-write" | "editor" | "owner",
    operation: (tenant: Tenant) => Promise<T>
  ): Promise<T> {
    return transaction(this.pool, async client => {
      await setIdentity(client, actor.userId, workspaceId);
      const result = await client.query<{ role: Role | null }>(
        access === "read"
          ? "SELECT gaia_business.member_role($1) AS role"
          : "SELECT gaia_business.lock_workspace($1) AS role",
        [workspaceId]
      );
      const role = result.rows[0]?.role;
      if (!role) throw new ApplicationError("NOT_FOUND");
      if (access === "editor") requireEditor(role);
      if (access === "owner") requireOwner(role);
      return operation({ actor, workspaceId, role, client });
    });
  }
}
