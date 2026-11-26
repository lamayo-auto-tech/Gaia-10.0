import { randomBytes, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  transaction,
  setIdentity,
  type Actor,
} from "../../adapters/postgres/transactions.js";
import { Vault, type KeyringConfig } from "../../adapters/security/vault.js";
import {
  hashPassword,
  verifyPassword,
} from "../../adapters/security/passwords.js";
import { ApplicationError } from "../../domain/errors.js";
import { normalizedName } from "../workspaces/domain.js";
import { Workspaces } from "../workspaces/application.js";
import {
  accessLifetimeSeconds,
  refreshLifetimeSeconds,
  assertToken,
  normalizedEmail,
  uuid,
  validatePassword,
} from "./domain.js";

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  disabled_at: Date | null;
  created_at: Date;
}
interface SessionRow {
  id: string;
  user_id: string;
  created_at: Date;
  last_used_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}
interface RefreshRow extends SessionRow {
  consumed_at: Date | null;
  name: string;
  email: string;
  user_created_at: Date;
  disabled_at: Date | null;
}
export const userDto = (
  user: Pick<UserRow, "id" | "name" | "email" | "created_at">
) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  createdAt: user.created_at.toISOString(),
});
export class Authentication {
  private dummyHash = "";
  constructor(
    readonly pool: Pool,
    private readonly vault: Vault,
    private readonly config: KeyringConfig,
    private readonly workspaces: Workspaces
  ) {}
  async initialize(): Promise<void> {
    const expected = this.vault.hash("bootstrap", this.config.bootstrapToken);
    const inconsistent = (
      await this.pool.query<{ invalid: boolean }>(
        "SELECT EXISTS(SELECT 1 FROM gaia_identity.users) AND NOT EXISTS(SELECT 1 FROM gaia_identity.installation) AS invalid"
      )
    ).rows[0];
    if (inconsistent?.invalid)
      throw new Error("SECURITY_CONFIGURATION_MISMATCH");
    await this.pool.query(
      "INSERT INTO gaia_identity.installation(id,bootstrap_hash) VALUES(1,$1) ON CONFLICT(id) DO NOTHING",
      [expected]
    );
    const state = (
      await this.pool.query<{ bootstrap_hash: string }>(
        "SELECT bootstrap_hash FROM gaia_identity.installation WHERE id=1"
      )
    ).rows[0];
    if (!state || !this.vault.equal(state.bootstrap_hash, expected))
      throw new Error("SECURITY_CONFIGURATION_MISMATCH");
    const consistent = (
      await this.pool.query<{ valid: boolean }>(
        "SELECT (i.consumed_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM gaia_identity.users)) AS valid FROM gaia_identity.installation i WHERE id=1"
      )
    ).rows[0];
    if (!consistent?.valid) throw new Error("SECURITY_CONFIGURATION_MISMATCH");
    this.dummyHash = await hashPassword(randomBytes(32).toString("hex"));
  }
  async needsBootstrap(): Promise<boolean> {
    const result = await this.pool.query<{ open: boolean }>(
      "SELECT consumed_at IS NULL AS open FROM gaia_identity.installation WHERE id=1"
    );
    return result.rows[0]?.open === true;
  }
  preauthCsrf(nonce: string): string {
    return this.vault.hash("preauth-csrf", nonce);
  }
  verifyPreauth(nonce: string | undefined, proof: string | undefined): void {
    if (
      !nonce ||
      !/^[A-Za-z0-9_-]{43}$/.test(nonce) ||
      !proof ||
      !this.vault.equal(this.preauthCsrf(nonce), proof)
    )
      throw new ApplicationError("CSRF_INVALID");
  }
  private tokenHash(kind: "access" | "refresh", token: string) {
    return this.vault.hash("token:" + kind, token);
  }
  private csrf(tokenHash: string, sessionId: string) {
    return this.vault.hash("csrf", { tokenHash, sessionId });
  }
  private async event(
    client: Pool | PoolClient,
    userId: string | null,
    action: string
  ) {
    await client.query(
      "INSERT INTO gaia_identity.security_events(id,user_id,action) VALUES($1,$2,$3)",
      [randomUUID(), userId, action]
    );
  }
  private async rate(key: string, maximum: number): Promise<void> {
    const result = await this.pool.query<{ attempts: number }>(
      `INSERT INTO gaia_identity.rate_limits(key_hash,attempts,reset_at) VALUES($1,1,now()+interval '15 minutes')
      ON CONFLICT(key_hash) DO UPDATE SET attempts=CASE WHEN gaia_identity.rate_limits.reset_at<=now() THEN 1 ELSE gaia_identity.rate_limits.attempts+1 END,
      reset_at=CASE WHEN gaia_identity.rate_limits.reset_at<=now() THEN now()+interval '15 minutes' ELSE gaia_identity.rate_limits.reset_at END RETURNING attempts`,
      [this.vault.hash("rate", key)]
    );
    if (result.rows[0]!.attempts > maximum)
      throw new ApplicationError("RATE_LIMITED");
  }
  async register(
    input: {
      name: string;
      email: string;
      password: string;
      workspaceName?: string;
      invitationCode?: string;
    },
    key: string,
    bootstrapToken: string | undefined,
    ip: string,
    allowLocalSelfRegistration = false
  ) {
    const name = normalizedName(input.name),
      email = normalizedEmail(input.email);
    validatePassword(input.password);
    uuid(key);
    if (input.invitationCode) assertToken(input.invitationCode);
    await this.rate("register:" + ip, 10);
    const bodyHash = this.vault.hash("registration-body", {
      name,
      email,
      password: input.password,
      workspaceName: input.workspaceName?.trim() ?? null,
      invitationCode: input.invitationCode ?? null,
    });
    const keyHash = this.vault.hash("registration-key", key);
    return transaction(this.pool, async client => {
      await client.query("SELECT pg_advisory_xact_lock(7480174009916)");
      const previous = (
        await client.query<{
          body_hash: string;
          response: { user: ReturnType<typeof userDto>; workspaceId: string };
        }>(
          "SELECT body_hash,response FROM gaia_identity.registration_requests WHERE key_hash=$1",
          [keyHash]
        )
      ).rows[0];
      if (previous) {
        if (previous.body_hash !== bodyHash)
          throw new ApplicationError("IDEMPOTENCY_CONFLICT");
        return previous.response;
      }
      const installation = (
        await client.query<{
          bootstrap_hash: string;
          consumed_at: Date | null;
        }>(
          "SELECT bootstrap_hash,consumed_at FROM gaia_identity.installation WHERE id=1 FOR UPDATE"
        )
      ).rows[0]!;
      const first = installation.consumed_at === null;
      if (first) {
        if (
          !bootstrapToken ||
          !this.vault.equal(
            installation.bootstrap_hash,
            this.vault.hash("bootstrap", bootstrapToken)
          )
        )
          throw new ApplicationError("BOOTSTRAP_REQUIRED");
        if (!input.workspaceName) throw new ApplicationError("INVALID_INPUT");
      } else if (
        !input.invitationCode &&
        (!allowLocalSelfRegistration || !input.workspaceName)
      )
        throw new ApplicationError("REGISTRATION_CLOSED");
      const passwordHash = await hashPassword(input.password);
      const id = randomUUID();
      const user = (
        await client.query<UserRow>(
          "INSERT INTO gaia_identity.users(id,email,name,password_hash) VALUES($1,$2,$3,$4) RETURNING *",
          [id, email, name, passwordHash]
        )
      ).rows[0]!;
      if (first)
        await client.query(
          "UPDATE gaia_identity.installation SET owner_user_id=$1,consumed_at=now() WHERE id=1 AND consumed_at IS NULL",
          [id]
        );
      await this.event(client, id, "registered");
      await setIdentity(client, id);
      await client.query("SET LOCAL ROLE gaia_app");
      const actor: Actor = { userId: id, sessionId: null };
      let workspaceId: string;
      // Self-registered local users own an isolated workspace. An optional
      // invitation joins its existing workspace instead. Web installations
      // retain invitation-only onboarding after the initial bootstrap.
      if (first || !input.invitationCode) {
        workspaceId = randomUUID();
        const workspaceName = normalizedName(input.workspaceName!);
        await client.query("SELECT gaia_business.create_workspace($1,$2)", [
          workspaceId,
          workspaceName,
        ]);
        await setIdentity(client, id, workspaceId);
        await this.workspaces.audit.append(
          { actor, workspaceId, role: "owner", client },
          "workspace.created",
          workspaceId,
          { name: workspaceName }
        );
      } else
        workspaceId = (
          await this.workspaces.acceptWithClient(
            client,
            actor,
            input.invitationCode!
          )
        ).workspaceId;
      await client.query("RESET ROLE");
      const response = { user: userDto(user), workspaceId };
      await client.query(
        "INSERT INTO gaia_identity.registration_requests(key_hash,body_hash,response) VALUES($1,$2,$3)",
        [keyHash, bodyHash, response]
      );
      return response;
    });
  }
  private async issue(
    client: PoolClient,
    user: Pick<UserRow, "id" | "name" | "email" | "created_at">,
    sessionId: string
  ) {
    const accessToken = randomBytes(32).toString("base64url"),
      refreshToken = randomBytes(32).toString("base64url");
    const accessExpiresAt = new Date(
      Date.now() + accessLifetimeSeconds * 1000
    ).toISOString();
    const hash = this.tokenHash("refresh", refreshToken);
    await client.query(
      "INSERT INTO gaia_identity.refresh_tokens(token_hash,session_id) VALUES($1,$2)",
      [hash, sessionId]
    );
    await client.query(
      "INSERT INTO gaia_identity.access_tokens(token_hash,session_id,expires_at) VALUES($1,$2,$3)",
      [this.tokenHash("access", accessToken), sessionId, accessExpiresAt]
    );
    return {
      refreshToken,
      body: {
        user: userDto(user),
        accessToken,
        accessExpiresAt,
        csrfToken: this.csrf(hash, sessionId),
        sessionId,
      },
    };
  }
  async login(emailInput: string, password: string, ip: string) {
    const email = normalizedEmail(emailInput);
    await this.rate("login-ip:" + ip, 100);
    await this.rate("login-account:" + email, 8);
    const user = (
      await this.pool.query<UserRow>(
        "SELECT * FROM gaia_identity.users WHERE email=$1",
        [email]
      )
    ).rows[0];
    const valid = await verifyPassword(
      password,
      user?.password_hash ?? this.dummyHash
    );
    if (!valid || !user || user.disabled_at) {
      await this.event(this.pool, user?.id ?? null, "login_failed");
      throw new ApplicationError("LOGIN_INVALID");
    }
    return transaction(this.pool, async client => {
      const current = (
        await client.query<UserRow>(
          "SELECT * FROM gaia_identity.users WHERE id=$1 FOR UPDATE",
          [user.id]
        )
      ).rows[0];
      if (
        !current ||
        current.disabled_at ||
        current.password_hash !== user.password_hash
      )
        throw new ApplicationError("LOGIN_INVALID");
      await client.query(
        "DELETE FROM gaia_identity.rate_limits WHERE key_hash=$1",
        [this.vault.hash("rate", "login-account:" + email)]
      );
      const sessionId = randomUUID(),
        expiresAt = new Date(
          Date.now() + refreshLifetimeSeconds * 1000
        ).toISOString();
      await client.query(
        "INSERT INTO gaia_identity.sessions(id,user_id,expires_at) VALUES($1,$2,$3)",
        [sessionId, user.id, expiresAt]
      );
      await this.event(client, user.id, "login");
      return this.issue(client, user, sessionId);
    });
  }
  async authenticate(token: string | undefined): Promise<Actor> {
    assertToken(token);
    const result = await this.pool.query<{
      user_id: string;
      session_id: string;
    }>(
      `SELECT s.user_id,s.id AS session_id FROM gaia_identity.access_tokens a JOIN gaia_identity.sessions s ON s.id=a.session_id JOIN gaia_identity.users u ON u.id=s.user_id
      WHERE a.token_hash=$1 AND a.expires_at>now() AND s.expires_at>now() AND s.revoked_at IS NULL AND u.disabled_at IS NULL`,
      [this.tokenHash("access", token)]
    );
    const row = result.rows[0];
    if (!row) throw new ApplicationError("SESSION_EXPIRED");
    return { userId: row.user_id, sessionId: row.session_id };
  }
  private async findRefresh(
    client: Pool | PoolClient,
    token: string,
    lock = false
  ): Promise<RefreshRow> {
    assertToken(token);
    const hash = this.tokenHash("refresh", token);
    if (lock) {
      const reference = (
        await client.query<{ session_id: string }>(
          "SELECT session_id FROM gaia_identity.refresh_tokens WHERE token_hash=$1",
          [hash]
        )
      ).rows[0];
      if (!reference) throw new ApplicationError("SESSION_EXPIRED");
      await client.query(
        "SELECT id FROM gaia_identity.sessions WHERE id=$1 FOR UPDATE",
        [reference.session_id]
      );
    }
    const result = await client.query<RefreshRow>(
      `SELECT s.*,r.consumed_at,u.name,u.email,u.created_at AS user_created_at,u.disabled_at FROM gaia_identity.refresh_tokens r JOIN gaia_identity.sessions s ON s.id=r.session_id JOIN gaia_identity.users u ON u.id=s.user_id WHERE r.token_hash=$1`,
      [hash]
    );
    const row = result.rows[0];
    if (
      !row ||
      row.revoked_at ||
      row.disabled_at ||
      row.expires_at.getTime() <= Date.now()
    )
      throw new ApplicationError("SESSION_EXPIRED");
    return row;
  }
  async session(token: string) {
    const row = await this.findRefresh(this.pool, token);
    if (row.consumed_at) throw new ApplicationError("SESSION_EXPIRED");
    return {
      csrfToken: this.csrf(this.tokenHash("refresh", token), row.id),
      user: userDto({
        id: row.user_id,
        name: row.name,
        email: row.email,
        created_at: row.user_created_at,
      }),
      sessionId: row.id,
    };
  }
  private verifySessionCsrf(
    token: string,
    row: RefreshRow,
    proof: string | undefined
  ) {
    if (
      !proof ||
      !this.vault.equal(
        this.csrf(this.tokenHash("refresh", token), row.id),
        proof
      )
    )
      throw new ApplicationError("CSRF_INVALID");
  }
  async refresh(token: string, proof: string | undefined) {
    const result = await transaction(this.pool, async client => {
      const row = await this.findRefresh(client, token, true);
      this.verifySessionCsrf(token, row, proof);
      if (row.consumed_at) {
        await client.query(
          "UPDATE gaia_identity.sessions SET revoked_at=now() WHERE id=$1",
          [row.id]
        );
        await this.event(client, row.user_id, "refresh_replay");
        return { replayed: true as const };
      }
      await client.query(
        "UPDATE gaia_identity.refresh_tokens SET consumed_at=now() WHERE token_hash=$1",
        [this.tokenHash("refresh", token)]
      );
      await client.query(
        "UPDATE gaia_identity.sessions SET last_used_at=now() WHERE id=$1",
        [row.id]
      );
      return {
        replayed: false as const,
        value: await this.issue(
          client,
          {
            id: row.user_id,
            name: row.name,
            email: row.email,
            created_at: row.user_created_at,
          },
          row.id
        ),
      };
    });
    if (result.replayed) throw new ApplicationError("SESSION_EXPIRED");
    return result.value;
  }
  async logout(
    token: string | undefined,
    proof: string | undefined
  ): Promise<void> {
    if (!token) return;
    await transaction(this.pool, async client => {
      const row = await this.findRefresh(client, token, true);
      this.verifySessionCsrf(token, row, proof);
      await client.query(
        "UPDATE gaia_identity.sessions SET revoked_at=now() WHERE id=$1",
        [row.id]
      );
      await this.event(client, row.user_id, "logout");
    });
  }
  async verifyCurrentPassword(actor: Actor, password: string): Promise<void> {
    await this.rate("reauth:" + actor.userId, 10);
    const user = (
      await this.pool.query<UserRow>(
        "SELECT * FROM gaia_identity.users WHERE id=$1",
        [actor.userId]
      )
    ).rows[0];
    if (
      !user ||
      user.disabled_at ||
      !(await verifyPassword(password, user.password_hash))
    )
      throw new ApplicationError("LOGIN_INVALID");
  }
  async actorActive(actor: Actor, requireSession = true): Promise<boolean> {
    const row = (
      await this.pool.query<{ active: boolean }>(
        "SELECT EXISTS(SELECT 1 FROM gaia_identity.users u WHERE u.id=$1 AND u.disabled_at IS NULL AND (NOT $3::boolean OR EXISTS(SELECT 1 FROM gaia_identity.sessions s WHERE s.id=$2 AND s.user_id=u.id AND s.revoked_at IS NULL AND s.expires_at>now()))) AS active",
        [actor.userId, actor.sessionId, requireSession]
      )
    ).rows[0];
    return row?.active === true;
  }
  async sessions(actor: Actor) {
    const rows = (
      await this.pool.query<SessionRow>(
        "SELECT * FROM gaia_identity.sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC LIMIT 100",
        [actor.userId]
      )
    ).rows;
    return {
      items: rows.map(row => ({
        id: row.id,
        createdAt: row.created_at.toISOString(),
        lastUsedAt: row.last_used_at.toISOString(),
        expiresAt: row.expires_at.toISOString(),
        current: row.id === actor.sessionId,
      })),
    };
  }
  async revoke(
    actor: Actor,
    target: string,
    token: string,
    proof: string | undefined
  ) {
    uuid(target);
    return transaction(this.pool, async client => {
      const row = await this.findRefresh(client, token, true);
      this.verifySessionCsrf(token, row, proof);
      // A rotated refresh token cannot authorize a sensitive account mutation.
      if (row.consumed_at) throw new ApplicationError("SESSION_EXPIRED");
      if (row.id !== actor.sessionId || row.user_id !== actor.userId)
        throw new ApplicationError("CSRF_INVALID");
      const result = await client.query(
        "UPDATE gaia_identity.sessions SET revoked_at=coalesce(revoked_at,now()) WHERE id=$1 AND user_id=$2 RETURNING id",
        [target, actor.userId]
      );
      if (!result.rowCount) throw new ApplicationError("NOT_FOUND");
      await this.event(client, actor.userId, "session_revoked");
      return { revoked: true, current: target === actor.sessionId };
    });
  }
  /** Requires the current password and a bound authenticated session.
   *  Returns a random 256-bit key exactly once. No email-based reset exists.
   */
  async issueRecoveryKey(
    actor: Actor,
    currentPassword: string,
    refreshToken: string,
    proof: string | undefined
  ) {
    if (!actor.sessionId) throw new ApplicationError("UNAUTHENTICATED");
    await this.rate("recovery-issue:" + actor.userId, 5);
    await this.verifyCurrentPassword(actor, currentPassword);
    const code = randomBytes(32).toString("base64url");
    const hash = this.vault.hash("recovery-key", code);
    const expiresAt = new Date(Date.now() + 180 * 24 * 3600 * 1000);
    await transaction(this.pool, async client => {
      const session = await this.findRefresh(client, refreshToken, true);
      this.verifySessionCsrf(refreshToken, session, proof);
      // A rotated refresh token cannot authorize a sensitive account mutation.
      if (session.consumed_at) throw new ApplicationError("SESSION_EXPIRED");
      if (session.id !== actor.sessionId || session.user_id !== actor.userId)
        throw new ApplicationError("CSRF_INVALID");
      await client.query(
        `INSERT INTO gaia_identity.password_recovery(user_id,code_hash,expires_at)
         VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE
         SET code_hash=excluded.code_hash,issued_at=now(),
             expires_at=excluded.expires_at,consumed_at=NULL`,
        [actor.userId, hash, expiresAt.toISOString()]
      );
      await this.event(client, actor.userId, "recovery_key_issued");
    });
    return { recoveryCode: code, expiresAt: expiresAt.toISOString() };
  }
  /** Public unauthenticated reset is allowed ONLY with a previously issued key.
   *  Revokes all active sessions and consumes the code in the same transaction.
   */
  async recoverPassword(
    emailInput: string,
    recoveryCode: string,
    nextPassword: string,
    ip: string
  ) {
    const email = normalizedEmail(emailInput);
    validatePassword(nextPassword);
    await this.rate("recovery-ip:" + ip, 20);
    await this.rate("recovery-email:" + email, 6);
    if (typeof recoveryCode !== "string" ||
        !/^[A-Za-z0-9_-]{43}$/.test(recoveryCode))
      throw new ApplicationError("LOGIN_INVALID");
    const hash = this.vault.hash("recovery-key", recoveryCode);
    return transaction(this.pool, async client => {
      const user = (await client.query<UserRow>(
        "SELECT * FROM gaia_identity.users WHERE email=$1 FOR UPDATE",
        [email]
      )).rows[0];
      const record = user ? (await client.query<{
        code_hash: string;
        expires_at: Date;
        consumed_at: Date | null;
      }>(
        "SELECT code_hash,expires_at,consumed_at FROM gaia_identity.password_recovery WHERE user_id=$1 FOR UPDATE",
        [user.id]
      )).rows[0] : undefined;
      if (!user || user.disabled_at || !record ||
          record.consumed_at !== null || record.expires_at.getTime() <= Date.now() ||
          !this.vault.equal(record.code_hash, hash))
        throw new ApplicationError("LOGIN_INVALID");
      const nextHash = await hashPassword(nextPassword);
      await client.query(
        "UPDATE gaia_identity.users SET password_hash=$1 WHERE id=$2",
        [nextHash, user.id]
      );
      await client.query(
        "UPDATE gaia_identity.password_recovery SET consumed_at=now() WHERE user_id=$1",
        [user.id]
      );
      await client.query(
        "UPDATE gaia_identity.sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",
        [user.id]
      );
      await this.event(client, user.id, "password_recovered");
      return { reset: true as const };
    });
  }
  async changePassword(
    actor: Actor,
    currentPassword: string,
    nextPassword: string,
    token: string,
    proof: string | undefined
  ) {
    validatePassword(nextPassword);
    await this.rate("password-change:" + actor.userId, 5);
    const user = (
      await this.pool.query<UserRow>(
        "SELECT * FROM gaia_identity.users WHERE id=$1",
        [actor.userId]
      )
    ).rows[0];
    if (!user || !(await verifyPassword(currentPassword, user.password_hash)))
      throw new ApplicationError("LOGIN_INVALID");
    const nextHash = await hashPassword(nextPassword);
    return transaction(this.pool, async client => {
      const row = await this.findRefresh(client, token, true);
      this.verifySessionCsrf(token, row, proof);
      // A rotated refresh token cannot authorize a sensitive account mutation.
      if (row.consumed_at) throw new ApplicationError("SESSION_EXPIRED");
      if (row.id !== actor.sessionId || row.user_id !== actor.userId)
        throw new ApplicationError("CSRF_INVALID");
      const updated = await client.query(
        "UPDATE gaia_identity.users SET password_hash=$1 WHERE id=$2 AND password_hash=$3 RETURNING id",
        [nextHash, actor.userId, user.password_hash]
      );
      if (!updated.rowCount) throw new ApplicationError("CONFLICT");
      await client.query(
        "UPDATE gaia_identity.sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",
        [actor.userId]
      );
      const sessionId = randomUUID();
      await client.query(
        "INSERT INTO gaia_identity.sessions(id,user_id,expires_at) VALUES($1,$2,$3)",
        [
          sessionId,
          actor.userId,
          new Date(Date.now() + refreshLifetimeSeconds * 1000).toISOString(),
        ]
      );
      await client.query(
        "UPDATE gaia_identity.password_recovery SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL",
        [actor.userId]
      );
      await this.event(client, actor.userId, "password_changed");
      return this.issue(client, user, sessionId);
    });
  }
}
