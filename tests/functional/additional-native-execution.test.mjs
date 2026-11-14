import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { additionalExecutionFixture } from "./additional-native-execution-fixture.mjs";
import { conforms } from "../../server/dist/http/contracts.js";
for (const provider of [
  "spotify_ads",
  "linkedin_ads",
  "snapchat_ads",
  "tiktok_ads",
])
  test(
    provider +
      " real PostgreSQL worker binds approval, avoids duplicate jobs, publishes paused, controls canonical budgets and commits scoped metrics",
    { timeout: 120000 },
    async () => {
      const f = await additionalExecutionFixture(provider);
      try {
        const q = await f.queue();
        const duplicate = await f.run(t =>
          f.product.nativeExecution.approve(t, f.destination.id, q.body, q.key)
        );
        assert.equal(duplicate.id, q.job.id);
        await f.product.nativeExecution.tick();
        let job = await f.job(q.job.id);
        assert.equal(job.state, "complete", JSON.stringify(job));
        assert(conforms("NativeJob", job));
        assert.equal((await f.current()).configuration, "paused");
        const calls = f.protocol.calls.length;
        await f.product.nativeExecution.tick();
        assert.equal(f.protocol.calls.length, calls);
        const changed = await f.queue("change_budget", { budgetMinor: "7001" });
        await f.product.nativeExecution.tick();
        assert.equal((await f.job(changed.job.id)).state, "complete");
        assert.equal((await f.current()).nominal_minor, "7001");
        const reserve = (
          await f.admin.query(
            "SELECT amount::text FROM gaia_business.native_exposure WHERE plan_id=$1",
            [f.destination.id]
          )
        ).rows[0]?.amount;
        assert.equal(
          reserve,
          "0",
          "a confirmed paused hierarchy has no active exposure"
        );
        if (provider === "linkedin_ads")
          assert.equal((await f.current()).reserved_budget_minor, "10502");
        const resume = await f.queue("resume");
        await f.product.nativeExecution.tick();
        assert.equal((await f.job(resume.job.id)).state, "complete");
        assert.equal((await f.current()).configuration, "active");
        const pause = await f.queue("pause");
        await f.product.nativeExecution.tick();
        assert.equal((await f.job(pause.job.id)).state, "complete");
        assert.equal((await f.current()).configuration, "paused");
        const report = await f.queue("sync_metrics");
        await f.product.nativeExecution.tick();
        assert.equal((await f.job(report.job.id)).state, "complete");
        const row = (
          await f.admin.query(
            "SELECT observation,context FROM gaia_business.native_observations WHERE job_id=$1 AND kind='metrics'",
            [report.job.id]
          )
        ).rows[0];
        assert.equal(row.observation.impressions, "9007199254740993");
        assert.equal(row.observation.costMicros, "17482913");
        assert.equal(row.context.account.id, f.protocol.input.accountId);
        assert.equal(
          JSON.stringify(await f.job(q.job.id)).includes(
            f.protocol.secret.accessToken
          ),
          false
        );
        const kind =
          provider === "spotify_ads"
            ? "assets"
            : provider === "linkedin_ads"
              ? "posts"
              : provider === "snapchat_ads"
                ? "creatives"
                : "videos";
        const body = {
          integrationId: f.integration.id,
          accountId: f.protocol.input.accountId,
          format: f.protocol.input.format,
          kind,
          query:
            provider === "linkedin_ads"
              ? f.protocol.input.configuration.organizationUrn
              : null,
        };
        const resources = await f.product.nativeExecution.resources(
          f.actor,
          f.workspace,
          body
        );
        assert(conforms("NativeResourceList", resources));
        assert(resources.items.length > 0);
        assert(!JSON.stringify(resources).includes("signed="));
        assert(!JSON.stringify(resources).includes("controlled-"));
        await assert.rejects(
          f.product.nativeExecution.resources(f.actor, f.workspace, {
            ...body,
            accountId: provider === "linkedin_ads" ? "999999" : randomUUID(),
          }),
          { code: "RESOURCE_NOT_VERIFIED" }
        );
        const queued = await f.queue("sync_metrics");
        await f.admin.query(
          "UPDATE gaia_business.integrations SET version=version+1 WHERE id=$1",
          [f.integration.id]
        );
        const before = f.protocol.calls.length;
        await f.product.nativeExecution.tick();
        assert.equal((await f.job(queued.job.id)).state, "failed");
        assert.equal(f.protocol.calls.length, before);
      } finally {
        await f.close();
      }
    }
  );
test(
  "new native publication preserves uncertain intents and known receipts without resending after response loss or cancelled client retries",
  { timeout: 120000 },
  async () => {
    const f = await additionalExecutionFixture("spotify_ads");
    try {
      const q = await f.queue();
      f.protocol.setMode("lost_write");
      await f.product.nativeExecution.tick();
      const j = await f.job(q.job.id);
      assert.equal(j.state, "uncertain");
      assert.equal(j.steps.length, 1);
      assert.equal(j.steps[0].receipt, null);
      const before = f.protocol.calls.length;
      await f.product.nativeExecution.tick();
      assert.equal(f.protocol.calls.length, before);
      await assert.rejects(f.queue(), { code: "ACTION_NOT_ALLOWED" });
      assert.equal(f.protocol.stores.campaigns.size, 1);
      assert.equal(f.protocol.stores.ads.size, 0);
    } finally {
      await f.close();
    }
  }
);

test(
  "LinkedIn account limits enforce the documented 150 percent allowance even when nominal daily budget fits",
  { timeout: 120000 },
  async () => {
    const f = await additionalExecutionFixture("linkedin_ads");
    try {
      const { canManageGlobal, globalKillSwitch, ...policy } = await f.run(t =>
        f.product.policies.get(t)
      );
      void canManageGlobal;
      void globalKillSwitch;
      await f.run(t =>
        f.product.policies.update(
          t,
          {
            ...policy,
            accountDailyCaps: [
              {
                provider: "linkedin_ads",
                accountId: f.protocol.input.accountId,
                currency: "USD",
                dailyCapMinor: "3000",
              },
            ],
          },
          randomUUID()
        )
      );
      await assert.rejects(f.queue(), { code: "POLICY_BLOCKED" });
      assert.equal(f.protocol.stores.adCampaignGroups.size, 0);
      assert.equal(f.protocol.calls.filter(c => c.method === "POST").length, 0);
    } finally {
      await f.close();
    }
  }
);
