import type { ActivationDelivery } from './email-verification.js';
export interface TransactionalProvider {
    send(message: {
        to: string;
        subject: string;
        text: string;
    }): Promise<{
        accepted: boolean;
        messageId?: string;
    }>;
}
export declare function createActivationTransport(provider: TransactionalProvider): ActivationDelivery;
//# sourceMappingURL=activation-transport.d.ts.map