import type { Express } from 'express';
import type { Pool } from 'pg';
import { type ActivationDelivery } from './email-verification.js';
export interface ActivationRouteOptions {
    deliver: ActivationDelivery;
    isAvailable?: () => boolean;
    allowedHosts?: readonly string[];
    allowedOrigins?: readonly string[];
    resendCooldownMs?: number;
}
export declare function mountActivationRoutes(app: Express, pool: Pool, options: ActivationRouteOptions): void;
//# sourceMappingURL=activation-routes.d.ts.map