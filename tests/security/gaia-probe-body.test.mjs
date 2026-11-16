import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedProbeBody } from '../../supabase/functions/gaia-chargeback-sandbox-probe/body-guard.mjs';
const post = body => new Request('https://example.invalid/probe',{method:'POST',body});
test('bodyless POST is accepted',async()=>assert.equal(await allowedProbeBody(new Request('https://example.invalid/probe',{method:'POST'})),true));
test('empty text body is accepted',async()=>assert.equal(await allowedProbeBody(post('')),true));
test('empty JSON object is accepted in dashboard test',async()=>assert.equal(await allowedProbeBody(post('{}')),true));
test('whitespace and empty JSON object is accepted',async()=>assert.equal(await allowedProbeBody(post('  {} \n')),true));
test('Supabase sample payload remains forbidden',async()=>assert.equal(await allowedProbeBody(post('{"name":"Functions"}')),false));
test('probe key in body remains forbidden',async()=>assert.equal(await allowedProbeBody(post('x-gaia-probe-key: intentionally-bad')),false));
test('null and array are forbidden',async()=>{assert.equal(await allowedProbeBody(post('null')),false);assert.equal(await allowedProbeBody(post('[]')),false)});
test('oversized stream without Content-Length is forbidden',async()=>{
  const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(17));c.close()}});
  const req=new Request('https://example.invalid/probe',{method:'POST',body,duplex:'half'});
  assert.equal(await allowedProbeBody(req),false);
});
test('too many empty body chunks are forbidden',async()=>{
  const body=new ReadableStream({start(c){for(let i=0;i<20;i++)c.enqueue(new Uint8Array(0));c.close()}});
  const req=new Request('https://example.invalid/probe',{method:'POST',body,duplex:'half'});
  assert.equal(await allowedProbeBody(req),false);
});
