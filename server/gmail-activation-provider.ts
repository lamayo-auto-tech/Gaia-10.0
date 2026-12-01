import type { TransactionalProvider } from './activation-transport.js';

type AuthorizedGmailClient = {
    users: { messages: { send(input: {
        userId: 'me';
        requestBody: { raw: string };
    }): Promise<{ data: { id?: string | null } }> } };
};

export function createGmailActivationProvider(
    gmail: AuthorizedGmailClient
): TransactionalProvider {
    return {
        async send(message) {
            if (message.to.length > 254 ||
                !/^[^\s@,;<>\x00-\x1f\x7f]+@[^\s@,;<>\x00-\x1f\x7f]+\.[^\s@,;<>\x00-\x1f\x7f]+$/.test(message.to))
                throw new Error('Destinatario invalido');
            if (message.subject !== 'GAIA NEMISIS | Confirme sua conta')
                throw new Error('Finalidade invalida');
            if (!message.text || Buffer.byteLength(message.text, 'utf8') > 16384)
                throw new Error('Mensagem invalida');
            const body = Buffer.from(message.text, 'utf8').toString('base64')
                .match(/.{1,76}/g)?.join('\r\n') ?? '';
            const raw = Buffer.from([
                'To: ' + message.to,
                'Subject: ' + message.subject,
                'MIME-Version: 1.0',
                'Content-Type: text/plain; charset=UTF-8',
                'Content-Transfer-Encoding: base64',
                '', body, ''
            ].join('\r\n'), 'utf8').toString('base64url');
            const result = await gmail.users.messages.send({
                userId: 'me', requestBody: { raw }
            });
            const id = result.data.id;
            if (typeof id !== 'string' || !id.trim())
                throw new Error('Gmail nao confirmou o envio');
            return { accepted: true, messageId: id };
        }
    };
}
