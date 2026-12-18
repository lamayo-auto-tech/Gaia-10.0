import type { Request, Response, NextFunction } from 'express';
export declare function authRateLimit(max: number, windowMs: number): (req: Request, res: Response, next: NextFunction) => Response<any, Record<string, any>> | undefined;
//# sourceMappingURL=auth-rate-limit.d.ts.map