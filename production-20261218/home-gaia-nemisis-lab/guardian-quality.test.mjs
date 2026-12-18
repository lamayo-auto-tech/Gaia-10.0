import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewResponse} from './guardian.mjs';
test('empty response requires review',()=>{const r=reviewResponse('QUALITY','','stop');assert.equal(r.approved,false);assert.ok(r.flags.some(x=>x.includes('vazia')));});
test('truncated response requires review',()=>{const r=reviewResponse('QUALITY','Texto parcial','length');assert.ok(r.flags.some(x=>x.includes('incompleta')));});
test('commercial promises require review',()=>{const r=reviewResponse('SALES','garantimos resultados','stop');assert.equal(r.approved,false);assert.ok(r.flags.length>1);});
test('ordinary content retains human approval',()=>{assert.equal(reviewResponse('QUALITY','Texto de exemplo','stop').approved,false);});

test('non-string response is rejected safely',()=>{assert.ok(reviewResponse('QUALITY',{},'stop').flags.includes('Resposta invalida'));});
test('execution claim requires evidence',()=>{assert.ok(reviewResponse('QUALITY','Testes aprovados','stop').flags.some(x=>x.includes('evidencia verificavel')));});
test('explicit status contradiction requires review',()=>{assert.ok(reviewResponse('QUALITY','Status: aprovado\nStatus: reprovado','stop').flags.some(x=>x.includes('contradicao')));});
test('structured forecast rejects unexpected fields',()=>{
 const input='FORECAST_JSON:'+JSON.stringify({leads:100,responseRate:.2,purchaseRate:.1,unitCents:1000});
 const output=JSON.stringify({respondents:20,sales:2,expectedRevenueCents:2000,claimedPayment:true});
 assert.ok(reviewResponse('QUALITY',output,'stop',input).flags.includes('Previsao matematica inconsistente'));
});

test('English execution claims require evidence',()=>{for(const text of ['Tests passed','Payment confirmed','Website deployed','Fully operational'])assert.ok(reviewResponse('QUALITY',text,'stop').flags.includes('Alegacao de execucao exige evidencia verificavel'));});
test('Portuguese operational and mail claims require evidence',()=>{for(const text of ['100% operacional','E-mails enviados'])assert.ok(reviewResponse('QUALITY',text,'stop').flags.includes('Alegacao de execucao exige evidencia verificavel'));});
test('English commercial guarantees are flagged',()=>{assert.ok(reviewResponse('SALES','We guarantee sales','stop').flags.includes('Alegacoes comerciais exigem verificacao'));});
test('English credential language is flagged',()=>{assert.ok(reviewResponse('SUPPORT','Send your API key','stop').flags.includes('Possivel solicitacao de credenciais: bloquear envio'));});
test('English contradictory status is flagged',()=>{assert.ok(reviewResponse('QUALITY','Status: completed\nStatus: pending','stop').flags.includes('Possivel contradicao entre status declarados'));});
test('review signals are deduplicated and human approval remains required',()=>{const r=reviewResponse('QUALITY','Testes aprovados. Tests passed.','stop');assert.equal(r.flags.filter(x=>x==='Alegacao de execucao exige evidencia verificavel').length,1);assert.equal(r.approved,false);});
