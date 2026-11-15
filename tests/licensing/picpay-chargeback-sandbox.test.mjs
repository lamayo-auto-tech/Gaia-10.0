import test from 'node:test';
import assert from 'node:assert/strict';
import { PicPayChargebackSandbox, CHARGEBACK_SANDBOX_ORIGIN } from '../../services/licensing/chargeback-sandbox.mjs';

const credentials = { clientId: 'sandbox-client-1234567890', clientSecret: 'sandboxSecret1234567890' };
const token = 'sandbox_access_token_abcdefghijklmnopqrstuvwxyz';
function auth() { return new Response(JSON.stringify({ token_type: 'Bearer', access_token: token, expires_in: 300 }), {status: 200}); }

test('sandbox OAuth and GET only; never production or case submission', async () => {
  const calls = [];
  const transport = async (url, init) => {
    calls.push({url:String(url), method:init.method, options:init});
    assert.equal(init.redirect, 'error');
    assert(String(url).startsWith(CHARGEBACK_SANDBOX_ORIGIN + '/'));
    if(String(url).endsWith('/oauth2/token')) {
      assert.equal(init.method, 'POST');
      const body=JSON.parse(init.body);
      assert.deepEqual(body, { grant_type:'client_credentials', client_id:credentials.clientId, client_secret:credentials.clientSecret });
      return auth();
    }
    assert.equal(String(url), CHARGEBACK_SANDBOX_ORIGIN + '/v2/chargebacks');
    assert.equal(init.method, 'GET');
    assert.equal(init.body, undefined);
    assert.equal(init.headers.Authorization, `Bearer ${token}`);
    return new Response(JSON.stringify({ content:[{cardholderName:'SENSITIVE_FIXTURE', externalSellerChargebackId:'fake'}], totalElements:1 }), {status:200});
  };
  const client = new PicPayChargebackSandbox(credentials, transport);
  const out=await client.probeReadOnly();
  assert.deepEqual(out, {environment:'sandbox',provider:'PicPay Chargeback',authorizedRead:true,effects:'none'});
  assert(!JSON.stringify(out).includes('SENSITIVE_FIXTURE'));
  assert(!JSON.stringify(out).includes(credentials.clientSecret));
  await client.probeReadOnly();
  assert.equal(calls.filter(x=>x.url.endsWith('/oauth2/token')).length,1);
  assert.equal(calls.filter(x=>x.method==='GET').length,2);
});

test('simultaneous calls share OAuth token request', async () => {
  let authCalls=0;
  const client=new PicPayChargebackSandbox(credentials, async (url) => {
    if(String(url).endsWith('/oauth2/token')) {authCalls++;await new Promise(resolve=>setTimeout(resolve,20));return auth();}
    return new Response('{}',{status:200});
  });
  await Promise.all([client.probeReadOnly(),client.probeReadOnly(),client.probeReadOnly()]);
  assert.equal(authCalls,1);
});

test('rejects invalid credentials before fetching', () => {
  let called=false;
  assert.throws(()=>new PicPayChargebackSandbox({clientId:'abc',clientSecret:'x'},()=>{called=true}),/NOT_CONFIGURED/);
  assert.equal(called,false);
});

test('rejects HTTP failures and does not expose provider private error content', async () => {
  let attempts=0;
  const client=new PicPayChargebackSandbox(credentials, async (url) => {
    attempts++;
    if(String(url).endsWith('/oauth2/token'))return auth();
    return new Response(JSON.stringify({message:'SENSITIVE_FIXTURE'}),{status:403});
  });
  await assert.rejects(client.probeReadOnly(), e => !e.message.includes('SENSITIVE_FIXTURE') && e.message==='CHARGEBACK_SANDBOX_PROVIDER_UNAVAILABLE');
  assert.equal(attempts,2);
});

test('never caches an unsuccessful OAuth response', async () => {
  let attempts=0;
  const client=new PicPayChargebackSandbox(credentials, async (url) => {
    attempts++;
    if(attempts===1)return new Response('unauthorized-secret-do-not-show',{status:401});
    if(String(url).endsWith('/oauth2/token'))return auth();
    return new Response('{}',{status:200});
  });
  await assert.rejects(client.probeReadOnly(),/CHARGEBACK_SANDBOX_PROVIDER_UNAVAILABLE/);
  const result=await client.probeReadOnly();
  assert.equal(result.authorizedRead,true);
  assert.equal(attempts,3);
});


test('refuses oversized streamed response without content-length, never exposing case data', async () => {
  const fixture = 'PRIVATE_CASE_DATA_SHOULD_NEVER_LEAK';
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{' + 'X'.repeat(280_000) + fixture + '}'));
      controller.close();
    },
  });
  const client = new PicPayChargebackSandbox(credentials, async (url) =>
    String(url).endsWith('/oauth2/token') ? auth() : new Response(stream, {status:200}));
  await assert.rejects(client.probeReadOnly(), error =>
    error.message === 'CHARGEBACK_SANDBOX_RESPONSE_INVALID' &&
    !error.message.includes(fixture));
});

test('rejects array-only malformed chargeback page', async () => {
  const client = new PicPayChargebackSandbox(credentials, async (url) =>
    String(url).endsWith('/oauth2/token') ? auth() : new Response('[]', {status:200}));
  await assert.rejects(client.probeReadOnly(),/CHARGEBACK_SANDBOX_RESPONSE_INVALID/);
});
