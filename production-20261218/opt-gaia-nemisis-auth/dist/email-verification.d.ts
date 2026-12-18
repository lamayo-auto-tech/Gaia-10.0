import type { Pool } from 'pg';
export interface ActivationMessage {
    email: string;
    token: string;
    expiresAt: Date;
    purpose: 'email_verification';
}
export type ActivationDelivery = (message: ActivationMessage) => Promise<void>;
export declare function createEmailVerification(pool: Pool, deliver: ActivationDelivery): Readonly<{
    requestActivation: (userId: string) => Promise<boolean>;
    confirmActivation: (token: unknown) => Promise<boolean>;
}>;
//# sourceMappingURL=email-verification.d.ts.map