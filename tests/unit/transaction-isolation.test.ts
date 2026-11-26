import test from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import { transaction } from "../../server/src/adapters/postgres/transactions.js";
import { ApplicationError } from "../../server/src/domain/errors.js";

function fixture(failures: string[] = [], waitingCount = 0) {
  const queries: string[] = [];
  const releases: (Error | undefined)[] = [];
  let connects = 0;
  const client = {
    async query(sql: string) {
      queries.push(sql);
      if (failures.includes(sql)) throw new Error("private database detail");
      return { rows: [], rowCount: 0 };
    },
    release(error?: Error) { releases.push(error); },
  };
  const pool = {
    waitingCount,
    async connect() { connects++; return client; },
  } as unknown as Pool;
  return { pool, queries, releases, connects: () => connects };
}

test("successful transactions commit and return clean connections", async () => {
  const f = fixture();
  const value = await transaction(f.pool, async client => {
    await client.query("SELECT 1");
    return 7;
  });
  assert.equal(value, 7);
  assert.deepEqual(f.queries, ["BEGIN", "SELECT 1", "COMMIT"]);
  assert.deepEqual(f.releases, [undefined]);
});

test("confirmed rollback preserves application errors and releases a clean connection", async () => {
  const f = fixture();
  const failure = new ApplicationError("PERMISSION_MISSING");
  await assert.rejects(transaction(f.pool, async () => { throw failure; }),
    error => error === failure);
  assert.deepEqual(f.queries, ["BEGIN", "ROLLBACK"]);
  assert.deepEqual(f.releases, [undefined]);
});

test("failed rollback discards the connection without exposing database details", async () => {
  const f = fixture(["ROLLBACK"]);
  await assert.rejects(transaction(f.pool, async () => {
    throw new ApplicationError("PERMISSION_MISSING");
  }), { code: "PERMISSION_MISSING" });
  assert.deepEqual(f.queries, ["BEGIN", "ROLLBACK"]);
  assert.equal(f.releases.length, 1);
  assert.equal(f.releases[0]?.message, "TRANSACTION_ROLLBACK_FAILED");
});

test("commit failure with unconfirmed rollback discards the connection", async () => {
  const f = fixture(["COMMIT", "ROLLBACK"]);
  await assert.rejects(transaction(f.pool, async () => 7), { code: "DEPENDENCY_UNAVAILABLE" });
  assert.deepEqual(f.queries, ["BEGIN", "COMMIT", "ROLLBACK"]);
  assert.equal(f.releases[0]?.message, "TRANSACTION_ROLLBACK_FAILED");
});

test("failed BEGIN never executes the operation and discards on failed rollback", async () => {
  const f = fixture(["BEGIN", "ROLLBACK"]);
  let ran = false;
  await assert.rejects(transaction(f.pool, async () => { ran = true; }), { code: "DEPENDENCY_UNAVAILABLE" });
  assert.equal(ran, false);
  assert.deepEqual(f.queries, ["BEGIN", "ROLLBACK"]);
  assert.equal(f.releases[0]?.message, "TRANSACTION_ROLLBACK_FAILED");
});

test("saturated pool rejects without acquiring a connection", async () => {
  const f = fixture([], 128);
  await assert.rejects(transaction(f.pool, async () => 7), { code: "QUEUE_FULL" });
  assert.equal(f.connects(), 0);
  assert.deepEqual(f.releases, []);
});
