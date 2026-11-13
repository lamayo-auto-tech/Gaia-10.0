import test from "node:test";
import assert from "node:assert/strict";
import {
  reportCsv,
  reportZipCsv,
  reportMicros,
  reportInteger,
  reportWindow,
  reportCrc32,
} from "../../server/dist/adapters/providers/report-formats.js";
import {
  reportUrl,
  publicReportAddress,
  downloadReport,
  REPORT_COMPRESSED_LIMIT,
  trustedProxyReportHost,
} from "../../server/dist/adapters/providers/report-download.js";
import { csvZip } from "./report-fixture.mjs";

test("report parsing preserves exact money/IDs and CSV quoting, BOM, empty data and line endings", () => {
  assert.equal(reportCrc32(Buffer.from("123456789")), 0xcbf43926);
  assert.equal(
    reportMicros("9007199254740993.123456"),
    9007199254740993123456n
  );
  assert.equal(reportMicros("1,234.001"), 1234001000n);
  assert.equal(reportInteger("9,007,199,254,740,993"), 9007199254740993n);
  assert.deepEqual(reportCsv('\ufeff"a","b"\r\n"one, two","a""b"\r\n'), [
    ["a", "b"],
    ["one, two", 'a"b'],
  ]);
  assert.equal(reportZipCsv(csvZip("a,b\r\n1,2\r\n")), "a,b\r\n1,2\r\n");
  for (const v of ["", "1.0000001", "-1", "1e6", "1,00.1", "NaN", "Infinity"])
    assert.throws(() => reportMicros(v));
  for (const v of ["-1", "1.0", "1e3", "1,00", ""])
    assert.throws(() => reportInteger(v));
  for (const v of ['a\n"unterminated', 'a\n"closed"extra', 'a\nb"ad'])
    assert.throws(() => reportCsv(v));
  assert.throws(() => reportWindow("2026-02-30", "2026-03-01"));
  assert.throws(() => reportWindow("2026-01-02", "2026-01-01"));
  assert.throws(() => reportWindow("2020-01-01", "2025-01-01"));
});
test("report ZIP refuses traversal, CRC/length corruption, encryption, multiple entries and excessive expansion", () => {
  for (const name of ["../report.csv", "folder/report.csv", "report.txt"])
    assert.throws(() => reportZipCsv(csvZip("a,b", name)));
  const valid = csvZip("a,b\n1,2");
  for (const mutate of [
    b => (b[14] ^= 1),
    b => b.writeUInt16LE(1, 6),
    b => b.writeUInt16LE(2, b.length - 12),
    b => b.writeUInt32LE(0xffffffff, b.length - 6),
    b => {
      const i = b.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
      b.writeUInt32LE(33 * 1024 * 1024, i + 24);
    },
  ]) {
    const b = Buffer.from(valid);
    mutate(b);
    assert.throws(() => reportZipCsv(b));
  }
  assert.throws(() => reportZipCsv(Buffer.from("not zip")));
});
test("report downloads reject SSRF URLs, private DNS/IP ranges, redirects, credentials and oversized streams", async () => {
  assert.equal(
    trustedProxyReportHost(
      "reports.vendor.com",
      "other.vendor.com, reports.vendor.com"
    ),
    true
  );
  for (const [host, setting] of [
    ["reports.vendor.com", ""],
    ["reports.vendor.com", "*.vendor.com"],
    ["reports.vendor.com.evil.com", "reports.vendor.com"],
    ["reports.vendor.com", "https://reports.vendor.com"],
    ["reports.vendor.com", "reports.vendor.com:443"],
    ["127.0.0.1", "127.0.0.1"],
    ["server.internal", "server.internal"],
  ])
    assert.equal(trustedProxyReportHost(host, setting), false);
  for (const u of [
    "http://reports.vendor.com/x",
    "https://127.0.0.1/x",
    "https://[::1]/x",
    "https://user:password@reports.vendor.com/x",
    "https://reports.vendor.com:444/x",
    "https://localhost/x",
    "https://reports.vendor.com/x#secret",
    "https://2130706433/x",
  ])
    assert.throws(() => reportUrl(u));
  for (const ip of [
    "127.0.0.1",
    "10.0.0.1",
    "100.64.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.0.1",
    "::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "2001:db8::1",
    "2001::1",
    "2001:0000::1",
    "2002:7f00:1::1",
    "3fff::1",
  ])
    assert.equal(publicReportAddress(ip), false, ip);
  assert.equal(publicReportAddress("93.184.216.34"), true);
  assert.equal(publicReportAddress("2606:4700:4700::1111"), true);
  let calls = 0;
  const file = await downloadReport(
    "https://reports.vendor.com/report.zip?signed=fixture",
    async (_url, init) => {
      calls++;
      assert.equal(init.redirect, "error");
      assert.equal(init.credentials, "omit");
      assert.equal(new Headers(init.headers).has("Authorization"), false);
      assert.equal(new Headers(init.headers).has("Cookie"), false);
      return new Response(Buffer.from("bytes"));
    }
  );
  assert.equal(file.toString(), "bytes");
  assert.equal(calls, 1);
  await assert.rejects(
    downloadReport(
      "https://reports.vendor.com/x",
      async () =>
        new Response(null, {
          status: 302,
          headers: { Location: "http://127.0.0.1" },
        })
    )
  );
  await assert.rejects(
    downloadReport(
      "https://reports.vendor.com/x",
      async () => new Response(Buffer.alloc(REPORT_COMPRESSED_LIMIT + 1))
    )
  );
});
