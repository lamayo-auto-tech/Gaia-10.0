import test from "node:test";
import assert from "node:assert/strict";
import { AutomaticCampaigns } from "../../server/src/modules/marketing/automation.js";
import type { Execution, ExecutionPayload, JobRow } from "../../server/src/modules/marketing/execution.js";
import type { Decisions } from "../../server/src/modules/marketing/decisions.js";
import type { Tenant } from "../../server/src/adapters/postgres/transactions.js";

function fixture(count: number, active = true, duplicate = false) {
  const writes: string[] = [];
  const checks: ExecutionPayload[] = [];
  let audits = 0;
  let proposals = 0;
  const tenant = {
    workspaceId: "workspace-a",
    actor: { userId: "owner", sessionId: null },
    role: "owner",
    client: {
      async query(sql: string) {
        if (sql.startsWith("SELECT 1")) return { rowCount: duplicate ? 1 : 0 };
        if (sql.startsWith("SELECT count")) return { rows: [{ n: count }] };
        if (sql.startsWith("INSERT")) {
          writes.push(sql);
          return { rowCount: 1 };
        }
        throw new Error("Unexpected query");
      },
    },
  } as unknown as Tenant;
  const execution = {
    auth: { actorActive: async () => active },
    check: async (_t: Tenant, _id: string, payload: ExecutionPayload) => { checks.push(payload); },
    plans: { workspaces: { audit: { append: async () => { audits++; } } } },
  } as unknown as Execution;
  const decisions = { propose: async () => { proposals++; } } as unknown as Decisions;
  return { automatic: new AutomaticCampaigns(execution, decisions), tenant,
    writes, checks, audits: () => audits, proposals: () => proposals };
}

const payload = () => ({ action: "sync_metrics", policyVersion: 1 } as ExecutionPayload);

test("automatic queue enforces the same 50-job cap as manual publication", async () => {
  for (const count of [50, 51]) {
    const f = fixture(count);
    await assert.rejects(f.automatic.enqueue(f.tenant, "plan", payload()), { code: "QUEUE_FULL" });
    assert.equal(f.writes.length, 0);
    assert.equal(f.audits(), 0);
  }
  const f = fixture(49);
  const original = payload();
  const id = await f.automatic.enqueue(f.tenant, "plan", original);
  assert.match(id, /^[a-f0-9-]{36}$/);
  assert.equal(f.writes.length, 1);
  assert.equal(f.audits(), 1);
  assert.equal(f.checks[0]?.automatic, true);
  assert.equal(original.automatic, undefined);
});

test("automatic queue rejects duplicate work and inactive owners", async () => {
  const duplicate = fixture(0, true, true);
  await assert.rejects(duplicate.automatic.enqueue(duplicate.tenant, "plan", payload()), { code: "CONFLICT" });
  assert.equal(duplicate.writes.length, 0);
  const inactive = fixture(0, false);
  await assert.rejects(inactive.automatic.enqueue(inactive.tenant, "plan", payload()), { code: "UNAUTHENTICATED" });
  assert.equal(inactive.checks.length, 0);
  assert.equal(inactive.writes.length, 0);
});

test("disabled owner cannot trigger AI after automatic metric synchronization", async () => {
  const f = fixture(0, false);
  const job = {
    operation: "sync_metrics", payload: { automatic: true },
    actor_id: "owner", workspace_id: "workspace-a", plan_id: "plan",
  } as JobRow;
  await assert.rejects(f.automatic.completed(job), { code: "UNAUTHENTICATED" });
  assert.equal(f.proposals(), 0);
  assert.equal(f.writes.length, 0);
});
