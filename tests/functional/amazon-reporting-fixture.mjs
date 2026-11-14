import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import {
  fixture as amazonFixture,
  profileId,
  secret,
  input,
} from "./amazon-publisher-fixture.mjs";
import { commercialFixture } from "./commercial-fixture.mjs";

async function fixture() {
  const protocol = amazonFixture();
  let creates = 0,
    polls = 0,
    downloads = 0,
    mode = "pending",
    configuration;
  const ticket = randomUUID();
  const f = await commercialFixture(async (url, init) => {
    const u = new URL(url);
    const campaign = protocol.store.campaigns[0]?.campaignId;
    const bytes = gzipSync(
      Buffer.from(
        `[{"campaignId":${campaign},"campaignBudgetCurrencyCode":"EUR","date":"2026-11-01","impressions":9007199254740993,"clicks":3,"cost":12.34},{"campaignId":${campaign},"campaignBudgetCurrencyCode":"EUR","date":"2026-11-02","impressions":2,"clicks":1,"cost":0.01},{"campaignId":9223372036854775807,"campaignBudgetCurrencyCode":"EUR","date":"2026-11-01","impressions":999,"clicks":999,"cost":999}]`
      )
    );
    if (
      u.hostname === "offline-report-storage-us-east-1-prod.s3.amazonaws.com"
    ) {
      downloads++;
      assert.equal(new Headers(init.headers).has("Authorization"), false);
      assert.equal(
        new Headers(init.headers).has("Amazon-Advertising-API-ClientId"),
        false
      );
      return new Response(bytes);
    }
    if (u.pathname.startsWith("/reporting/reports")) {
      assert.equal(u.hostname, "advertising-api-eu.amazon.com");
      assert.equal(
        new Headers(init.headers).get("Amazon-Advertising-API-Scope"),
        profileId
      );
      assert.equal(
        new Headers(init.headers).get("Authorization"),
        "Bearer " + secret.accessToken
      );
      assert.equal(
        new Headers(init.headers).get("Content-Type"),
        "application/vnd.createasyncreportrequest.v3+json"
      );
      if (init.method === "POST") {
        creates++;
        configuration = JSON.parse(init.body).configuration;
        return Response.json({ reportId: ticket, status: "PENDING" });
      }
      polls++;
      assert.equal(u.pathname, "/reporting/reports/" + ticket);
      return Response.json({
        reportId: ticket,
        startDate: "2026-11-01",
        endDate: "2026-11-02",
        configuration: { ...configuration, filters: null },
        status: mode === "pending" ? "PENDING" : "COMPLETED",
        failureReason: null,
        fileSize: bytes.length,
        url:
          mode === "pending"
            ? null
            : "https://offline-report-storage-us-east-1-prod.s3.amazonaws.com/report.json.gz?X-Amz-Signature=controlled",
        urlExpiresAt: new Date(Date.now() + 300000).toISOString(),
      });
    }
    return protocol.transport(url, init);
  });
  const run = fn => f.product.store.run(f.actor, f.workspace, "owner", fn);
  const integration = await run(t =>
    f.product.connections.save(
      t,
      {
        provider: "amazon_ads",
        label: "Amazon reporting fixture",
        accountId: profileId,
        accessToken: secret.accessToken,
        clientId: secret.clientId,
        region: "eu",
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
          id: profileId,
          name: "Amazon profile",
          currency: "EUR",
          timeZone: "Europe/Berlin",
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
        currency: "EUR",
        killSwitch: false,
        workspaceDailyCapMinor: "100000",
        campaignDailyCapMinor: "10000",
        accountDailyCaps: [
          {
            provider: "amazon_ads",
            accountId: profileId,
            currency: "EUR",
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
  const queue = async (action = "sync_metrics") => {
    const current = await run(t => f.product.nativeExecution.row(t, d.id));
    const review = await f.product.nativeExecution.review(
      f.actor,
      f.workspace,
      d.id,
      {
        version: current.version,
        action,
        budgetMinor: null,
        from: action === "sync_metrics" ? "2026-11-01" : null,
        to: action === "sync_metrics" ? "2026-11-02" : null,
      }
    );
    return run(t =>
      f.product.nativeExecution.approve(
        t,
        d.id,
        { approvalId: review.approvalId, confirmation: review.confirmation },
        randomUUID()
      )
    );
  };
  const j = await queue("publish");
  await f.product.nativeExecution.tick();
  assert.equal(
    (await run(t => f.product.nativeExecution.job(t, j.id))).state,
    "complete"
  );
  return {
    ...f,
    run,
    queue,
    job: id => run(t => f.product.nativeExecution.job(t, id)),
    ready: id =>
      f.admin.query(
        "UPDATE gaia_business.native_jobs SET available_at=clock_timestamp()-interval '1 second' WHERE id=$1",
        [id]
      ),
    mode: value => {
      mode = value;
    },
    counts: () => ({ creates, polls, downloads }),
  };
}
export { fixture };
