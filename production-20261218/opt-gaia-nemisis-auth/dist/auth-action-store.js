import { createActionToken, digestActionToken } from './auth-action-token.js';
import { hashPassword } from './password-security.js';
/** Executed by the authentication backend's database initializer, not by Central. */
export async function initializeAuthActions(pool) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        await db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz, ADD COLUMN IF NOT EXISTS session_version bigint NOT NULL DEFAULT 0");
        await db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version text, ADD COLUMN IF NOT EXISTS privacy_version text, ADD COLUMN IF NOT EXISTS consent_accepted_at timestamptz");
        await db.query("CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uniq ON users (lower(email))");
        await db.query("CREATE TABLE IF NOT EXISTS auth_action_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, purpose text NOT NULL CHECK (purpose IN ('password_reset','email_verification')), email_at_issue text NOT NULL, digest text NOT NULL UNIQUE CHECK (digest ~ '^[a-f0-9]{64}$'), created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL, consumed_at timestamptz, CHECK (expires_at > created_at))");
        await db.query("CREATE UNIQUE INDEX IF NOT EXISTS auth_action_one_open ON auth_action_tokens(user_id,purpose) WHERE consumed_at IS NULL");
        await db.query('COMMIT');
    }
    catch (err) {
        await db.query('ROLLBACK');
        throw err;
    }
    finally {
        db.release();
    }
}
/** Only internal caller receives the raw token, for authorized mail delivery. */
export async function issueAuthAction(pool, userId, purpose) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        const user = (await db.query('SELECT id,email,email_verified_at FROM users WHERE id=$1 FOR UPDATE', [userId])).rows[0];
        if (!user || (purpose === 'email_verification' && user.email_verified_at)) {
            await db.query('ROLLBACK');
            return null;
        }
        const action = createActionToken(purpose);
        await db.query("UPDATE auth_action_tokens SET consumed_at=clock_timestamp() WHERE user_id=$1 AND purpose=$2 AND consumed_at IS NULL", [userId, purpose]);
        await db.query("INSERT INTO auth_action_tokens(user_id,purpose,email_at_issue,digest,expires_at) VALUES($1,$2,$3,$4,$5)", [userId, purpose, user.email, action.digest, action.expiresAt]);
        await db.query('COMMIT');
        return { email: user.email, token: action.token, expiresAt: action.expiresAt };
    }
    catch (err) {
        await db.query('ROLLBACK');
        throw err;
    }
    finally {
        db.release();
    }
}
/** Consume a matching live token and apply its action within the same transaction. */
export async function consumeAuthAction(pool, purpose, token, newPassword) {
    let digest;
    try {
        digest = digestActionToken(purpose, token);
    }
    catch {
        return false;
    }
    const passwordHash = purpose === 'password_reset' ? await hashPassword(newPassword ?? '') : null;
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        const candidate = (await db.query("SELECT user_id FROM auth_action_tokens WHERE digest=$1 AND purpose=$2 AND consumed_at IS NULL AND expires_at>clock_timestamp()", [digest, purpose])).rows[0];
        if (!candidate) {
            await db.query('ROLLBACK');
            return false;
        }
        const user = (await db.query('SELECT id,email FROM users WHERE id=$1 FOR UPDATE', [candidate.user_id])).rows[0];
        if (!user) {
            await db.query('ROLLBACK');
            return false;
        }
        const consumed = await db.query("UPDATE auth_action_tokens SET consumed_at=clock_timestamp() WHERE digest=$1 AND purpose=$2 AND user_id=$3 AND email_at_issue=$4 AND consumed_at IS NULL AND expires_at>clock_timestamp() RETURNING id", [digest, purpose, user.id, user.email]);
        if (consumed.rowCount !== 1) {
            await db.query('ROLLBACK');
            return false;
        }
        if (purpose === 'password_reset') {
            await db.query('UPDATE users SET senha=$1,session_version=session_version+1,atualizado_em=now() WHERE id=$2', [passwordHash, user.id]);
        }
        else {
            await db.query('UPDATE users SET email_verified_at=clock_timestamp(),atualizado_em=now() WHERE id=$1', [user.id]);
        }
        await db.query('COMMIT');
        return true;
    }
    catch (err) {
        await db.query('ROLLBACK');
        throw err;
    }
    finally {
        db.release();
    }
}
//# sourceMappingURL=auth-action-store.js.map