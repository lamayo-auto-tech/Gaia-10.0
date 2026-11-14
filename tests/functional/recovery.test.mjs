import { stripInventory } from "./inventory-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { startDesktop } from "../../desktop/service.mjs";
import { testSecretStore } from "./native-fixture.mjs";
import {
  encryptPortable,
  decryptPortable,
} from "../../desktop/portable-backup.mjs";
test("portable encryption authenticates passphrase, bytes and format without exposing database content", async () => {
  const password = "A-portable-secret-password-2026!",
    payload = { private: "fixture-not-plaintext" };
  const bytes = await encryptPortable(payload, password);
  assert(!bytes.includes(Buffer.from(payload.private)));
  assert.deepEqual(await decryptPortable(bytes, password), payload);
  await assert.rejects(decryptPortable(bytes, "Another-password-2026!"));
  const corrupt = Buffer.from(bytes);
  corrupt[corrupt.length - 20] ^= 1;
  await assert.rejects(decryptPortable(corrupt, password));
  await assert.rejects(decryptPortable(Buffer.from("invalid"), password));
  await assert.rejects(encryptPortable({}, "short"));
});
test(
  "native portable restore validates a separate database, preserves the original, revokes sessions and survives restart",
  { timeout: 120000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "gaia-portable-")),
      secretStore = testSecretStore(),
      password = "A-recovery-owner-password-2026!",
      passphrase = "A-portable-recovery-password-2026!";
    let service,
      session,
      cookie = "",
      ws;
    const options = {
      dataRoot: root,
      secretStore,
      postgresRoot: resolve(
        ".local/desktop-downloads/postgres-" +
          (process.platform === "win32" ? "windows" : "linux")
      ),
      postgresToolsRoot: resolve(
        ".local/desktop-downloads/postgres-tools-" +
          (process.platform === "win32" ? "windows" : "linux")
      ),
      staticRoot: resolve("dist/public"),
    };
    async function req(path, method = "GET", body, extra = {}) {
      const r = await fetch(service.origin + "/api/v1" + path, {
        method,
        headers: {
          Origin: service.origin,
          Cookie: cookie,
          ...(session
            ? { Authorization: "Bearer " + session.accessToken }
            : {}),
          ...(body === undefined
            ? {}
            : {
                "Content-Type": Buffer.isBuffer(body)
                  ? "application/octet-stream"
                  : "application/json",
              }),
          "Idempotency-Key": randomUUID(),
          ...extra,
        },
        body:
          body === undefined
            ? undefined
            : Buffer.isBuffer(body)
              ? body
              : JSON.stringify(body),
      });
      for (const c of r.headers.getSetCookie()) {
        const name = c.split("=")[0];
        cookie = cookie
          .split("; ")
          .filter(i => !i.startsWith(name + "="))
          .concat(c.split(";")[0])
          .filter(Boolean)
          .join("; ");
      }
      return r;
    }
    async function json(path, method = "GET", body, extra = {}) {
      const r = await req(path, method, body, extra),
        data = await r.json();
      assert(r.ok, JSON.stringify(data));
      return data;
    }
    try {
      service = await startDesktop(options);
      const b = await json("/auth/bootstrap");
      ws = (
        await json(
          "/auth/register",
          "POST",
          {
            name: "Recovery Owner",
            email: "recovery@example.invalid",
            password,
            workspaceName: "Recovery Space",
          },
          {
            "X-CSRF-Token": b.csrfToken,
            "X-Gaia-Bootstrap-Token": service.bootstrapToken,
          }
        )
      ).workspaceId;
      session = await json(
        "/auth/login",
        "POST",
        { email: "recovery@example.invalid", password },
        { "X-CSRF-Token": b.csrfToken }
      );
      const base = "/workspaces/" + ws;
      const draft = {
        name: "Before backup",
        objective: "traffic",
        channel: "undecided",
        budgetMinor: "1000",
        currency: "BRL",
        audience: "Audience",
        notes: "",
        startsOn: null,
        endsOn: null,
      };
      await json(base + "/campaigns", "POST", draft);
      await json(base + "/integrations", "POST", {
        provider: "gemini",
        label: "Encrypted cofre",
        apiKey: "fixture-portable-private-key",
      });
      const grant = await json(base + "/recovery/authorize", "POST", {
          password,
          operation: "export",
        }),
        response = await req(base + "/recovery/export", "POST", {
          grant: grant.grant,
          passphrase,
        });
      assert.equal(response.status, 200);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert(!bytes.includes(Buffer.from("fixture-portable-private-key")));
      const packageData = await decryptPortable(bytes, passphrase);
      assert.equal(packageData.data["gaia_business.campaigns"].length, 1);
      assert(packageData.keyring.keys);
      assert(!packageData.data["gaia_identity.access_tokens"]);
      await json(base + "/campaigns", "POST", {
        ...draft,
        name: "After backup",
      });
      const bad = await json(base + "/recovery/authorize", "POST", {
        password,
        operation: "restore",
      });
      assert.equal(
        (
          await req(base + "/recovery/restore", "POST", bytes, {
            "X-Recovery-Grant": bad.grant,
            "X-Backup-Passphrase": Buffer.from(
              "Wrong-recovery-password-2026!"
            ).toString("base64url"),
          })
        ).status,
        422
      );
      assert.equal((await json(base + "/campaigns")).items.length, 2);
      const good = await json(base + "/recovery/authorize", "POST", {
          password,
          operation: "restore",
        }),
        restored = await json(base + "/recovery/restore", "POST", bytes, {
          "X-Recovery-Grant": good.grant,
          "X-Backup-Passphrase": Buffer.from(passphrase).toString("base64url"),
        });
      assert(restored.restartRequired);
      assert.equal((await req(base + "/campaigns")).status, 503);
      const active = JSON.parse(
        await readFile(join(root, "active-profile.json"), "utf8")
      );
      assert.match(active.database, /^gaia_restore_[a-f0-9]{32}$/);
      const oldToken = session.accessToken;
      await service.stop();
      session = undefined;
      cookie = "";
      service = await startDesktop(options);
      assert.equal(
        (
          await req(base + "/campaigns", "GET", undefined, {
            Authorization: "Bearer " + oldToken,
          })
        ).status,
        401
      );
      const boot = await json("/auth/bootstrap");
      assert.equal(boot.registrationOpen, false);
      session = await json(
        "/auth/login",
        "POST",
        { email: "recovery@example.invalid", password },
        { "X-CSRF-Token": boot.csrfToken }
      );
      const campaigns = await json(base + "/campaigns");
      assert.equal(campaigns.items.length, 1);
      assert.equal(campaigns.items[0].name, "Before backup");
      const p = await json(base + "/policies");
      assert(p.globalKillSwitch && p.killSwitch);
      assert.equal((await json(base + "/integrations")).items.length, 1);
    } finally {
      if (service) await service.stop();
      await rm(root, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    }
  }
);
test(
  "automatic copies are encrypted, isolated-restore verified, rate limited to daily and restorable without replacing the original database",
  { timeout: 120000 },
  async () => {
    const { commercialFixture } = await import("./commercial-fixture.mjs"),
      { portableRecovery } = await import("../../desktop/portable-backup.mjs");
    const f = await commercialFixture();
    try {
      const recovery = portableRecovery({
        connectionString: f.native.adminUrl,
        root: f.native.dataRoot,
        profileRoot: f.native.dataRoot,
        security: f.security,
        secretStore: f.native.secretStore,
        appPassword: f.native.credentials.app,
      });
      const currentBytes = await recovery.export(
        "A-compatible-backup-password-2026!"
      );
      const compatible = await decryptPortable(
        currentBytes,
        "A-compatible-backup-password-2026!"
      );
      assert.equal(compatible.ledger.at(-1).version, "0016");
      compatible.ledger = compatible.ledger.slice(0, 8);
      stripInventory(compatible.data);
      delete compatible.data["gaia_business.metric_observations"];
      delete compatible.data["gaia_business.campaign_destinations"];
      assert.equal(compatible.ledger.at(-1).version, "0008");
      const version8 = await encryptPortable(
        compatible,
        "A-compatible-backup-password-2026!"
      );
      const restored8 = await recovery.restore(
        version8,
        "A-compatible-backup-password-2026!",
        { activate: false }
      );
      assert.equal(restored8.restartRequired, false);
      compatible.ledger.pop();
      assert.equal(compatible.ledger.at(-1).version, "0007");
      const oldBytes = await encryptPortable(
        compatible,
        "A-compatible-backup-password-2026!"
      );
      const isolated = await recovery.restore(
        oldBytes,
        "A-compatible-backup-password-2026!",
        { activate: false }
      );
      assert.equal(isolated.restartRequired, false);
      assert.deepEqual((await recovery.listAutomatic()).items, []);
      await recovery.automatic();
      let list = await recovery.listAutomatic();
      assert.equal(list.items.length, 1);
      assert.equal(list.items[0].restoreVerified, true);
      const id = list.items[0].id;
      await recovery.automatic();
      list = await recovery.listAutomatic();
      assert.equal(list.items.length, 1);
      assert.equal(list.items[0].id, id);
      const restored = await recovery.restoreAutomatic(id);
      assert.equal(restored.restartRequired, true);
      const profile = JSON.parse(
        await readFile(join(f.native.dataRoot, "active-profile.json"), "utf8")
      );
      assert.match(profile.database, /^gaia_restore_/);
      const original = (
        await f.admin.query(
          "SELECT count(*)::int AS n FROM gaia_business.workspaces"
        )
      ).rows[0].n;
      assert.equal(original, 1);
    } finally {
      await f.close();
    }
  }
);
