import test from "node:test";
import assert from "node:assert/strict";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { SpotifyPublisher } from "../../server/dist/adapters/providers/spotify-publisher.js";

test("Spotify rejects unproven publication, control and reporting before transport or write intent", async () => {
  let requests = 0;
  let sends = 0;
  const publisher = new SpotifyPublisher(
    new ProviderGateway(async () => {
      requests += 1;
      throw new Error("No transport is authorized for unsupported operations");
    })
  );
  const secret = {
    provider: "spotify_ads",
    accountId: "003687f5-ec92-425f-9acc-6113cf365906",
    accessToken: "test-only-token",
  };
  const draft = {
    provider: "spotify_ads",
    format: "unsupported",
    accountId: secret.accountId,
    name: "Explicit unsupported draft",
    currency: "USD",
    dailyBudgetMinor: "1000",
    configuration: {},
  };
  const publication = { campaignId: "draft-id", resources: [] };
  const send = async () => {
    sends += 1;
    throw new Error("Unsupported operations must not persist a write intent");
  };
  assert.equal(publisher.provider, "spotify_ads");
  assert.equal(publisher.format, "unsupported");
  for (const value of [draft, null, [], "guess", { dailyBudgetMinor: "1" }])
    assert.throws(() => publisher.validate(value), {
      code: "CAPABILITY_NOT_SUPPORTED",
    });
  const calls = [
    () => publisher.preflight(secret, draft),
    () => publisher.publish(secret, draft, send),
    ...["pause", "resume", "change_budget"].map(
      action => () =>
        publisher.control(secret, draft, publication, action, "2000", send)
    ),
    () => publisher.observe(secret, draft, publication),
    () =>
      publisher.metrics(secret, draft, publication, "2026-11-01", "2026-11-12"),
  ];
  for (const call of calls)
    await assert.rejects(call, { code: "CAPABILITY_NOT_SUPPORTED" });
  assert.equal(requests, 0);
  assert.equal(sends, 0);
});
