import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "./native-reporting-fixture.mjs";
import { secret } from "./microsoft-publisher-fixture.mjs";
import { NativeExecution } from "../../server/dist/modules/marketing/native-execution.js";
import { Vault } from "../../server/dist/adapters/security/vault.js";
import { conforms } from "../../server/dist/http/contracts.js";

test(
  "native Microsoft reporting persists its ticket, resumes read polling beyond approval expiry and commits exact scoped UTC metrics",
  { timeout: 120000 },
  async () => {
    const f = await fixture();
    try {
      const beforeCatalog = f.providerCalls();
      const today = new Date().toISOString().slice(0, 10);
      await assert.rejects(
        f.queue("sync_metrics", { from: today, to: today }),
        { code: "INVALID_INPUT" }
      );
      assert.equal(
        f.providerCalls(),
        beforeCatalog,
        "invalid report windows must not reach the provider"
      );
      const catalog = await f.run(t => f.product.registry.list(t));
      const ms = catalog.items.find(p => p.id === "microsoft_ads");
      assert.ok(
        ms.nativeFormats.some(
          f =>
            f.format === "search_rsa" && f.operations.includes("sync_metrics")
        )
      );
      assert.equal(
        ms.capabilities.find(c => c.operation === "create_paused")
          .implementation,
        "not_implemented",
        "native support must not enable legacy writes"
      );
      assert.equal(
        f.providerCalls(),
        beforeCatalog,
        "catalog never calls a provider"
      );
      const j = await f.queue();
      await f.product.nativeExecution.tick();
      let state = await f.job(j.id);
      assert.equal(state.state, "queued");
      assert.equal(state.reportRequested, true);
      assert.ok(state.nextAttemptAt);
      assert.ok(conforms("NativeJob", state));
      assert.equal(state.steps[0].receipt.kind, "report");
      assert.deepEqual(f.counts(), { submits: 1, polls: 1, downloads: 0 });
      assert.equal(JSON.stringify(state.steps).includes("Signature"), false);
      assert.equal(
        JSON.stringify(state.steps).includes(secret.accessToken),
        false
      );
      await f.product.nativeExecution.tick();
      assert.equal(f.counts().polls, 1, "not polled before available_at");
      // A fresh executor has no in-memory ticket. The only reusable ID is the durable receipt.
      const restarted = new NativeExecution(
        f.product.workspaces,
        f.product.store,
        f.product.connections,
        f.product.auth,
        f.product.policies,
        new Vault(f.security),
        f.product.nativeExecution.authPool
      );
      await f.admin.query(
        "UPDATE gaia_business.native_jobs SET payload=jsonb_set(payload,'{expiresAt}',to_jsonb((clock_timestamp()-interval '1 minute')::text)),state='running',lease_token=$2,lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",
        [j.id, randomUUID()]
      );
      await restarted.tick();
      assert.equal((await f.job(j.id)).state, "queued");
      await f.ready(j.id);
      f.mode("complete");
      await restarted.tick();
      state = await f.job(j.id);
      assert.equal(state.state, "complete");
      assert.deepEqual(f.counts(), { submits: 1, polls: 2, downloads: 1 });
      const observations = (
        await f.admin.query(
          "SELECT observation,context FROM gaia_business.native_observations WHERE job_id=$1 AND kind='metrics'",
          [j.id]
        )
      ).rows;
      assert.equal(observations.length, 1);
      const m = observations[0].observation;
      assert.equal(m.impressions, "9007199254740993");
      assert.equal(m.costMicros, "12345678");
      assert.equal(m.currency, "USD");
      assert.equal(m.timeZone, "UTC");
      assert.equal(m.complete, true);
      assert.ok(observations[0].context.reportId);
    } finally {
      await f.close();
    }
  }
);
test(
  "known pending reports permit cancellation and financial pause, while unknown submissions never repeat",
  { timeout: 120000 },
  async () => {
    const f = await fixture();
    try {
      const report = await f.queue();
      await f.product.nativeExecution.tick();
      const pause = await f.queue("pause");
      await f.product.nativeExecution.tick();
      assert.equal(
        (await f.job(pause.id)).state,
        "complete",
        "a report does not occupy the financial job slot"
      );
      await f.run(t =>
        f.product.nativeExecution.cancel(t, report.id, randomUUID())
      );
      assert.equal((await f.job(report.id)).state, "cancelled");
      assert.equal((await f.job(report.id)).code, null);
      f.mode("unknown_submit");
      const unknown = await f.queue();
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(unknown.id)).state, "uncertain");
      const before = f.counts().submits;
      await f.product.nativeExecution.tick();
      assert.equal(f.counts().submits, before);
      await f.run(t =>
        f.product.nativeExecution.cancel(t, unknown.id, randomUUID())
      );
      assert.equal((await f.job(unknown.id)).state, "cancelled");
      f.mode("pending");
      const explicit = await f.queue();
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(explicit.id)).state, "queued");
      assert.equal(f.counts().submits, before + 1);
    } finally {
      await f.close();
    }
  }
);
test(
  "report read failures retry only the ticket, empty success is explicit, and revocation/rotation stops collection",
  { timeout: 120000 },
  async () => {
    const f = await fixture();
    try {
      f.mode("read_failure");
      const j = await f.queue();
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(j.id)).state, "queued");
      assert.equal(f.counts().submits, 1);
      await f.ready(j.id);
      f.mode("rate_limit");
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(j.id)).state, "queued");
      assert.ok(
        Date.parse((await f.job(j.id)).nextAttemptAt) - Date.now() > 590000,
        "honor Retry-After for the existing ticket"
      );
      assert.equal(f.counts().submits, 1);
      await f.ready(j.id);
      f.mode("empty");
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(j.id)).state, "complete");
      assert.equal(f.counts().submits, 1);
      assert.equal(f.counts().downloads, 0);
      const obs = (
        await f.admin.query(
          "SELECT observation FROM gaia_business.native_observations WHERE job_id=$1 AND kind='metrics'",
          [j.id]
        )
      ).rows[0].observation;
      assert.equal(obs.costMicros, "0");
      assert.equal(obs.complete, true);
      f.mode("pending");
      const rotated = await f.queue();
      await f.product.nativeExecution.tick();
      const before = f.counts();
      await f.admin.query(
        "UPDATE gaia_business.integrations SET version=version+1 WHERE id=$1",
        [f.integration.id]
      );
      await f.ready(rotated.id);
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(rotated.id)).state, "failed");
      assert.deepEqual(f.counts(), before);
    } finally {
      await f.close();
    }
  }
);

test("terminal Microsoft report errors fail the collection without submitting another report or inventing zero", async () => {
  const f = await fixture();
  try {
    f.mode("failed");
    const j = await f.queue();
    await f.product.nativeExecution.tick();
    assert.equal((await f.job(j.id)).state, "failed");
    assert.equal((await f.job(j.id)).code, "PROVIDER_REJECTED");
    await f.product.nativeExecution.tick();
    assert.equal(f.counts().submits, 1);
    assert.equal(
      (
        await f.admin.query(
          "SELECT count(*)::int n FROM gaia_business.native_observations WHERE job_id=$1 AND kind='metrics'",
          [j.id]
        )
      ).rows[0].n,
      0
    );
  } finally {
    await f.close();
  }
});

test(
  "a known report ticket survives an adapter request implementation change without any replacement submission",
  { timeout: 120000 },
  async () => {
    const f = await fixture();
    try {
      const j = await f.queue();
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(j.id)).state, "queued");
      const publisher = f.product.nativeExecution.registry.get(
        "microsoft_ads",
        "search_rsa"
      );
      publisher.requestReport = async () => {
        throw new Error("known report must not submit through updated adapter");
      };
      f.mode("complete");
      await f.ready(j.id);
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(j.id)).state, "complete");
      assert.deepEqual(f.counts(), { submits: 1, polls: 2, downloads: 1 });
    } finally {
      await f.close();
    }
  }
);
