import test from "node:test";
import assert from "node:assert/strict";
import { MarketingWorker, type Execution } from "../../server/src/modules/marketing/execution.js";

test("marketing worker starts once, drains an active tick, stops and can restart", async () => {
  let claims = 0;
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const first = new Promise<void>(resolve => { entered = resolve; });
  const execution = {
    authPool: {
      async query() {
        claims++;
        entered();
        await gate;
        return { rows: [] };
      },
    },
  } as unknown as Execution;
  const worker = new MarketingWorker(execution);
  try {
    worker.start();
    worker.start();
    // A referenced timeout keeps the test process alive despite unref'd worker timers.
    await Promise.race([
      first,
      new Promise<never>((_, reject) => {
        const timer = setTimeout(() => reject(new Error("WORKER_DID_NOT_START")), 2000);
        void first.then(() => clearTimeout(timer));
      }),
    ]);
    assert.equal(claims, 1);
    worker.start();
    const stopped = worker.stop();
    worker.start();
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(claims, 1);
    release();
    await stopped;
    await new Promise(resolve => setTimeout(resolve, 550));
    assert.equal(claims, 1);
    worker.start();
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(claims, 2);
  } finally {
    release();
    await worker.stop();
  }
});

test("stopping before the first poll cancels it and permits a subsequent start", async () => {
  let claims = 0;
  const execution = {
    authPool: {
      async query() { claims++; return { rows: [] }; },
    },
  } as unknown as Execution;
  const worker = new MarketingWorker(execution);
  try {
    worker.start();
    await worker.stop();
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(claims, 0);
    worker.start();
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(claims, 1);
  } finally {
    await worker.stop();
  }
});
