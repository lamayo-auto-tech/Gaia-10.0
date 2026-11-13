import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { commercialFixture } from "./commercial-fixture.mjs";
import {
  fixture as microsoftFixture,
  accountId,
  customerId,
  secret,
  input,
} from "./microsoft-publisher-fixture.mjs";
import { csvZip } from "./report-fixture.mjs";
import { NativeExecution } from "../../server/dist/modules/marketing/native-execution.js";
import { Vault } from "../../server/dist/adapters/security/vault.js";
import { conforms } from "../../server/dist/http/contracts.js";

async function fixture() {
  const protocol = microsoftFixture();
  let submits = 0,
    polls = 0,
    downloads = 0,
    mode = "pending",
    beforeSubmit;
  const ticket = 'report :/?"native';
  const f = await commercialFixture(async (url, init) => {
    const u = new URL(url);
    if (u.hostname === "reports.vendor.com") {
      downloads++;
      assert.equal(init.method, "GET");
      assert.equal(new Headers(init.headers).has("Authorization"), false);
      assert.equal(new Headers(init.headers).has("DeveloperToken"), false);
      const campaign = [...protocol.stores.get("Campaigns").keys()][0];
      return new Response(
        csvZip(
          `AccountId,CampaignId,CurrencyCode,Impressions,Clicks,Spend\r\n${accountId},${campaign},USD,9007199254740993,23,12.345678\r\n`
        )
      );
    }
    if (u.hostname === "reporting.api.bingads.microsoft.com") {
      assert.equal(
        new Headers(init.headers).get("Authorization"),
        "Bearer " + secret.accessToken
      );
      assert.equal(new Headers(init.headers).get("CustomerId"), customerId);
      assert.equal(
        new Headers(init.headers).get("CustomerAccountId"),
        accountId
      );
      const body = JSON.parse(init.body);
      if (u.pathname.endsWith("/Submit")) {
        submits++;
        assert.equal(
          body.ReportRequest.Type,
          "CampaignPerformanceReportRequest"
        );
        assert.equal(body.ReportRequest.ReturnOnlyCompleteData, true);
        assert.equal(body.ReportRequest.ExcludeReportHeader, true);
        assert.equal(body.ReportRequest.FormatVersion, "2.0");
        assert.deepEqual(body.ReportRequest.Scope, {
          Campaigns: [
            {
              AccountId: accountId,
              CampaignId: [...protocol.stores.get("Campaigns").keys()][0],
            },
          ],
        });
        if (beforeSubmit) await beforeSubmit();
        if (mode === "unknown_submit")
          throw new Error("controlled lost report response");
        return Response.json({ ReportRequestId: ticket });
      }
      polls++;
      assert.deepEqual(body, { ReportRequestId: ticket });
      if (mode === "read_failure")
        return Response.json({ error: "temporary" }, { status: 503 });
      if (mode === "empty")
        return Response.json({
          ReportRequestStatus: { Status: "Success", ReportDownloadUrl: null },
        });
      if (mode === "failed")
        return Response.json({
          ReportRequestStatus: { Status: "Error", ReportDownloadUrl: null },
        });
      return Response.json({
        ReportRequestStatus: {
          Status: mode === "pending" ? "Pending" : "Success",
          ReportDownloadUrl:
            mode === "pending"
              ? null
              : "https://reports.vendor.com/report.zip?X-Signature=controlled-test-signature",
        },
      });
    }
    return protocol.transport(url, init);
  });
  const run = fn => f.product.store.run(f.actor, f.workspace, "owner", fn);
  const integration = await run(t =>
    f.product.connections.save(
      t,
      {
        provider: "microsoft_ads",
        label: "Native report fixture",
        accountId,
        accessToken: secret.accessToken,
        developerToken: secret.developerToken,
      },
      randomUUID()
    )
  );
  await f.admin.query(
    "UPDATE gaia_business.integrations SET status='connected',accounts=$3 WHERE workspace_id=$1 AND id=$2",
    [
      f.workspace,
      integration.id,
      JSON.stringify([
        {
          id: accountId,
          name: "Verified Microsoft fixture",
          currency: "USD",
          timeZone: "PacificTimeUSCanadaTijuana",
        },
      ]),
    ]
  );
  const { canManageGlobal, globalKillSwitch, ...policy } = await run(t =>
    f.product.policies.get(t)
  );
  void canManageGlobal;
  void globalKillSwitch;
  await run(t =>
    f.product.policies.update(
      t,
      {
        ...policy,
        currency: "USD",
        killSwitch: false,
        workspaceDailyCapMinor: "100000",
        campaignDailyCapMinor: "10000",
        accountDailyCaps: [
          {
            provider: "microsoft_ads",
            accountId,
            currency: "USD",
            dailyCapMinor: "100000",
          },
        ],
      },
      randomUUID()
    )
  );
  await run(t => f.product.policies.globalSwitch(t, false, randomUUID()));
  const d = await run(t =>
    f.product.nativeExecution.create(
      t,
      { integrationId: integration.id, draft: input() },
      randomUUID()
    )
  );
  const destination = () =>
    run(async t => {
      const all = await f.product.nativeExecution.list(t);
      return all.items.find(row => row.id === d.id);
    });
  const queue = async (action = "sync_metrics", overrides = {}) => {
    const current = await destination();
    const r = await f.product.nativeExecution.review(
      f.actor,
      f.workspace,
      d.id,
      {
        version: current.version,
        action,
        budgetMinor: null,
        from: action === "sync_metrics" ? "2026-01-01" : null,
        to: action === "sync_metrics" ? "2026-01-02" : null,
        ...overrides,
      }
    );
    return run(t =>
      f.product.nativeExecution.approve(
        t,
        d.id,
        { approvalId: r.approvalId, confirmation: r.confirmation },
        randomUUID()
      )
    );
  };
  const publish = await queue("publish");
  await f.product.nativeExecution.tick();
  assert.equal(
    (await run(t => f.product.nativeExecution.job(t, publish.id))).state,
    "complete"
  );
  const job = id => run(t => f.product.nativeExecution.job(t, id));
  const ready = id =>
    f.admin.query(
      "UPDATE gaia_business.native_jobs SET available_at=clock_timestamp()-interval '1 second' WHERE id=$1",
      [id]
    );
  return {
    ...f,
    run,
    integration,
    destination,
    queue,
    job,
    ready,
    counts: () => ({ submits, polls, downloads }),
    mode: value => {
      mode = value;
    },
    onSubmit: fn => {
      beforeSubmit = fn;
    },
  };
}

test(
  "native Microsoft reporting persists its ticket, resumes read polling beyond approval expiry and commits exact scoped UTC metrics",
  { timeout: 120000 },
  async () => {
    const f = await fixture();
    try {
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
