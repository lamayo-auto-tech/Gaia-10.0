import test from "node:test";
import assert from "node:assert/strict";
import { Advertising } from "../../server/dist/adapters/providers/advertising.js";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import {
  PlatformResources,
  accountId,
} from "../../server/dist/adapters/providers/resources.js";
import { supportsAdOperation } from "../../server/dist/adapters/providers/capabilities.js";
import { adConnectionNames } from "../../server/dist/adapters/providers/ad-connections.js";

function guardedDriver() {
  let network = 0,
    steps = 0;
  const gateway = new ProviderGateway(async () => {
    network++;
    throw new Error("Unexpected provider request");
  });
  return {
    driver: new Advertising(gateway),
    resources: new PlatformResources(gateway),
    executor: {
      async execute() {
        steps++;
        throw new Error("Unexpected step");
      },
    },
    untouched() {
      assert.equal(network, 0);
      assert.equal(steps, 0);
    },
  };
}

test("connection-only and unknown providers cannot fall through to a campaign adapter", async () => {
  const guarded = guardedDriver();
  for (const provider of [
    ...Object.keys(adConnectionNames),
    "gemini",
    "unknown",
    "__proto__",
    "constructor",
    "",
  ]) {
    const secret = { provider, accessToken: "fixture-only" };
    const context = { secret, target: { provider, accountId: "123-456" } };
    assert.throws(() => accountId(provider, "123-456"), {
      code: "CAPABILITY_NOT_SUPPORTED",
    });
    for (const invoke of [
      () => guarded.driver.publish(context, guarded.executor),
      () => guarded.driver.validate(context),
      () => guarded.driver.status(secret, provider, "123", "456"),
      () =>
        guarded.driver.setStatus(
          secret,
          provider,
          "123",
          "456",
          true,
          [],
          guarded.executor
        ),
      () =>
        guarded.driver.setStatus(
          secret,
          provider,
          "123",
          "456",
          false,
          [],
          guarded.executor
        ),
      () =>
        guarded.driver.setBudget(
          secret,
          provider,
          "123",
          "456",
          "100",
          [],
          guarded.executor
        ),
      () =>
        guarded.driver.insights(
          secret,
          provider,
          "123",
          "456",
          "2026-11-01",
          "2026-11-02"
        ),
      () => guarded.resources.query(secret, "123", "account", "", "BR"),
    ])
      await assert.rejects(invoke, { code: "CAPABILITY_NOT_SUPPORTED" });
  }
  guarded.untouched();
});

test("credentials cannot be routed to a different advertising provider", async () => {
  const guarded = guardedDriver();
  for (const provider of ["meta", "google_ads"]) {
    const secret = {
      provider: provider === "meta" ? "google_ads" : "meta",
      accessToken: "fixture-only",
    };
    const context = { secret, target: { provider, accountId: "123" } };
    for (const invoke of [
      () => guarded.driver.publish(context, guarded.executor),
      () => guarded.driver.validate(context),
      () => guarded.driver.status(secret, provider, "123", "456"),
      () =>
        guarded.driver.setStatus(
          secret,
          provider,
          "123",
          "456",
          true,
          [],
          guarded.executor
        ),
      () =>
        guarded.driver.setBudget(
          secret,
          provider,
          "123",
          "456",
          "100",
          [],
          guarded.executor
        ),
      () =>
        guarded.driver.insights(
          secret,
          provider,
          "123",
          "456",
          "2026-11-01",
          "2026-11-02"
        ),
      () =>
        provider === "meta"
          ? guarded.resources.meta(secret, "act_123")
          : guarded.resources.search(
              secret,
              "123",
              "SELECT customer.id FROM customer"
            ),
    ])
      await assert.rejects(invoke, { code: "RESOURCE_NOT_VERIFIED" });
  }
  guarded.untouched();
});

test("mixed-provider entities fail before any status or budget step is recorded", async () => {
  const guarded = guardedDriver();
  for (const provider of ["meta", "google_ads"]) {
    const secret = { provider, accessToken: "fixture-only" };
    const entities = [
      {
        provider: provider === "meta" ? "google_ads" : "meta",
        key: "group:0",
        id: "456",
        details: {},
      },
    ];
    for (const active of [true, false])
      await assert.rejects(
        () =>
          guarded.driver.setStatus(
            secret,
            provider,
            "123",
            "456",
            active,
            entities,
            guarded.executor
          ),
        { code: "RESOURCE_NOT_VERIFIED" }
      );
    await assert.rejects(
      () =>
        guarded.driver.setBudget(
          secret,
          provider,
          "123",
          "456",
          "100",
          entities,
          guarded.executor
        ),
      { code: "RESOURCE_NOT_VERIFIED" }
    );
  }
  guarded.untouched();
});

test("capabilities preserve read-only connections and existing campaign formats", () => {
  for (const provider of Object.keys(adConnectionNames)) {
    assert.equal(supportsAdOperation(provider, "account_discovery"), true);
    assert.equal(supportsAdOperation(provider, "local_validation"), true);
    for (const operation of [
      "create_paused",
      "activate",
      "pause",
      "change_budget",
      "insights",
      "provider_validation",
      "status",
      "resources",
    ])
      assert.equal(supportsAdOperation(provider, operation), false);
  }
  for (const provider of ["meta", "google_ads"])
    for (const operation of [
      "create_paused",
      "activate",
      "pause",
      "change_budget",
      "insights",
    ])
      assert.equal(supportsAdOperation(provider, operation), true);
  assert.equal(supportsAdOperation("meta", "provider_validation"), false);
  assert.equal(supportsAdOperation("google_ads", "provider_validation"), true);
  assert.equal(supportsAdOperation("constructor", "create_paused"), false);
  assert.equal(accountId("meta", "123"), "act_123");
  assert.equal(accountId("meta", "act_123"), "act_123");
  assert.equal(accountId("google_ads", "123-456-7890"), "1234567890");
  assert.throws(() => accountId("google_ads", "act_123"), {
    code: "INVALID_INPUT",
  });
});
