export declare const DEFAULT_TRANSACTIONAL_MAILER_SOCKET: string;
export declare function isMailerSocketAvailable(socketPath?: string): boolean;
export declare function createUnixSocketGmailClient(socketPath?: string): {
    users: {
        messages: {
            send(input: {
                userId: "me";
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
//# sourceMappingURL=gmail-oauth-client.d.ts.map