import {
    createActivationMessage
} from './activation-message.js';

import type {
    ActivationDelivery
} from './email-verification.js';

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

export function createActivationTransport(
    provider: TransactionalProvider
): ActivationDelivery {
    return async (action) => {
        const message = createActivationMessage(action);

        const result = await provider.send({
            to: message.to,
            subject: message.subject,
            text: message.text
        });

        if (
            result.accepted !== true ||
            !result.messageId
        ) {
            throw new Error(
                'Entrega transacional nao confirmada'
            );
        }
    };
}
