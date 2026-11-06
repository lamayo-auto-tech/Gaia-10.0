import { randomUUID } from "node:crypto";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import { Vault } from "../../adapters/security/vault.js";
import { ApplicationError } from "../../domain/errors.js";
import { requireEditor } from "../workspaces/domain.js";

export interface AuditEvent {
  workspaceId: string;
  sequence: string;
  id: string;
  actorId: string;
  action: string;
  targetId: string | null;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
  previousHash: string;
}
export class Audit {
  constructor(private readonly vault: Vault) {}
  async append(
    tenant: Tenant,
    action: string,
    targetId: string | null,
    metadata: AuditEvent["metadata"] = {}
  ): Promise<void> {
    const head = await tenant.client.query<{
      sequence: string;
      event_hash: string;
    }>("SELECT * FROM gaia_business.audit_head($1)", [tenant.workspaceId]);
    const previous = head.rows[0];
    const event: AuditEvent = {
      workspaceId: tenant.workspaceId,
      sequence: (BigInt(previous?.sequence ?? "0") + 1n).toString(),
      id: randomUUID(),
      actorId: tenant.actor.userId,
      action,
      targetId,
      metadata,
      createdAt: new Date().toISOString(),
      previousHash: previous?.event_hash ?? "0".repeat(64),
    };
    const hash = this.vault.hash("audit", event);
    await tenant.client.query(
      "INSERT INTO gaia_business.audit_events(workspace_id,sequence,id,actor_id,action,target_id,metadata,created_at,previous_hash,event_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [
        event.workspaceId,
        event.sequence,
        event.id,
        event.actorId,
        event.action,
        event.targetId,
        event.metadata,
        event.createdAt,
        event.previousHash,
        hash,
      ]
    );
  }
  async list(tenant: Tenant, before?: string) {
    requireEditor(tenant.role);
    let sequence = "9223372036854775807";
    if (before) {
      const decoded = Buffer.from(before, "base64url").toString("utf8");
      if (
        !/^[1-9][0-9]{0,18}$/.test(decoded) ||
        BigInt(decoded) > 9223372036854775807n
      )
        throw new ApplicationError("INVALID_INPUT");
      sequence = decoded;
    }
    const result = await tenant.client.query<{
      workspace_id: string;
      sequence: string;
      id: string;
      actor_id: string;
      action: string;
      target_id: string | null;
      metadata: AuditEvent["metadata"];
      created_at: Date;
      previous_hash: string;
      event_hash: string;
    }>(
      "SELECT * FROM gaia_business.audit_events WHERE workspace_id=$1 AND sequence<$2 ORDER BY sequence DESC LIMIT 51",
      [tenant.workspaceId, sequence]
    );
    const rows = result.rows.slice(0, 50);
    const events = rows.map((row, index) => {
      const event: AuditEvent = {
        workspaceId: row.workspace_id,
        sequence: row.sequence,
        id: row.id,
        actorId: row.actor_id,
        action: row.action,
        targetId: row.target_id,
        metadata: row.metadata,
        createdAt: row.created_at.toISOString(),
        previousHash: row.previous_hash,
      };
      const older = result.rows[index + 1];
      const linked = older
        ? event.previousHash === older.event_hash &&
          BigInt(event.sequence) === BigInt(older.sequence) + 1n
        : event.sequence === "1" && event.previousHash === "0".repeat(64);
      return {
        ...event,
        integrityVerified:
          linked &&
          this.vault.equal(this.vault.hash("audit", event), row.event_hash),
      };
    });
    return {
      items: events,
      nextCursor:
        result.rows.length > 50
          ? Buffer.from(rows.at(-1)!.sequence).toString("base64url")
          : null,
    };
  }
}
