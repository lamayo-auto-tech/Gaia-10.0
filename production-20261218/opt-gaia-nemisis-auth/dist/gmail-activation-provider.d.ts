import type { TransactionalProvider } from './activation-transport.js';
type AuthorizedGmailClient = {
    users: {
        messages: {
            send(input: {
                userId: 'me';
                requestBody: {
                    raw: string;
                };
            }): Promise<{
                data: {
                    id?: string | null;
                };
            }>;
        };
    };
};
export declare function createGmailActivationProvider(gmail: AuthorizedGmailClient): TransactionalProvider;
export {};
//# sourceMappingURL=gmail-activation-provider.d.ts.map