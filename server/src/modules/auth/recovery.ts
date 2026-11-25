import { randomBytes } from "node:crypto";
import type { Actor } from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
import { Authentication } from "./application.js";
import { Workspaces } from "../workspaces/application.js";
export interface NativeRecovery {
  listAutomatic: () => Promise<{
    items: {
      id: string;
      createdAt: string;
      bytes: number;
      restoreVerified: boolean;
    }[];
  }>;
  restoreAutomatic: (
    id: string
  ) => Promise<{ restored: boolean; restartRequired: boolean }>;
  readonly needsRestart: boolean;
  export: (passphrase: string) => Promise<Buffer>;
  restore: (
    bytes: Buffer,
    passphrase: string
  ) => Promise<{ restored: boolean; restartRequired: boolean }>;
}
export class Recovery {
  private readonly grants = new Map<
    string,
    {
      actor: string;
      session: string;
      workspace: string;
      operation: "export" | "restore";
      expires: number;
    }
  >();
  private busy = false;
  constructor(
    private readonly auth: Authentication,
    private readonly workspaces: Workspaces,
    readonly native?: NativeRecovery
  ) {}
  get needsRestart() {
    return this.native?.needsRestart ?? false;
  }
  async automaticCopies(actor: Actor, workspace: string) {
    if (!this.native) throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    await this.workspaces.store.run(actor, workspace, "owner", async t => {
      if (
        !(
          await t.client.query<{ allowed: boolean }>(
            "SELECT gaia_business.can_manage_global() AS allowed"
          )
        ).rows[0]?.allowed
      )
        throw new ApplicationError("PERMISSION_MISSING");
    });
    return this.native.listAutomatic();
  }
  async authorize(
    actor: Actor,
    workspace: string,
    password: string,
    operation: "export" | "restore"
  ) {
    if (!this.native) throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    await this.auth.verifyCurrentPassword(actor, password);
    await this.workspaces.store.run(actor, workspace, "owner", async t => {
      if (
        !(
          await t.client.query<{ allowed: boolean }>(
            "SELECT gaia_business.can_manage_global() AS allowed"
          )
        ).rows[0]?.allowed
      )
        throw new ApplicationError("PERMISSION_MISSING");
      await this.workspaces.audit.append(t, "backup.authorized", null, {
        operation,
      });
    });
    if (!actor.sessionId) throw new ApplicationError("UNAUTHENTICATED");
    for (const [k, g] of this.grants)
      if (g.expires <= Date.now()) this.grants.delete(k);
    if (this.grants.size >= 20) throw new ApplicationError("RATE_LIMITED");
    const grant = randomBytes(32).toString("base64url"),
      expiresAt = new Date(Date.now() + 5 * 60000).toISOString();
    this.grants.set(grant, {
      actor: actor.userId,
      session: actor.sessionId,
      workspace,
      operation,
      expires: Date.parse(expiresAt),
    });
    return { grant, expiresAt };
  }
  async acquire(
    actor: Actor,
    workspace: string,
    grant: string,
    operation: "export" | "restore"
  ) {
    if (!this.native) throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
    if (this.needsRestart || this.busy)
      throw new ApplicationError("QUEUE_FULL");
    const g = this.grants.get(grant);
    if (
      !g ||
      g.expires <= Date.now() ||
      g.actor !== actor.userId ||
      g.session !== actor.sessionId ||
      g.workspace !== workspace ||
      g.operation !== operation
    )
      throw new ApplicationError("APPROVAL_EXPIRED");
    await this.workspaces.store.run(actor, workspace, "owner", async t => {
      if (
        !(
          await t.client.query<{ allowed: boolean }>(
            "SELECT gaia_business.can_manage_global() AS allowed"
          )
        ).rows[0]?.allowed
      )
        throw new ApplicationError("PERMISSION_MISSING");
    });
    // Authorization above yields to other requests. Recheck the exact grant
    // after the await, before taking the lock or consuming it. A completed
    // concurrent operation must not make its already used grant valid again.
    if (this.grants.get(grant) !== g || g.expires <= Date.now())
      throw new ApplicationError("APPROVAL_EXPIRED");
    if (this.needsRestart || this.busy)
      throw new ApplicationError("QUEUE_FULL");
    this.busy = true;
    this.grants.delete(grant);
    let released = false;
    return () => {
      if (!released) {
        released = true;
        this.busy = false;
      }
    };
  }
}
