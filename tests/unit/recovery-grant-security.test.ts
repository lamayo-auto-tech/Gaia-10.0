import test from "node:test";
import assert from "node:assert/strict";
import { Recovery, type NativeRecovery } from "../../server/src/modules/auth/recovery.js";
import type { Actor, Tenant } from "../../server/src/adapters/postgres/transactions.js";
import type { Authentication } from "../../server/src/modules/auth/application.js";
import type { Workspaces } from "../../server/src/modules/workspaces/application.js";

const actor: Actor = { userId: "owner", sessionId: "session" };
const workspace = "workspace-a";

function fixture() {
  let hold: Promise<void> | undefined;
  let allowed = true;
  let restart = false;
  const auth = { verifyCurrentPassword: async () => {} } as unknown as Authentication;
  const tenant = { client: { query: async () => ({ rows: [{ allowed }] }) } } as unknown as Tenant;
  const workspaces = {
    store: {
      run: async (_actor: Actor, _workspace: string, _role: string, run: (t: Tenant) => Promise<unknown>) => {
        const gate = hold;
        hold = undefined;
        if (gate) await gate;
        return run(tenant);
      },
    },
    audit: { append: async () => {} },
  } as unknown as Workspaces;
  const native = { get needsRestart() { return restart; } } as NativeRecovery;
  return {
    recovery: new Recovery(auth, workspaces, native),
    pauseNextCheck() {
      let release!: () => void;
      hold = new Promise<void>(resolve => { release = resolve; });
      return release;
    },
    deny() { allowed = false; },
    requireRestart() { restart = true; },
  };
}

test("backup grants cannot be replayed after a concurrent request releases its lock", async () => {
  const f = fixture();
  const { grant } = await f.recovery.authorize(actor, workspace, "fixture", "export");
  const unblock = f.pauseNextCheck();
  const pending = f.recovery.acquire(actor, workspace, grant, "export");
  const rejection = assert.rejects(pending, { code: "APPROVAL_EXPIRED" });
  try {
    const release = await f.recovery.acquire(actor, workspace, grant, "export");
    release();
  } finally {
    unblock();
  }
  await rejection;
  await assert.rejects(f.recovery.acquire(actor, workspace, grant, "export"), { code: "APPROVAL_EXPIRED" });
});

test("backup grants are bound to workspace, user, session and operation", async () => {
  const f = fixture();
  const { grant } = await f.recovery.authorize(actor, workspace, "fixture", "restore");
  await assert.rejects(f.recovery.acquire(actor, "workspace-b", grant, "restore"), { code: "APPROVAL_EXPIRED" });
  await assert.rejects(f.recovery.acquire({ ...actor, userId: "other" }, workspace, grant, "restore"), { code: "APPROVAL_EXPIRED" });
  await assert.rejects(f.recovery.acquire({ ...actor, sessionId: "other" }, workspace, grant, "restore"), { code: "APPROVAL_EXPIRED" });
  await assert.rejects(f.recovery.acquire(actor, workspace, grant, "export"), { code: "APPROVAL_EXPIRED" });
  const release = await f.recovery.acquire(actor, workspace, grant, "restore");
  release();
  await assert.rejects(f.recovery.acquire(actor, workspace, grant, "restore"), { code: "APPROVAL_EXPIRED" });
});

test("backup authorization checks current permissions and restart state before acquisition", async () => {
  const f = fixture();
  const { grant } = await f.recovery.authorize(actor, workspace, "fixture", "restore");
  f.deny();
  await assert.rejects(f.recovery.acquire(actor, workspace, grant, "restore"), { code: "PERMISSION_MISSING" });
  const g = fixture();
  const issued = await g.recovery.authorize(actor, workspace, "fixture", "restore");
  const unblock = g.pauseNextCheck();
  const pending = g.recovery.acquire(actor, workspace, issued.grant, "restore");
  const rejection = assert.rejects(pending, { code: "QUEUE_FULL" });
  g.requireRestart();
  unblock();
  await rejection;
});

test("backup grants expiring during the permission check cannot be acquired", async () => {
  const f = fixture();
  const originalNow = Date.now;
  let now = originalNow();
  Date.now = () => now;
  try {
    const { grant } = await f.recovery.authorize(actor, workspace, "fixture", "export");
    const unblock = f.pauseNextCheck();
    const pending = f.recovery.acquire(actor, workspace, grant, "export");
    const rejection = assert.rejects(pending, { code: "APPROVAL_EXPIRED" });
    now += 5 * 60_000;
    unblock();
    await rejection;
  } finally {
    Date.now = originalNow;
  }
});
