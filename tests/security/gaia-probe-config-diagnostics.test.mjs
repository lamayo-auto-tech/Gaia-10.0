import test from 'node:test';
import assert from 'node:assert/strict';
import { invalidSandboxSettings } from '../../supabase/functions/gaia-chargeback-sandbox-probe/config-diagnostics.mjs';
const good = {
  enabled: 'true', mode: 'sandbox', operator: 'X'.repeat(48),
  clientId: '00000000-0000-4000-a000-000000000000',
  clientSecret: 'DUMMY_NOT_REAL_SECRET_1234567890'
};
test('valid sandbox settings pass without diagnostic messages',()=>assert.deepEqual(invalidSandboxSettings(good),[]));
test('disabled switch identifies the exact switch, no values',()=>assert.deepEqual(invalidSandboxSettings({...good,enabled:'false'}),['GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED']));
test('wrong mode is identified, production rejected',()=>assert.deepEqual(invalidSandboxSettings({...good,mode:'production'}),['GAIA_COMMERCE_MODE']));
test('short operator key is rejected by name only',()=>assert.deepEqual(invalidSandboxSettings({...good,operator:'X'.repeat(25)}),['GAIA_CHARGEBACK_SANDBOX_PROBE_KEY']));
test('invalid PicPay ID is identified by name only',()=>assert.deepEqual(invalidSandboxSettings({...good,clientId:'bad'}),['GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID']));
test('invalid PicPay secret is identified by name only',()=>assert.deepEqual(invalidSandboxSettings({...good,clientSecret:'short'}),['GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET']));
test('simultaneous invalid values produce only fixed variable names',()=>{
 const errors=invalidSandboxSettings({enabled:'true ',mode:'prod',operator:'leak-short-key',clientId:'privatebad',clientSecret:'privatebad'});
 assert.equal(errors.length,5);
 for(const term of ['leak-short-key','privatebad','prod']) assert(!JSON.stringify(errors).includes(term));
});
test('unexpected malformed settings are safely rejected',()=>assert.equal(invalidSandboxSettings({enabled:null,mode:undefined,operator:77,clientId:{},clientSecret:[]}).length,5));
