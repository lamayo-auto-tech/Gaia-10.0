import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { Pool } from 'pg';
import { createGmailActivationProvider } from './gmail-activation-provider.js';
import { createActivationTransport } from './activation-transport.js';
import { parseActivationRequest, activationResponse } from './activation-contract.js';
import { initializeAuthActions, issueAuthAction, consumeAuthAction } from './auth-action-store.js';
import { createAuthApp } from './app.js';

const QA_DB_URL = process.env.QA_DATABASE_URL;
const JWT_SECRET = 'qa-test-jwt-secret-at-least-32-bytes-long-123456';

function decodeMimeRaw(rawB64Url: string) {
  const normalized = rawB64Url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = (4 - (normalized.length % 4)) % 4;
  const raw = Buffer.from(normalized + '='.repeat(pad), 'base64').toString('utf8');
  const [headerBlock, ...bodyParts] = raw.split('\r\n\r\n');
  const headers: Record<string, string> = {};
  for (const line of headerBlock.split('\r\n')) {
    const idx = line.indexOf(':');
    if (idx > 0) headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
  }
  const b64Body = bodyParts.join('\r\n\r\n').replace(/\r\n/g, '');
  const text = Buffer.from(b64Body, 'base64').toString('utf8');
  return { headers, text };
}

function requestApp(
  port: number,
  method: string,
  reqPath: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; json: Record<string, any> }> {
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  const headers: Record<string, string> = {
    Host: '127.0.0.1:3101',
    Accept: 'application/json',
    ...extraHeaders,
  };
  if (payload !== undefined) {
    headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
    headers['Content-Length'] = String(Buffer.byteLength(payload, 'utf8'));
  }
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let parsed: Record<string, any> = {};
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = { raw: text };
          }
          resolve({ status: res.statusCode ?? 0, headers: res.headers, json: parsed });
        });
      }
    );
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

test('unit: gmail-activation-provider validates MIME, UTF-8, header injection and message id', async () => {
  let capturedRaw = '';
  let nextId: string | null = 'gmail-msg-001';
  const provider = createGmailActivationProvider({
    users: {
      messages: {
        async send(input) {
          assert.equal(input.userId, 'me');
          capturedRaw = input.requestBody.raw;
          return { data: { id: nextId } };
        },
      },
    },
  });

  const sent = await provider.send({
    to: 'cliente@example.invalid',
    subject: 'GAIA NEMISIS | Confirme sua conta',
    text: 'Olá João! Confirme sua conta: https://igmixxbch2.execute-api.us-east-1.amazonaws.com/confirmar-email.html#token=' + 'a'.repeat(64),
  });
  assert.deepEqual(sent, { accepted: true, messageId: 'gmail-msg-001' });
  const decoded = decodeMimeRaw(capturedRaw);
  assert.equal(decoded.headers['to'], 'cliente@example.invalid');
  assert.equal(decoded.headers['subject'], 'GAIA NEMISIS | Confirme sua conta');
  assert.ok(decoded.text.includes('Olá João!'));

  await assert.rejects(() =>
    provider.send({
      to: 'evil@example.invalid\r\nBcc: spy@example.invalid',
      subject: 'GAIA NEMISIS | Confirme sua conta',
      text: 'ok',
    })
  );
  await assert.rejects(() =>
    provider.send({
      to: 'cliente@example.invalid',
      subject: 'Outro assunto',
      text: 'ok',
    })
  );
  await assert.rejects(() =>
    provider.send({
      to: 'cliente@example.invalid',
      subject: 'GAIA NEMISIS | Confirme sua conta',
      text: 'x'.repeat(16385),
    })
  );
  nextId = '   ';
  await assert.rejects(() =>
    provider.send({
      to: 'cliente@example.invalid',
      subject: 'GAIA NEMISIS | Confirme sua conta',
      text: 'ok',
    })
  );
});

test('unit: activation-contract and activation-transport enforce strict contracts', async () => {
  assert.equal(parseActivationRequest(null), null);
  assert.equal(parseActivationRequest({ token: 'A'.repeat(64) }), null);
  assert.equal(parseActivationRequest({ token: 'a'.repeat(63) }), null);
  assert.deepEqual(parseActivationRequest({ token: 'a'.repeat(64) }), { token: 'a'.repeat(64) });
  assert.equal(activationResponse(true).success, true);
  assert.equal(activationResponse(false).success, false);

  const rejectTransport = createActivationTransport({
    async send() {
      return { accepted: false, messageId: 'abc' };
    },
  });
  await assert.rejects(() =>
    rejectTransport({
      email: 'qa@example.invalid',
      token: 'b'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000),
      purpose: 'email_verification',
    })
  );
});

test('integration: full P0-A registration, email verification, login, anti-enumeration, recovery and isolation (Tests A-I)', { skip: !QA_DB_URL }, async () => {
  const pool = new Pool({ connectionString: QA_DB_URL, ssl: false });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) UNIQUE NOT NULL,
      senha VARCHAR(255) NOT NULL,
      nome VARCHAR(255),
      google_ads_key VARCHAR(500),
      instagram_token VARCHAR(500),
      whatsapp_token VARCHAR(500),
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await initializeAuthActions(pool);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gaia-qa-sock-'));
  const sockPath = path.join(tmpDir, 'mailer.sock');
  const sentEmails: Array<{ to: string; subject: string; text: string; token: string }> = [];
  let failNextSend = false;

  const mockMailerServer = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      if (req.url !== '/send-activation-raw' || req.method !== 'POST') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false }));
        return;
      }
      if (failNextSend) {
        failNextSend = false;
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'simulated_failure' }));
        return;
      }
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { raw: string };
      const decoded = decodeMimeRaw(parsed.raw);
      const match = decoded.text.match(/https:\/\/igmixxbch2\.execute-api\.us-east-1\.amazonaws\.com\/confirmar-email\.html#token=([a-f0-9]{64})/);
      assert.ok(match, 'Activation link with #token=<hex64> must be present');
      sentEmails.push({
        to: decoded.headers['to'],
        subject: decoded.headers['subject'],
        text: decoded.text,
        token: match[1],
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: { id: `mock-gmail-${sentEmails.length}` } }));
    });
  });

  await new Promise<void>((resolve) => mockMailerServer.listen(sockPath, resolve));

  const app = await createAuthApp({
    pool,
    jwtSecret: JWT_SECRET,
    mailerSocketPath: sockPath,
    recoveryRoutesPath: null,
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const port = address.port;

  try {
    // Guard checks: wrong Host / wrong Origin
    const badHost = await requestApp(port, 'POST', '/auth/register', {}, { Host: 'evil.invalid' });
    assert.equal(badHost.status, 403);
    const badOrigin = await requestApp(port, 'POST', '/auth/register', {}, { Origin: 'https://evil.invalid' });
    assert.equal(badOrigin.status, 403);

    // Test A: validation errors & clean registration without JWT
    const missingConsent = await requestApp(port, 'POST', '/auth/register', {
      nome: 'Alice QA',
      email: 'alice@example.invalid',
      senha: 'SenhaForteDeTeste123!',
      consentAccepted: false,
      termsVersion: '2026-12-01',
      privacyVersion: '2026-12-01',
    });
    assert.equal(missingConsent.status, 400);

    const regAlice = await requestApp(port, 'POST', '/auth/register', {
      nome: 'Alice QA',
      email: '  Alice@Example.Invalid ',
      senha: 'SenhaForteDeTeste123!',
      consentAccepted: true,
      termsVersion: '2026-12-01',
      privacyVersion: '2026-12-01',
    });
    assert.equal(regAlice.status, 202);
    assert.equal(regAlice.headers['cache-control'], 'no-store');
    assert.equal(regAlice.json.data, undefined);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'alice@example.invalid');
    assert.equal(sentEmails[0].subject, 'GAIA NEMISIS | Confirme sua conta');

    const aliceRow = (await pool.query(
      'SELECT id, email, email_verified_at, terms_version, privacy_version, consent_accepted_at, session_version FROM public.users WHERE email = $1',
      ['alice@example.invalid']
    )).rows[0];
    assert.ok(aliceRow);
    assert.equal(aliceRow.email_verified_at, null);
    assert.equal(aliceRow.terms_version, '2026-12-01');
    assert.equal(aliceRow.privacy_version, '2026-12-01');
    assert.ok(aliceRow.consent_accepted_at);

    // Test B: login & /auth/me rejected before verification
    const loginBefore = await requestApp(port, 'POST', '/auth/login', {
      email: 'alice@example.invalid',
      senha: 'SenhaForteDeTeste123!',
    });
    assert.equal(loginBefore.status, 403);
    assert.equal(loginBefore.json.code, 'EMAIL_NOT_VERIFIED');
    assert.equal(loginBefore.json.data, undefined);

    const badPassBefore = await requestApp(port, 'POST', '/auth/login', {
      email: 'alice@example.invalid',
      senha: 'SenhaErradaDeTeste123!',
    });
    assert.equal(badPassBefore.status, 401);

    const unverifiedJwt = jwt.sign(
      { id: aliceRow.id, email: aliceRow.email, isGuest: false, sessionVersion: '0' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
    const meBefore = await requestApp(port, 'GET', '/auth/me', undefined, {
      Authorization: `Bearer ${unverifiedJwt}`,
    });
    assert.equal(meBefore.status, 403);

    // Test E (pre-confirm): wrong purpose token cannot verify email
    const resetAction = await issueAuthAction(pool, aliceRow.id, 'password_reset');
    assert.ok(resetAction);
    const crossPurpose = await requestApp(port, 'POST', '/auth/verify-email', { token: resetAction.token });
    assert.equal(crossPurpose.status, 400);

    // Test D: valid token confirms email
    const aliceToken = sentEmails[0].token;
    const verifyOk = await requestApp(port, 'POST', '/auth/verify-email', { token: aliceToken });
    assert.equal(verifyOk.status, 200);
    assert.equal(verifyOk.json.success, true);

    const aliceAfter = (await pool.query('SELECT email_verified_at FROM public.users WHERE id = $1', [aliceRow.id])).rows[0];
    assert.ok(aliceAfter.email_verified_at);

    // Test E (post-confirm): replay, tampered, malformed rejected
    const replay = await requestApp(port, 'POST', '/auth/verify-email', { token: aliceToken });
    assert.equal(replay.status, 400);
    const tampered = await requestApp(port, 'POST', '/auth/verify-email', { token: 'f'.repeat(64) });
    assert.equal(tampered.status, 400);
    const malformed = await requestApp(port, 'POST', '/auth/verify-email', { token: 'bad' });
    assert.equal(malformed.status, 400);

    // Test F: login after confirmation & /auth/me
    const loginOk = await requestApp(port, 'POST', '/auth/login', {
      email: 'alice@example.invalid',
      senha: 'SenhaForteDeTeste123!',
    });
    assert.equal(loginOk.status, 200);
    const aliceJwt = loginOk.json.data?.token;
    assert.ok(typeof aliceJwt === 'string' && aliceJwt.length > 20);

    const meOk = await requestApp(port, 'GET', '/auth/me', undefined, {
      Authorization: `Bearer ${aliceJwt}`,
    });
    assert.equal(meOk.status, 200);
    assert.deepEqual(meOk.json, {
      success: true,
      data: { account_subject: aliceRow.id, email_verified: true },
    });

    // Test G: duplicate registration, resend cooldown, expired token, delivery failure cleanup, rate limit
    const dupReg = await requestApp(port, 'POST', '/auth/register', {
      nome: 'Alice Impostor',
      email: 'alice@example.invalid',
      senha: 'OutraSenhaForte12345!',
      consentAccepted: true,
      termsVersion: '2026-12-01',
      privacyVersion: '2026-12-01',
    });
    assert.equal(dupReg.status, 202);
    assert.equal(sentEmails.length, 1);

    const regBob = await requestApp(port, 'POST', '/auth/register', {
      nome: 'Bob QA',
      email: 'bob@example.invalid',
      senha: 'BobSenhaForte123456!',
      consentAccepted: true,
      termsVersion: '2026-12-01',
      privacyVersion: '2026-12-01',
    });
    assert.equal(regBob.status, 202);
    assert.equal(sentEmails.length, 2);
    const bobFirstToken = sentEmails[1].token;

    // Resend within cooldown must NOT send a 2nd email or invalidate bobFirstToken
    const resendCooldown = await requestApp(port, 'POST', '/auth/resend-verification', {
      email: 'bob@example.invalid',
    });
    assert.equal(resendCooldown.status, 202);
    assert.equal(sentEmails.length, 2);

    // Simulate cooldown elapsed -> resend issues new token & invalidates old
    const bobRow = (await pool.query('SELECT id FROM public.users WHERE email = $1', ['bob@example.invalid'])).rows[0];
    await pool.query(
      "UPDATE public.auth_action_tokens SET created_at = clock_timestamp() - interval '5 minutes' WHERE user_id = $1 AND purpose = 'email_verification' AND consumed_at IS NULL",
      [bobRow.id]
    );
    const resendAfterCooldown = await requestApp(port, 'POST', '/auth/resend-verification', {
      email: 'bob@example.invalid',
    });
    assert.equal(resendAfterCooldown.status, 202);
    assert.equal(sentEmails.length, 3);
    const bobSecondToken = sentEmails[2].token;

    const bobOldVerify = await requestApp(port, 'POST', '/auth/verify-email', { token: bobFirstToken });
    assert.equal(bobOldVerify.status, 400);

    // Simulate expired token -> rejected
    await pool.query(
      "UPDATE public.auth_action_tokens SET created_at = clock_timestamp() - interval '25 hours', expires_at = clock_timestamp() - interval '1 hour' WHERE user_id = $1 AND purpose = 'email_verification' AND consumed_at IS NULL",
      [bobRow.id]
    );
    const bobExpiredVerify = await requestApp(port, 'POST', '/auth/verify-email', { token: bobSecondToken });
    assert.equal(bobExpiredVerify.status, 400);

    // Nonexistent resend returns generic 202 & 4th hits rate limit 429
    const resendUnknown = await requestApp(port, 'POST', '/auth/resend-verification', { email: 'nobody@example.invalid' });
    assert.equal(resendUnknown.status, 202);
    const resend3 = await requestApp(port, 'POST', '/auth/resend-verification', { email: 'bob@example.invalid' });
    assert.equal(resend3.status, 202);
    const resend4RateLimited = await requestApp(port, 'POST', '/auth/resend-verification', { email: 'bob@example.invalid' });
    assert.equal(resend4RateLimited.status, 429);

    // Delivery failure on new registration returns 503 and cleans up unverified row
    failNextSend = true;
    const regCarolFail = await requestApp(port, 'POST', '/auth/register', {
      nome: 'Carol QA',
      email: 'carol@example.invalid',
      senha: 'CarolSenhaForte12345!',
      consentAccepted: true,
      termsVersion: '2026-12-01',
      privacyVersion: '2026-12-01',
    });
    assert.equal(regCarolFail.status, 503);
    const carolCheck = await pool.query('SELECT id FROM public.users WHERE email = $1', ['carol@example.invalid']);
    assert.equal(carolCheck.rowCount, 0);

    // Test H: password reset increments session_version and revokes Alice's existing JWT
    const resetOk = await consumeAuthAction(pool, 'password_reset', resetAction.token, 'AliceNovaSenhaForte99!');
    assert.equal(resetOk, true);
    const meRevoked = await requestApp(port, 'GET', '/auth/me', undefined, {
      Authorization: `Bearer ${aliceJwt}`,
    });
    assert.equal(meRevoked.status, 403);

    const loginNewPass = await requestApp(port, 'POST', '/auth/login', {
      email: 'alice@example.invalid',
      senha: 'AliceNovaSenhaForte99!',
    });
    assert.equal(loginNewPass.status, 200);

    // Test I: unauthenticated /auth/me rejected 401; second verified user gets isolated identity
    const meAnon = await requestApp(port, 'GET', '/auth/me');
    assert.equal(meAnon.status, 401);

    await pool.query(
      "UPDATE public.auth_action_tokens SET created_at = clock_timestamp() - interval '5 minutes' WHERE user_id = $1 AND purpose = 'email_verification' AND consumed_at IS NULL",
      [bobRow.id]
    );
    const bobVerifyAction = await issueAuthAction(pool, bobRow.id, 'email_verification');
    assert.ok(bobVerifyAction);
    const bobConfirm = await requestApp(port, 'POST', '/auth/verify-email', { token: bobVerifyAction.token });
    assert.equal(bobConfirm.status, 200);
    const bobLogin = await requestApp(port, 'POST', '/auth/login', {
      email: 'bob@example.invalid',
      senha: 'BobSenhaForte123456!',
    });
    assert.equal(bobLogin.status, 200);
    const bobMe = await requestApp(port, 'GET', '/auth/me', undefined, {
      Authorization: `Bearer ${bobLogin.json.data.token}`,
    });
    assert.equal(bobMe.status, 200);
    assert.equal(bobMe.json.data.account_subject, bobRow.id);
    assert.notEqual(bobMe.json.data.account_subject, aliceRow.id);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise<void>((resolve) => mockMailerServer.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await pool.end();
  }
});
