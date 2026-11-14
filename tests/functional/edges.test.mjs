import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { deflateSync } from "node:zlib";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  imageDimensions,
  MediaFiles,
} from "../../server/dist/adapters/media/files.js";
import { ProviderGateway } from "../../server/dist/adapters/providers/gateway.js";
import { PlatformResources } from "../../server/dist/adapters/providers/resources.js";
import { Advertising } from "../../server/dist/adapters/providers/advertising.js";
import { Recovery } from "../../server/dist/modules/auth/recovery.js";
import { commercialFixture } from "./commercial-fixture.mjs";
function crc(b) {
  let value = 0xffffffff;
  for (const n of b) {
    value ^= n;
    for (let i = 0; i < 8; i++)
      value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}
function chunk(name, bytes) {
  const type = Buffer.from(name),
    header = Buffer.alloc(4),
    tail = Buffer.alloc(4);
  header.writeUInt32BE(bytes.length);
  tail.writeUInt32BE(crc(Buffer.concat([type, bytes])));
  return Buffer.concat([header, type, bytes, tail]);
}
function png({
  width = 1,
  height = 1,
  depth = 8,
  color = 6,
  interlace = 0,
  raw = Buffer.from([0, 255, 0, 0, 255]),
  middle = [],
  headerOnly = false,
} = {}) {
  const h = Buffer.alloc(13);
  h.writeUInt32BE(width, 0);
  h.writeUInt32BE(height, 4);
  h[8] = depth;
  h[9] = color;
  h[12] = interlace;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", h),
    ...middle,
    ...(headerOnly
      ? []
      : [chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]),
  ]);
}
test("image validation rejects tampering, malformed chunks, oversized expansion, dangerous paths and invalid JPEG metadata", async () => {
  for (const spec of [
    {},
    { interlace: 1 },
    { color: 0, depth: 1, raw: Buffer.from([0, 0]) },
    { color: 2, raw: Buffer.from([0, 255, 0, 0]) },
    {
      color: 3,
      depth: 1,
      middle: [chunk("PLTE", Buffer.from([255, 0, 0]))],
      raw: Buffer.from([0, 0]),
    },
    { color: 4, raw: Buffer.from([0, 255, 255]) },
    { middle: [chunk("tEXt", Buffer.from("Fixture metadata"))] },
  ])
    assert.deepEqual(imageDimensions(png(spec), "image/png"), {
      width: 1,
      height: 1,
    });
  const corrupted = png();
  corrupted[corrupted.length - 5] ^= 1;
  const truncated = png().subarray(0, -3),
    trailing = Buffer.concat([png(), Buffer.from("trailing")]);
  for (const b of [
    corrupted,
    truncated,
    trailing,
    png({ headerOnly: true }),
    png({ depth: 3 }),
    png({ color: 7 }),
    png({ interlace: 2 }),
    png({ width: 0 }),
    png({ width: 9000 }),
    png({ width: 4096, height: 4096, depth: 16 }),
    png({ raw: Buffer.alloc(1000000) }),
    png({ raw: Buffer.from([5, 0, 0, 0, 0]) }),
    png({ middle: [chunk("ABCD", Buffer.alloc(0))] }),
  ])
    assert.throws(() => imageDimensions(b, "image/png"), {
      code: "MEDIA_INVALID",
    });
  for (const [b, type] of [
    [Buffer.alloc(5), "image/png"],
    [Buffer.alloc(5242881), "image/png"],
    [png(), "image/svg+xml"],
    [Buffer.alloc(30), "image/jpeg"],
    [Buffer.from([255, 216, ...Array(30).fill(0), 255, 217]), "image/jpeg"],
  ])
    assert.throws(() => imageDimensions(b, type), { code: "MEDIA_INVALID" });
  const jpeg = Buffer.from([
    255, 216, 255, 224, 0, 4, 0, 0, 255, 192, 0, 11, 8, 0, 2, 0, 3, 1, 1, 17, 0,
    255, 217, 0, 0,
  ]);
  const valid = Buffer.concat([
    jpeg.subarray(0, 21),
    Buffer.from([255, 254, 0, 4, 0, 0, 255, 217]),
  ]);
  assert.deepEqual(imageDimensions(valid, "image/jpeg"), {
    width: 3,
    height: 2,
  });
  const oversized = Buffer.from(valid);
  oversized.writeUInt16BE(9000, 13);
  assert.throws(() => imageDimensions(oversized, "image/jpeg"), {
    code: "MEDIA_INVALID",
  });
  const dir = await mkdtemp(join(tmpdir(), "gaia-files-edge-"));
  try {
    const files = new MediaFiles(dir);
    await assert.rejects(files.put("../outside", randomUUID(), png()), {
      code: "INVALID_INPUT",
    });
  } finally {
    await rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
test("resource lookups enforce provider, account ownership, active account state and supported capability", async () => {
  const meta = { provider: "meta", accessToken: "fixture" },
    google = {
      provider: "google_ads",
      clientId: "c",
      clientSecret: "s",
      refreshToken: "r",
      developerToken: "d",
    };
  const resources = new PlatformResources(
    new ProviderGateway(async url => {
      if (url.includes("oauth2"))
        return Response.json({ access_token: "fixture" });
      if (url.includes("geoTargetConstants:suggest"))
        return Response.json({
          geoTargetConstantSuggestions: [
            {
              geoTargetConstant: {
                resourceName: "geoTargetConstants/1",
                canonicalName: "City",
                countryCode: "BR",
                targetType: "City",
                status: "ENABLED",
              },
            },
            { geoTargetConstant: { status: "REMOVAL_PLANNED" } },
          ],
        });
      if (url.includes("googleAds:search"))
        return Response.json({
          results: [
            {
              customer: {
                id: "123",
                manager: true,
                status: "ENABLED",
                currencyCode: "BRL",
                timeZone: "America/Sao_Paulo",
              },
            },
          ],
        });
      if (url.includes("/act_123?"))
        return Response.json({ id: "act_123", account_status: 2 });
      if (url.includes("/search?"))
        return Response.json({
          data: [
            { key: "100", name: "Cidade", country_code: "BR", type: "city" },
          ],
          paging: { next: "untrusted" },
        });
      return Response.json({ data: [{ id: "456", name: "Fixture" }] });
    })
  );
  for (const kind of ["page", "pixel", "audience"])
    assert.equal(
      (await resources.query(meta, "123", kind, "", "BR")).items[0].id,
      "456"
    );
  const geo = await resources.query(meta, "123", "location", "São Paulo", "BR");
  assert(geo.hasMore);
  assert.equal(geo.items[0].countryCode, "BR");
  assert.equal(
    (await resources.query(meta, "123", "account", "", "BR")).items[0].usable,
    false
  );
  assert.equal(
    (await resources.query(google, "123", "account", "", "BR")).items[0].usable,
    false
  );
  assert.equal(
    (await resources.query(google, "123", "location", "São Paulo", "BR")).items
      .length,
    1
  );
  await assert.rejects(resources.query(google, "123", "page", "", "BR"), {
    code: "CAPABILITY_NOT_SUPPORTED",
  });
  await assert.rejects(resources.query(meta, "bad", "page", "", "BR"), {
    code: "INVALID_INPUT",
  });
  for (const [query, country] of [
    ["", "BR"],
    ["City", "bad"],
  ])
    await assert.rejects(
      resources.query(meta, "123", "location", query, country),
      { code: "INVALID_INPUT" }
    );
  for (const secret of [meta, google])
    await assert.rejects(
      new PlatformResources(
        new ProviderGateway(async url =>
          url.includes("oauth2")
            ? Response.json({ access_token: "fixture" })
            : Response.json({ id: "act_999", data: "invalid", results: [] })
        )
      ).query(secret, "123", "account", "", "BR"),
      { code: "RESOURCE_NOT_VERIFIED" }
    );
  await assert.rejects(
    new PlatformResources(
      new ProviderGateway(async () => Response.json({}))
    ).query(meta, "123", "audience", "", "BR"),
    { code: "PROVIDER_UNAVAILABLE" }
  );
});
test("provider errors retain safe certainty, reject foreign ports, and cannot turn a malformed acknowledgement into success", async () => {
  for (const [status, payload, code, certainty] of [
    [400, { error: { code: 190 } }, "PROVIDER_CREDENTIAL_INVALID", "rejected"],
    [400, { error: { code: 200 } }, "PROVIDER_PERMISSION_MISSING", "rejected"],
    [400, { error: { code: 613 } }, "RATE_LIMITED", "rejected"],
    [
      400,
      { error: { code: 100, message: "private fixture" } },
      "PROVIDER_REJECTED",
      "rejected",
    ],
    [
      500,
      { error: { message: "private fixture" } },
      "PROVIDER_UNAVAILABLE",
      "unknown",
    ],
    [
      400,
      { error: "invalid_grant" },
      "PROVIDER_CREDENTIAL_INVALID",
      "rejected",
    ],
  ])
    await assert.rejects(
      new ProviderGateway(async () =>
        Response.json(payload, { status })
      ).request("https://graph.facebook.com/v26.0/me", {}),
      e =>
        e.code === code &&
        e.certainty === certainty &&
        !e.message.includes("private fixture")
    );
  await assert.rejects(
    new ProviderGateway().request(
      "https://graph.facebook.com:9443/v26.0/me",
      {}
    ),
    { code: "INVALID_INPUT" }
  );
  const driver = new Advertising(
    new ProviderGateway(async url =>
      url.includes("oauth2")
        ? Response.json({ access_token: "fixture" })
        : Response.json({
            account_id: "999",
            status: "PAUSED",
            daily_budget: "100",
          })
    )
  );
  await assert.rejects(
    driver.status(
      { provider: "meta", accessToken: "fixture" },
      "meta",
      "act_123",
      "123"
    ),
    { code: "RESOURCE_NOT_VERIFIED" }
  );
});
test(
  "installation backup grants reject co-owner escalation, wrong session/operation, replay, busy work and expiry",
  { timeout: 60000 },
  async t => {
    const f = await commercialFixture();
    try {
      await assert.rejects(
        f.product.recovery.authorize(
          f.actor,
          f.workspace,
          f.password,
          "export"
        ),
        { code: "CAPABILITY_NOT_SUPPORTED" }
      );
      const native = {
          needsRestart: false,
          export: async () => Buffer.from("fixture"),
          restore: async () => ({ restored: true, restartRequired: true }),
          listAutomatic: async () => ({ items: [] }),
          restoreAutomatic: async () => ({
            restored: true,
            restartRequired: true,
          }),
        },
        r = new Recovery(f.product.auth, f.product.workspaces, native);
      const invite = await f.product.store.run(
        f.actor,
        f.workspace,
        "owner",
        t =>
          f.product.workspaces.invite(
            t,
            "backup-coowner@example.invalid",
            "owner",
            randomUUID()
          )
      );
      await f.product.auth.register(
        {
          name: "Coowner",
          email: "backup-coowner@example.invalid",
          password: f.password,
          invitationCode: invite.inviteCode,
        },
        randomUUID(),
        undefined,
        "local"
      );
      const login = await f.product.auth.login(
          "backup-coowner@example.invalid",
          f.password,
          "local"
        ),
        coowner = await f.product.auth.authenticate(login.body.accessToken);
      await assert.rejects(
        r.authorize(coowner, f.workspace, f.password, "export"),
        { code: "PERMISSION_MISSING" }
      );
      await assert.rejects(r.automaticCopies(coowner, f.workspace), {
        code: "PERMISSION_MISSING",
      });
      assert.deepEqual(await r.automaticCopies(f.actor, f.workspace), {
        items: [],
      });
      const g = await r.authorize(f.actor, f.workspace, f.password, "export");
      await assert.rejects(
        r.acquire(f.actor, f.workspace, g.grant, "restore"),
        { code: "APPROVAL_EXPIRED" }
      );
      await assert.rejects(
        r.acquire(
          { ...f.actor, sessionId: randomUUID() },
          f.workspace,
          g.grant,
          "export"
        ),
        { code: "APPROVAL_EXPIRED" }
      );
      const release = await r.acquire(f.actor, f.workspace, g.grant, "export");
      await assert.rejects(r.acquire(f.actor, f.workspace, g.grant, "export"), {
        code: "QUEUE_FULL",
      });
      release();
      release();
      await assert.rejects(r.acquire(f.actor, f.workspace, g.grant, "export"), {
        code: "APPROVAL_EXPIRED",
      });
      const expiring = await r.authorize(
        f.actor,
        f.workspace,
        f.password,
        "restore"
      );
      t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
      t.mock.timers.tick(300001);
      await assert.rejects(
        r.acquire(f.actor, f.workspace, expiring.grant, "restore"),
        { code: "APPROVAL_EXPIRED" }
      );
      t.mock.timers.reset();
      native.needsRestart = true;
      await assert.rejects(
        r.acquire(f.actor, f.workspace, "unavailable", "restore"),
        { code: "QUEUE_FULL" }
      );
    } finally {
      await f.close();
    }
  }
);
test(
  "owner policies reject invalid zones, impossible limits, missing autonomy grants and caps below live reservations",
  { timeout: 60000 },
  async () => {
    const f = await commercialFixture();
    try {
      const run = op => f.product.store.run(f.actor, f.workspace, "owner", op),
        current = await run(t => f.product.policies.get(t)),
        { globalKillSwitch, canManageGlobal, ...base } = current;
      void globalKillSwitch;
      void canManageGlobal;
      for (const patch of [
        { timeZone: "invalid-zone" },
        { campaignDailyCapMinor: "10001" },
        { automaticActions: ["pause", "pause"] },
        { workspaceDailyCapMinor: "-1" },
      ])
        await assert.rejects(
          run(t =>
            f.product.policies.update(t, { ...base, ...patch }, randomUUID())
          ),
          { code: "INVALID_INPUT" }
        );
      for (const patch of [
        { autonomy: "L2", automaticAiIntegrationId: null },
        { automaticAiIntegrationId: randomUUID() },
      ])
        await assert.rejects(
          run(t =>
            f.product.policies.update(t, { ...base, ...patch }, randomUUID())
          ),
          { code: "INTEGRATION_NOT_CONFIGURED" }
        );
      await assert.rejects(
        run(t =>
          f.product.policies.update(
            t,
            { ...base, version: base.version + 1 },
            randomUUID()
          )
        ),
        { code: "CONFLICT" }
      );
      const connection = await run(t =>
        f.product.connections.save(
          t,
          { provider: "meta", label: "Policy fixture", accessToken: "fixture" },
          randomUUID()
        )
      );
      for (const [index, amount] of ["7000", "2000"].entries()) {
        const b = {
          name: "Policy plan " + index,
          goal: "traffic",
          currency: "BRL",
          startsOn: "2026-11-05",
          endsOn: "2026-11-06",
          landingUrl: "https://www.amazon.com.br/",
          summary: "Policy fixture",
          specialCategory: "NONE",
          platforms: [
            {
              provider: "meta",
              dailyBudgetMinor: amount,
              groups: [
                {
                  name: "Group",
                  audience: "Adults",
                  audienceMode: "broad",
                  ageMin: 18,
                  ageMax: 65,
                  countryCodes: ["BR"],
                  locationQueries: [],
                  maxCpcMinor: "100",
                  keywords: [],
                  negativeKeywords: [],
                  ads: [
                    {
                      name: "Ad",
                      headlines: ["Headline"],
                      descriptions: ["Description"],
                      primaryText: "Text",
                      callToAction: "LEARN_MORE",
                      imageAssetId: null,
                    },
                  ],
                },
              ],
            },
          ],
        };
        const p = await run(t => f.product.plans.create(t, b, randomUUID()));
        await run(t =>
          t.client.query(
            "INSERT INTO gaia_business.remote_campaigns(workspace_id,plan_id,provider,integration_id,account_id,external_id,state,daily_budget_minor,currency,targets,credential_version) VALUES($1,$2,'meta',$3,'act_123',$4,'active',$5,'BRL','{}',1)",
            [f.workspace, p.id, connection.id, String(100 + index), amount]
          )
        );
      }
      for (const patch of [
        { campaignDailyCapMinor: "6500" },
        { workspaceDailyCapMinor: "8000", campaignDailyCapMinor: "8000" },
        { currency: "USD" },
      ])
        await assert.rejects(
          run(t =>
            f.product.policies.update(t, { ...base, ...patch }, randomUUID())
          ),
          { code: "POLICY_BLOCKED" }
        );
      for (const before of [
        Buffer.from(
          JSON.stringify({
            date: "2026-11-05T00:00:00.000Z",
            id: "-".repeat(36),
          })
        ).toString("base64url"),
        Buffer.from(
          JSON.stringify({ date: "tomorrow", id: randomUUID() })
        ).toString("base64url"),
        "not-json",
      ])
        await assert.rejects(
          run(t => f.product.campaigns.list(t, before)),
          { code: "INVALID_INPUT" }
        );
    } finally {
      await f.close();
    }
  }
);
