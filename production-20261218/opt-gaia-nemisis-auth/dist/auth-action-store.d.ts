import type { Pool } from 'pg';
import { type AuthPurpose } from './auth-action-token.js';
/** Executed by the authentication backend's database initializer, not by Central. */
export declare function initializeAuthActions(pool: Pool): Promise<void>;
/** Only internal caller receives the raw token, for authorized mail delivery. */
export declare function issueAuthAction(pool: Pool, userId: string, purpose: AuthPurpose): Promise<{
    email: string;
    token: string;
    expiresAt: Date;
} | null>;
/** Consume a matching live token and apply its action within the same transaction. */
export declare function consumeAuthAction(pool: Pool, purpose: AuthPurpose, token: string, newPassword?: string): Promise<boolean>;
//# sourceMappingURL=auth-action-store.d.ts.map