import { type Express, type Request } from 'express';
import type { Pool } from 'pg';
import { type TransactionalProvider } from './activation-transport.js';
import { type ActivationRouteOptions } from './activation-routes.js';
export interface AuthRequest extends Request {
    user?: {
        id: string;
        email: string;
        isGuest: false;
    };
    userId?: string;
}
export interface CreateAuthAppDeps {
    pool: Pool;
    jwtSecret: string;
    corsOrigin?: string;
    mailerSocketPath?: string;
    transactionalProvider?: TransactionalProvider;
    activationOptions?: Partial<ActivationRouteOptions>;
    recoveryRoutesPath?: string | null;
    mountRecovery?: (app: Express, pool: Pool) => void;
}
export declare function createAuthApp(deps: CreateAuthAppDeps): Promise<Express>;
//# sourceMappingURL=app.d.ts.map