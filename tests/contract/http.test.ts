import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../../server/src/http/app.js";
import type {
  DatabasePort,
  Readiness,
} from "../../server/src/adapters/postgres/database.js";
import { conforms } from "../../server/src/http/contracts.js";

const ready: Readiness = {
  status: "ready",
  schema_version: "0001",
  database: "connected",
  queue_schema_version: 1,
};
async function withServer(
  run: (url: string) => Promise<void>,
  readiness: () => Promise<Readiness> = async () => ready
) {
  const db: DatabasePort = { readiness, close: async () => {} };
  const server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close(e => (e ? reject(e) : resolve()))
    );
  }
}
test("live and ready responses conform to the canonical contract", async () =>
  withServer(async url => {
    for (const [path, schema] of [
      ["live", "Live"],
      ["ready", "Ready"],
    ] as const) {
      const response = await fetch(`${url}/api/v1/health/${path}`);
      assert.equal(response.status, 200);
      assert(conforms(schema, await response.json()));
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("x-powered-by"), null);
    }
  }));
test("database failures return 503 without error details or false readiness", async () =>
  withServer(
    async url => {
      const r = await fetch(`${url}/api/v1/health/ready`);
      const body = await r.json();
      assert.equal(r.status, 503);
      assert(conforms("Problem", body));
      assert(!JSON.stringify(body).includes("private-connection-secret"));
    },
    async () => {
      throw new Error("private-connection-secret");
    }
  ));
test("malformed and oversized JSON retain correct 4xx problem details", async () =>
  withServer(async url => {
    for (const [body, status] of [
      ["{", 400],
      [JSON.stringify({ value: "x".repeat(20000) }), 413],
    ] as const) {
      const r = await fetch(`${url}/api/v1/health/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      assert.equal(r.status, status);
      assert.match(
        r.headers.get("content-type") ?? "",
        /application\/problem\+json/
      );
      assert(conforms("Problem", await r.json()));
    }
  }));
test("legacy business routes and unsupported methods cannot return fake success", async () =>
  withServer(async url => {
    for (const path of [
      "/auth/guest",
      "/auth/login",
      "/campaigns/lista",
      "/keys/meus-dados",
    ]) {
      const r = await fetch(`${url}${path}`);
      assert.equal(r.status, 404);
      assert(conforms("Problem", await r.json()));
    }
    const method = await fetch(`${url}/api/v1/health/live`, { method: "POST" });
    assert.equal(method.status, 405);
    assert.equal(method.headers.get("allow"), "GET, HEAD");
  }));
test("outgoing payload validation prevents invalid runtime responses", async () => {
  assert(!conforms("Ready", { ...ready, schema_version: "legacy" }));
  assert(!conforms("Ready", { ...ready, extra: "not-in-contract" }));
  await withServer(
    async url => {
      const r = await fetch(`${url}/api/v1/health/ready`);
      assert.equal(r.status, 500);
      assert(conforms("Problem", await r.json()));
    },
    async () => ({ ...ready, queue_schema_version: 0 })
  );
});
