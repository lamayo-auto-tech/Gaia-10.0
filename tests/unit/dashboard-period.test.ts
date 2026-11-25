import test from "node:test";
import assert from "node:assert/strict";
import { validDashboardPeriod, dashboardPeriodKey } from "../../client/src/features/dashboard-period.js";

test("dashboard period accepts inclusive 1 to 90 calendar days", () => {
  assert.equal(validDashboardPeriod("2026-01-01", "2026-01-01"), true);
  assert.equal(validDashboardPeriod("2026-01-01", "2026-03-31"), true);
  assert.equal(validDashboardPeriod("2026-01-01", "2026-04-01"), false);
  assert.equal(validDashboardPeriod("2024-02-29", "2024-03-01"), true);
});

test("dashboard period rejects empty, reversed and nonexistent calendar dates", () => {
  for (const [from, to] of [
    ["", "2026-01-01"],
    ["2026-01-01", ""],
    ["2026-02-30", "2026-03-02"],
    ["2026-02-29", "2026-03-01"],
    ["2026-01-02", "2026-01-01"],
    ["2026-1-01", "2026-01-02"],
  ] as const) assert.equal(validDashboardPeriod(from, to), false);
});

test("dashboard snapshot keys isolate workspaces and both dates", () => {
  const key = dashboardPeriodKey("workspace-a", "2026-01-01", "2026-01-07");
  assert.equal(key, dashboardPeriodKey("workspace-a", "2026-01-01", "2026-01-07"));
  assert.notEqual(key, dashboardPeriodKey("workspace-b", "2026-01-01", "2026-01-07"));
  assert.notEqual(key, dashboardPeriodKey("workspace-a", "2026-01-02", "2026-01-07"));
  assert.notEqual(key, dashboardPeriodKey("workspace-a", "2026-01-01", "2026-01-08"));
});
