import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { legacyInstallation } from "./native-fixture.mjs";
import { nativeSecurity } from "../../desktop/security.mjs";
import { backupBeforeUpgrade } from "../../desktop/backup.mjs";
import { migrateAll } from "../../scripts/migrate-all.mjs";
import { Vault } from "../../server/dist/adapters/security/vault.js";
import { TenantStore } from "../../server/dist/adapters/postgres/transactions.js";
import { Audit } from "../../server/dist/modules/audit/application.js";
import { Workspaces } from "../../server/dist/modules/workspaces/application.js";
import { Authentication } from "../../server/dist/modules/auth/application.js";

let fixture,
  security,
  authPool,
  appPool,
  auth,
  workspaces,
  vault,
  owner,
  registration;
const password = "A-local-account-test-password-2026!";
test.before(async () => {
  fixture = await legacyInstallation();
  const admin = new pg.Pool({ connectionString: fixture.adminUrl });
  try {
    await admin.query(
      "INSERT INTO gaia_m0.process_heartbeats(role,instance,seen_at) VALUES('worker','preserve-before-upgrade',now())"
    );
  } finally {
    await admin.end();
  }
  security = await nativeSecurity(fixture.dataRoot, fixture.secretStore, false);
  await migrateAll(
    fixture.adminUrl,
    fixture.credentials.app,
    security.authPassword,
    range =>
      backupBeforeUpgrade({
        connectionString: fixture.adminUrl,
        binaryRoot: join(
          fixture.postgresRoot,
          "../postgres-tools-" +
            (process.platform === "win32" ? "windows" : "linux"),
          "bin"
        ),
        backupRoot: join(fixture.dataRoot, "backups"),
        security,
        ...range,
      })
  );
  const authUrl = new URL(fixture.adminUrl);
  authUrl.username = "gaia_auth";
  authUrl.password = security.authPassword;
  authPool = new pg.Pool({ connectionString: authUrl.href, max: 2 });
  appPool = new pg.Pool({ connectionString: fixture.appUrl, max: 2 });
  vault = new Vault(security);
  const store = new TenantStore(appPool);
  const audit = new Audit(vault);
  workspaces = new Workspaces(store, vault, audit);
  auth = new Authentication(authPool, vault, security, workspaces);
  await auth.initialize();
});
test.after(async () => {
  if (authPool) await authPool.end();
  if (appPool) await appPool.end();
  if (fixture) await fixture.cleanup();
});

test("M0 upgrade restores its encrypted snapshot in isolation and preserves existing rows", async () => {
  assert.equal(
    (
      await appPool.query(
        "SELECT count(*)::int AS n FROM gaia_m0.process_heartbeats WHERE instance='preserve-before-upgrade'"
      )
    ).rows[0].n,
    1
  );
  const files = await readdir(join(fixture.dataRoot, "backups"));
  const manifest = JSON.parse(
    await readFile(
      join(
        fixture.dataRoot,
        "backups",
        files.find(name => name.endsWith(".manifest.json"))
      ),
      "utf8"
    )
  );
  assert.equal(manifest.restoreVerified, true);
  assert.equal(manifest.originalDatabaseModified, false);
  assert.equal(await auth.needsBootstrap(), true);
  await assert.rejects(appPool.query("SELECT * FROM gaia_identity.users"), {
    code: "42501",
  });
  const role = (
    await authPool.query(
      "SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolinherit FROM pg_roles WHERE rolname=current_user"
    )
  ).rows[0];
  assert(Object.values(role).every(value => value === false));
});
test("owner bootstrap is gated, atomic, idempotent and never seeds a public password", async () => {
  const body = {
    name: "Conta principal",
    email: "owner@example.invalid",
    password,
    workspaceName: "Estúdio Norte",
  };
  const key = randomUUID();
  await assert.rejects(auth.register(body, key, undefined, "local"), {
    code: "BOOTSTRAP_REQUIRED",
  });
  registration = await auth.register(
    body,
    key,
    security.bootstrapToken,
    "local"
  );
  assert.deepEqual(
    await auth.register(body, key, security.bootstrapToken, "local"),
    registration
  );
  await assert.rejects(
    auth.register(
      { ...body, name: "Outro nome" },
      key,
      security.bootstrapToken,
      "local"
    ),
    { code: "IDEMPOTENCY_CONFLICT" }
  );
  assert.equal(await auth.needsBootstrap(), false);
  await assert.rejects(
    auth.register(
      { ...body, email: "another@example.invalid" },
      randomUUID(),
      security.bootstrapToken,
      "local"
    ),
    { code: "REGISTRATION_CLOSED" }
  );
  owner = await auth.login(body.email, password, "local");
  assert(owner.body.accessToken !== owner.refreshToken);
  const data = (
    await authPool.query(
      "SELECT password_hash FROM gaia_identity.users WHERE id=$1",
      [registration.user.id]
    )
  ).rows[0];
  assert(data.password_hash.startsWith("$argon2id$v=19$m=65536,t=3,p=1$"));
  assert(!data.password_hash.includes(password));
});
test("session tokens are hashed and refresh replay revokes all access in the family", async () => {
  const login = await auth.login("owner@example.invalid", password, "local");
  const records = JSON.stringify(
    (
      await authPool.query(
        "SELECT token_hash FROM gaia_identity.refresh_tokens"
      )
    ).rows
  );
  assert(!records.includes(login.refreshToken));
  await assert.rejects(auth.refresh(login.refreshToken, "wrong"), {
    code: "CSRF_INVALID",
  });
  const next = await auth.refresh(login.refreshToken, login.body.csrfToken);
  assert(
    (await auth.authenticate(next.body.accessToken)).userId ===
      registration.user.id
  );
  // The previous refresh token is consumed, even though its matching
  // access token and CSRF proof remain valid until replay revokes the family.
  const previousActor = await auth.authenticate(login.body.accessToken);
  await assert.rejects(
    auth.revoke(previousActor, login.body.sessionId, login.refreshToken, login.body.csrfToken),
    { code: "SESSION_EXPIRED" }
  );
  await assert.rejects(
    auth.issueRecoveryKey(previousActor, password, login.refreshToken, login.body.csrfToken),
    { code: "SESSION_EXPIRED" }
  );
  await assert.rejects(
    auth.changePassword(previousActor, password, "A-rejected-password-2026!", login.refreshToken, login.body.csrfToken),
    { code: "SESSION_EXPIRED" }
  );
  assert.equal((await auth.authenticate(next.body.accessToken)).userId, previousActor.userId);
  assert.equal((await auth.session(next.refreshToken)).sessionId, next.body.sessionId);
  await assert.rejects(auth.refresh(login.refreshToken, login.body.csrfToken), {
    code: "SESSION_EXPIRED",
  });
  await assert.rejects(auth.authenticate(next.body.accessToken), {
    code: "SESSION_EXPIRED",
  });
  await assert.rejects(auth.authenticate(login.refreshToken), {
    code: "SESSION_EXPIRED",
  });
});
test("invites are email-bound and single-use, analysts cannot write, and pool context never leaks tenants", async () => {
  const actor = await auth.authenticate(owner.body.accessToken);
  const workspaceId = registration.workspaceId;
  const invite = await workspaces.store.run(actor, workspaceId, "editor", ctx =>
    workspaces.invite(ctx, "analyst@example.invalid", "analyst", randomUUID())
  );
  const analyst = await auth.register(
    {
      name: "Leitura",
      email: "analyst@example.invalid",
      password,
      invitationCode: invite.inviteCode,
    },
    randomUUID(),
    undefined,
    "local"
  );
  const session = await auth.login(analyst.user.email, password, "local");
  const analystActor = await auth.authenticate(session.body.accessToken);
  await assert.rejects(workspaces.accept(analystActor, invite.inviteCode));
  await assert.rejects(
    workspaces.store.run(analystActor, workspaceId, "editor", async () => ({})),
    { code: "PERMISSION_MISSING" }
  );
  const owned = await workspaces.create(
    analystActor,
    "Espaço separado",
    randomUUID()
  );
  await assert.rejects(
    workspaces.store.run(actor, owned.id, "read", async () => ({})),
    { code: "NOT_FOUND" }
  );
  await workspaces.store.run(analystActor, owned.id, "read", async ctx =>
    assert.equal(
      (
        await ctx.client.query(
          "SELECT count(*)::int AS n FROM gaia_business.memberships WHERE workspace_id=$1",
          [workspaceId]
        )
      ).rows[0].n,
      0
    )
  );
  const context = (
    await appPool.query(
      "SELECT nullif(current_setting('gaia.user_id',true),'') AS actor,nullif(current_setting('gaia.workspace_id',true),'') AS workspace"
    )
  ).rows[0];
  assert.equal(context.actor, null);
  assert.equal(context.workspace, null);
  await workspaces.store.run(actor, workspaceId, "owner", async ctx =>
    assert.equal(
      (
        await ctx.client.query(
          "SELECT count(*)::int AS n FROM gaia_business.memberships WHERE workspace_id=$1",
          [workspaceId]
        )
      ).rows[0].n,
      2
    )
  );
});
test("last owner and append-only audit are protected by database rules", async () => {
  const actor = await auth.authenticate(owner.body.accessToken);
  await assert.rejects(
    workspaces.store.run(actor, registration.workspaceId, "owner", async ctx =>
      ctx.client.query(
        "DELETE FROM gaia_business.memberships WHERE workspace_id=$1 AND user_id=$2",
        [registration.workspaceId, actor.userId]
      )
    ),
    { code: "LAST_OWNER_REQUIRED" }
  );
  const events = await workspaces.store.run(
    actor,
    registration.workspaceId,
    "read",
    ctx => workspaces.audit.list(ctx)
  );
  assert(events.items.length >= 3);
  assert(events.items.every(event => event.integrityVerified));
  await assert.rejects(
    workspaces.store.run(actor, registration.workspaceId, "owner", async ctx =>
      ctx.client.query(
        "DELETE FROM gaia_business.audit_events WHERE workspace_id=$1",
        [registration.workspaceId]
      )
    ),
    { code: "PERMISSION_MISSING" }
  );
});
test("workspace mutations and invitation roles obey live membership, including stale sessions", async () => {
  const actor = await auth.authenticate(owner.body.accessToken),
    workspaceId = registration.workspaceId;
  const created = await workspaces.create(
    actor,
    "Segundo espaço",
    randomUUID()
  );
  assert.equal(created.role, "owner");
  assert((await workspaces.list(actor)).items.some(w => w.id === created.id));
  const key = randomUUID(),
    same = await workspaces.create(actor, "Repetível", key);
  assert.deepEqual(await workspaces.create(actor, "Repetível", key), same);
  await assert.rejects(workspaces.create(actor, "Diferente", key), {
    code: "IDEMPOTENCY_CONFLICT",
  });
  const members = await workspaces.store.run(actor, workspaceId, "read", t =>
    workspaces.members(t)
  );
  const analyst = members.items.find(m => m.role === "analyst");
  assert(analyst);
  await assert.rejects(
    workspaces.store.run(actor, workspaceId, "editor", t =>
      workspaces.changeMember(t, actor.userId, "analyst", randomUUID())
    ),
    { code: "SELF_ROLE_CHANGE" }
  );
  const changed = await workspaces.store.run(actor, workspaceId, "owner", t =>
    workspaces.changeMember(t, analyst.userId, "admin", randomUUID())
  );
  assert.equal(changed.role, "admin");
  const analystSession = await auth.login(
    "analyst@example.invalid",
    password,
    "local"
  );
  const promoted = await auth.authenticate(analystSession.body.accessToken);
  await assert.rejects(
    workspaces.store.run(promoted, workspaceId, "editor", t =>
      workspaces.invite(t, "new@example.invalid", "owner", randomUUID())
    ),
    { code: "PERMISSION_MISSING" }
  );
  await workspaces.store.run(actor, workspaceId, "owner", t =>
    workspaces.changeMember(t, analyst.userId, undefined, randomUUID())
  );
  await assert.rejects(
    workspaces.store.run(promoted, workspaceId, "read", async () => ({})),
    { code: "NOT_FOUND" }
  );
});
test("concurrent refresh replay is detected, password changes and session revocation invalidate prior access", async () => {
  const login = await auth.login("owner@example.invalid", password, "local");
  const actor = await auth.authenticate(login.body.accessToken);
  const concurrent = await Promise.allSettled([
    auth.refresh(login.refreshToken, login.body.csrfToken),
    auth.refresh(login.refreshToken, login.body.csrfToken),
  ]);
  assert.equal(concurrent.filter(r => r.status === "fulfilled").length, 1);
  const success = concurrent.find(r => r.status === "fulfilled").value;
  await assert.rejects(auth.authenticate(success.body.accessToken), {
    code: "SESSION_EXPIRED",
  });
  const valid = await auth.login("owner@example.invalid", password, "local"),
    validActor = await auth.authenticate(valid.body.accessToken);
  assert((await auth.sessions(validActor)).items.some(s => s.current));
  assert.equal((await auth.session(valid.refreshToken)).user.id, actor.userId);
  await assert.rejects(
    auth.changePassword(
      validActor,
      "wrong",
      "A-replacement-password-2026!",
      valid.refreshToken,
      valid.body.csrfToken
    ),
    { code: "LOGIN_INVALID" }
  );
  const changed = await auth.changePassword(
    validActor,
    password,
    "A-replacement-password-2026!",
    valid.refreshToken,
    valid.body.csrfToken
  );
  await assert.rejects(auth.authenticate(valid.body.accessToken), {
    code: "SESSION_EXPIRED",
  });
  const nextActor = await auth.authenticate(changed.body.accessToken);
  await assert.rejects(auth.login("owner@example.invalid", password, "local"), {
    code: "LOGIN_INVALID",
  });
  const another = await auth.login(
    "owner@example.invalid",
    "A-replacement-password-2026!",
    "local"
  );
  assert.equal(
    (
      await auth.revoke(
        nextActor,
        another.body.sessionId,
        changed.refreshToken,
        changed.body.csrfToken
      )
    ).current,
    false
  );
  await assert.rejects(auth.authenticate(another.body.accessToken), {
    code: "SESSION_EXPIRED",
  });
  await auth.logout(changed.refreshToken, changed.body.csrfToken);
  await assert.rejects(auth.session(changed.refreshToken), {
    code: "SESSION_EXPIRED",
  });
  await auth.logout(undefined, undefined);
});
