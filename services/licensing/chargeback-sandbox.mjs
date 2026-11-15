/**
 * PicPay Chargeback API boundary: read-only, sandbox only.
 * Credentials are injected by a secret store at runtime. NEVER embed them in
 * the repository, website, Windows build, telemetry, or SQL database.
 * This module does not accept contests, submit evidence, or grant licenses.
 * Documentation: https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/authentication/
 */
export const CHARGEBACK_SANDBOX_ORIGIN = 'https://acquirer-platform.svc.ppay.me';
const AUTH_PATH = '/oauth2/token';
const LIST_PATH = '/v2/chargebacks';

function guardedCredentials(value) {
  if (!value || typeof value !== 'object' ||
      !/^[A-Za-z0-9_-]{12,200}$/.test(value.clientId ?? '') ||
      !/^[A-Za-z0-9_]{16,200}$/.test(value.clientSecret ?? '')) {
    throw new Error('CHARGEBACK_SANDBOX_CREDENTIALS_NOT_CONFIGURED');
  }
  return { clientId: value.clientId, clientSecret: value.clientSecret };
}

async function responseJson(response, maxBytes) {
  if (!response.ok || Number(response.headers.get('content-length') ?? 0) > maxBytes)
    throw new Error('CHARGEBACK_SANDBOX_PROVIDER_UNAVAILABLE');
  try {
    if (!response.body) throw new Error('empty response');
    const reader = response.body.getReader();
    let total = 0;
    const parts = [];
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        total += chunk.value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error('response too large');
        }
        parts.push(chunk.value);
      }
    } finally {
      reader.releaseLock();
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      body.set(part, offset);
      offset += part.byteLength;
    }
    const json = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(body));
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('invalid');
    return json;
  } catch {
    throw new Error('CHARGEBACK_SANDBOX_RESPONSE_INVALID');
  }
}

export class PicPayChargebackSandbox {
  #credentials;
  #transport;
  #cache;
  #tokenFlight;
  #clock;
  constructor(credentials, transport = fetch, clock = () => Date.now()) {
    this.#credentials = guardedCredentials(credentials);
    if (typeof transport !== 'function') throw new Error('INVALID_TRANSPORT');
    this.#transport = transport;
    this.#clock = clock;
  }

  async #token() {
    if (this.#cache?.until > this.#clock() + 15_000) return this.#cache.token;
    if (this.#tokenFlight) return this.#tokenFlight;
    this.#tokenFlight = (async () => {
      let result;
      try {
        result = await this.#transport(CHARGEBACK_SANDBOX_ORIGIN + AUTH_PATH, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            grant_type: 'client_credentials',
            client_id: this.#credentials.clientId,
            client_secret: this.#credentials.clientSecret,
          }),
        });
      } catch { throw new Error('CHARGEBACK_SANDBOX_NETWORK_UNAVAILABLE'); }
      const auth = await responseJson(result, 16_384);
      if (auth.token_type !== 'Bearer' ||
          typeof auth.access_token !== 'string' ||
          !/^[A-Za-z0-9._+\/-]{20,8192}$/.test(auth.access_token) ||
          !Number.isSafeInteger(auth.expires_in) ||
          auth.expires_in < 1 || auth.expires_in > 3600) {
        throw new Error('CHARGEBACK_SANDBOX_AUTH_RESPONSE_INVALID');
      }
      this.#cache = { token: auth.access_token, until: this.#clock() + auth.expires_in * 1000 };
      return auth.access_token;
    })();
    try { return await this.#tokenFlight; }
    finally { this.#tokenFlight = undefined; }
  }

  /**
   * Verifies read-only access and response syntax. No raw chargebacks or
   * account identifiers are returned, persisted, or written to logs.
   */
  async probeReadOnly() {
    const token = await this.#token();
    let response;
    try {
      response = await this.#transport(CHARGEBACK_SANDBOX_ORIGIN + LIST_PATH, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      });
    } catch { throw new Error('CHARGEBACK_SANDBOX_NETWORK_UNAVAILABLE'); }
    await responseJson(response, 262_144);
    return Object.freeze({
      environment: 'sandbox',
      provider: 'PicPay Chargeback',
      authorizedRead: true,
      effects: 'none',
    });
  }
}
