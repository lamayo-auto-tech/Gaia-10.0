import { createActivationMessage } from './activation-message.js';
export function createActivationTransport(provider) {
    return async (action) => {
        const message = createActivationMessage(action);
        const result = await provider.send({
            to: message.to,
            subject: message.subject,
            text: message.text
        });
        if (result.accepted !== true ||
            !result.messageId) {
            throw new Error('Entrega transacional nao confirmada');
        }
    };
}
//# sourceMappingURL=activation-transport.js.map