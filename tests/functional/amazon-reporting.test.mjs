import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import { fixture } from "./amazon-reporting-fixture.mjs";
import { input, secret } from "./amazon-publisher-fixture.mjs";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import {
  requestAmazonReport,
  collectAmazonReport,
} from "../../server/dist/adapters/providers/amazon-reporting.js";

test(
  "Amazon native reporting uses the regional profile, durable generation and GZIP download; preserves exact account-currency spend and profile timezone",
  { timeout: 120000 },
  async () => {
    const f = await fixture();
    try {
      const j = await f.queue();
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(j.id)).state, "queued");
      assert.equal((await f.job(j.id)).reportRequested, true);
      f.mode("complete");
      await f.ready(j.id);
      await f.product.nativeExecution.tick();
      assert.equal((await f.job(j.id)).state, "complete");
      assert.deepEqual(f.counts(), { creates: 1, polls: 2, downloads: 1 });
      const row = (
        await f.admin.query(
          "SELECT observation FROM gaia_business.native_observations WHERE job_id=$1 AND kind='metrics'",
          [j.id]
        )
      ).rows[0].observation;
      assert.equal(row.impressions, "9007199254740995");
      assert.equal(row.clicks, "4");
      assert.equal(row.costMicros, "12350000");
      assert.equal(row.timeZone, "Europe/Berlin");
      assert.equal(row.complete, false);
      assert.equal(row.unavailableFields, undefined);
      const journal = (
        await f.admin.query(
          "SELECT intent,receipt FROM gaia_business.native_steps WHERE job_id=$1",
          [j.id]
        )
      ).rows;
      const text = JSON.stringify(journal);
      assert.equal(text.includes("X-Amz-Signature"), false);
      assert.equal(text.includes(secret.accessToken), false);
    } finally {
      await f.close();
    }
  }
);
test("Amazon reports reject foreign metadata, expired URLs, duplicate rows, invalid numbers and decompression overflow", async () => {
  const draft = { ...input(), dailyBudgetMinor: "1029" },
    publication = { campaignId: "100", resources: [] },
    ticket = { externalId: randomUUID(), kind: "report", parentId: "100" },
    from = "2026-11-01",
    to = "2026-11-02";
  const headers = {
    "Content-Type": "application/vnd.createasyncreportrequest.v3+json",
  };
  const base = {
    reportId: ticket.externalId,
    startDate: from,
    endDate: to,
    configuration: {
      adProduct: "SPONSORED_PRODUCTS",
      reportTypeId: "spCampaigns",
      timeUnit: "DAILY",
      format: "GZIP_JSON",
      columns: [
        "campaignId",
        "impressions",
        "clicks",
        "cost",
        "campaignBudgetCurrencyCode",
        "date",
      ],
      groupBy: ["campaign"],
      filters: null,
    },
    status: "COMPLETED",
    failureReason: null,
    url: "https://reports.vendor.com/x",
    urlExpiresAt: new Date(Date.now() + 300000).toISOString(),
  };
  const good =
    '[{"campaignId":100,"campaignBudgetCurrencyCode":"EUR","date":"2026-11-01","impressions":1,"clicks":1,"cost":1}]';
  for (const mutate of [
    r => (r.reportId = "foreign"),
    r => (r.startDate = "2020-01-01"),
    r => (r.configuration.adProduct = "SPONSORED_BRANDS"),
    r =>
      (r.configuration.filters = [
        { field: "campaignId", values: ["foreign"] },
      ]),
    r => (r.urlExpiresAt = "2020-01-01"),
  ]) {
    const metadata = structuredClone(base);
    mutate(metadata);
    const data = gzipSync(Buffer.from(good));
    let downloads = 0;
    const gateway = new ProviderGateway(async url => {
      if (url.includes("reports.vendor")) {
        downloads++;
        return new Response(data);
      }
      return Response.json({ ...metadata, fileSize: data.length });
    });
    await assert.rejects(
      collectAmazonReport(
        gateway,
        "https://advertising-api-eu.amazon.com",
        headers,
        draft,
        publication,
        ticket,
        from,
        to,
        {
          id: draft.accountId,
          currency: draft.currency,
          timeZone: "Europe/Berlin",
        }
      )
    );
    assert.equal(downloads, 0);
  }
  for (const source of [
    good.slice(0, -1) + "," + good.slice(1),
    good.replace('"impressions":1', '"impressions":1e3'),
    "not json",
    " ".repeat(33 * 1024 * 1024),
  ]) {
    const data = gzipSync(Buffer.from(source)),
      gateway = new ProviderGateway(async url =>
        url.includes("reports.vendor")
          ? new Response(data)
          : Response.json({ ...base, fileSize: data.length })
      );
    await assert.rejects(
      collectAmazonReport(
        gateway,
        "https://advertising-api-eu.amazon.com",
        headers,
        draft,
        publication,
        ticket,
        from,
        to,
        {
          id: draft.accountId,
          currency: draft.currency,
          timeZone: "Europe/Berlin",
        }
      )
    );
  }
  let writes = 0;
  const gateway = new ProviderGateway(async () => {
    writes++;
    throw new Error("lost ACK");
  });
  await assert.rejects(
    requestAmazonReport(
      gateway,
      "https://advertising-api-eu.amazon.com",
      headers,
      draft,
      publication,
      from,
      to,
      async (_intent, send) => send()
    )
  );
  assert.equal(writes, 1);
});
