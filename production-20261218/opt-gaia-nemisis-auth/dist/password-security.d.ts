export declare function validPassword(value: unknown): value is string;
export declare function hashPassword(password: string): Promise<string>;
export declare function verifyPassword(password: string, stored: unknown): Promise<boolean>;
//# sourceMappingURL=password-security.d.ts.map