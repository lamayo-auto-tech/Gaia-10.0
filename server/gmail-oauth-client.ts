import http from 'node:http';
import { statSync } from 'node:fs';

export const DEFAULT_TRANSACTIONAL_MAILER_SOCKET =
  process.env.GAIA_TRANSACTIONAL_MAILER_SOCK || '/run/gaia-transactional-mailer/mailer.sock';

export function isMailerSocketAvailable(socketPath = DEFAULT_TRANSACTIONAL_MAILER_SOCKET): boolean {
  try {
    return statSync(socketPath).isSocket();
  } catch {
    return false;
  }
}

export function createUnixSocketGmailClient(socketPath = DEFAULT_TRANSACTIONAL_MAILER_SOCKET) {
  return {
    users: {
      messages: {
        send(input: { userId: 'me'; requestBody: { raw: string } }): Promise<{ data: { id?: string | null } }> {
          const payload = JSON.stringify({ raw: input.requestBody.raw });
          return new Promise((resolve, reject) => {
            const req = http.request(
              {
                socketPath,
                path: '/send-activation-raw',
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Accept: 'application/json',
                  'Content-Length': Buffer.byteLength(payload, 'utf8'),
                },
                timeout: 12000,
              },
              (res) => {
                const chunks: Buffer[] = [];
                let totalBytes = 0;
                res.on('data', (chunk: Buffer) => {
                  totalBytes += chunk.length;
                  if (totalBytes <= 65536) chunks.push(chunk);
                });
                res.on('end', () => {
                  if (res.statusCode !== 200) {
                    return reject(new Error(`Transactional mailer rejected request (${res.statusCode ?? 0})`));
                  }
                  try {
                    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { data?: { id?: unknown } };
                    const id = body?.data?.id;
                    if (typeof id !== 'string' || !id.trim()) {
                      return reject(new Error('Transactional mailer missing message id'));
                    }
                    return resolve({ data: { id: id.trim() } });
                  } catch {
                    return reject(new Error('Invalid transactional mailer response'));
                  }
                });
              }
            );
            req.on('timeout', () => {
              req.destroy(new Error('Transactional mailer timeout'));
            });
            req.on('error', (err) => {
              reject(err);
            });
            req.end(payload);
          });
        },
      },
    },
  };
}
