import test from 'node:test';
import assert from 'node:assert/strict';
import { createActivationMessage } from './activation-message.js';
import { createActionToken, digestActionToken, actionIsUsable, ACTION_TTL_MS } from './auth-action-token.js';
import { createEmailVerification, type ActivationMessage } from './email-verification.js';
import type { Pool } from 'pg';

function valid(): ActivationMessage {
  const a = createActionToken('email_verification');
  return { email: 'qa@example.invalid', token: a.token, expiresAt: a.expiresAt, purpose: 'email_verification' };
}

test('activation link uses HTTPS and fragment, never query parameters', () => {
  const a = valid();
  const m = createActivationMessage(a);
  const link = m.text.split('\n').find(line => line.startsWith('https://'));
  assert.ok(link);
  const url = new URL(link);
  assert.equal(url.pathname, '/confirmar-email.html');
  assert.equal(url.search, '');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('token'), a.token);
  assert.equal(m.to, a.email);
  assert.ok(!m.subject.includes(a.token));
  assert.ok(Object.isFrozen(m));
});

test('reject malformed recipients, tokens and expired dates', () => {
  for (const email of ['qa@example.invalid\r\nBcc: x@example.invalid','a,b@example.invalid','not-an-email','a@b']) {
    assert.throws(() => createActivationMessage({...valid(), email}));
  }
  for (const token of ['', 'a'.repeat(63), 'g'.repeat(64), 'A'.repeat(64)]) {
    assert.throws(() => createActivationMessage({...valid(), token}));
  }
  assert.throws(() => createActivationMessage({...valid(), expiresAt:new Date(0)}));
  assert.throws(() => createActivationMessage({...valid(), expiresAt:new Date(NaN)}));
});

test('action token purpose separation, uniqueness and lifetime', () => {
  const now=Date.now();
  const a=createActionToken('email_verification',now);
  assert.notEqual(a.token,createActionToken('email_verification',now).token);
  assert.notEqual(a.digest,digestActionToken('password_reset',a.token));
  assert.equal(a.expiresAt.getTime(),now+ACTION_TTL_MS.email_verification);
  assert.equal(createActionToken('password_reset',now).expiresAt.getTime(),now+900000);
  const record={purpose:'email_verification' as const,expiresAt:a.expiresAt,consumedAt:null};
  assert.equal(actionIsUsable(record,'email_verification',now),true);
  assert.equal(actionIsUsable(record,'password_reset',now),false);
  assert.equal(actionIsUsable(record,'email_verification',a.expiresAt.getTime()),false);
  assert.equal(actionIsUsable({...record,consumedAt:new Date(now)},'email_verification',now),false);
});

test('invalid verification inputs never touch the database or send mail', async () => {
  let touched=0;
  const pool={connect:async()=>{touched++;throw new Error('unexpected database access')}} as unknown as Pool;
  const verify=createEmailVerification(pool,async()=>{touched++;throw new Error('unexpected mail delivery')});
  assert.equal(await verify.requestActivation('invalid-id'),false);
  assert.equal(await verify.confirmActivation(null),false);
  assert.equal(await verify.confirmActivation('bad-token'),false);
  assert.equal(touched,0);
});
