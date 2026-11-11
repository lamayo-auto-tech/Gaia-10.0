import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import { reconstructionBlueprint } from "./reconstruction-fixture.mjs";

test("cancellation stops only unclaimed work, is idempotent and never releases an uncertain write", async () => {
  let externalCalls = 0;
  const f = await commercialFixture(() => {
    externalCalls++;
    throw new Error("No external calls allowed");
  });
  const run = operation =>
    f.product.store.run(f.actor, f.workspace, "editor", operation);
  try {
    const blueprint = reconstructionBlueprint();
    const plan = await run(t =>
      f.product.plans.create(t, blueprint, randomUUID())
    );
    async function insert(state = "queued", attempts = 0) {
      const id = randomUUID();
      await f.admin.query(
        "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,session_id,operation,state,attempts,payload) VALUES($1,$2,$3,$4,$5,'resume',$6,$7,$8)",
        [
          f.workspace,
          id,
          plan.id,
          f.actor.userId,
          f.actor.sessionId,
          state,
          attempts,
          { blueprint, targets: [] },
        ]
      );
      return id;
    }
    const id = await insert(),
      key = randomUUID();
    const cancelled = await run(t => f.product.execution.cancel(t, id, key));
    assert.equal(cancelled.state, "cancelled");
    assert.deepEqual(
      await run(t => f.product.execution.cancel(t, id, key)),
      cancelled
    );
    assert.equal(
      (
        await f.product.execution.authPool.query(
          "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
        )
      ).rows.length,
      0
    );
    for (const state of ["running", "uncertain", "complete", "failed"]) {
      const started = await insert(state, 1);
      await assert.rejects(
        run(t => f.product.execution.cancel(t, started, randomUUID())),
        { code: "JOB_ALREADY_STARTED" }
      );
      assert.equal(
        (await run(t => f.product.execution.job(t, started))).state,
        state
      );
    }
    const foreign = randomUUID();
    await assert.rejects(
      run(t => f.product.execution.cancel(t, foreign, randomUUID())),
      { code: "NOT_FOUND" }
    );
    // A sending step prevents cancellation even if a corrupted/legacy job says queued.
    const sent = await insert();
    await f.admin.query(
      "INSERT INTO gaia_business.marketing_steps(workspace_id,job_id,key,label,state,request_hash) VALUES($1,$2,'fixture','Fixture','sending',$3)",
      [f.workspace, sent, "a".repeat(64)]
    );
    await assert.rejects(
      run(t => f.product.execution.cancel(t, sent, randomUUID())),
      { code: "JOB_ALREADY_STARTED" }
    );
    await f.admin.query(
      "UPDATE gaia_business.marketing_jobs SET state='uncertain' WHERE workspace_id=$1 AND id=$2",
      [f.workspace, sent]
    );
    const race = await insert();
    const [cancel, claim] = await Promise.allSettled([
      run(t => f.product.execution.cancel(t, race, randomUUID())),
      f.product.execution.authPool.query(
        "SELECT * FROM gaia_business.claim_marketing_jobs(1)"
      ),
    ]);
    assert.equal(claim.status, "fulfilled");
    const claimed = claim.value.rows.some(j => j.id === race);
    if (claimed) {
      assert.equal(cancel.status, "rejected");
      assert.equal(cancel.reason.code, "JOB_ALREADY_STARTED");
    } else {
      assert.equal(cancel.status, "fulfilled");
      assert.equal(cancel.value.state, "cancelled");
    }
    assert.equal(externalCalls, 0);
  } finally {
    await f.close();
  }
});
