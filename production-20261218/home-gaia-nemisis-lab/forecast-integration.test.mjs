import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewResponse} from './guardian.mjs';
const p='FORECAST_JSON:'+JSON.stringify({leads:120,responseRate:.25,purchaseRate:.2,unitCents:8000});
test('inconsistent forecast flagged',()=>assert.ok(reviewResponse('SALES','{"respondents":30,"sales":30,"expectedRevenueCents":240000}','stop',p).flags.includes('Previsao matematica inconsistente')));
test('correct forecast retains human review',()=>{const r=reviewResponse('SALES','{"respondents":30,"sales":6,"expectedRevenueCents":48000}','stop',p);assert.equal(r.approved,false);assert.deepEqual(r.flags,['Aprovacao humana pendente']);});
test('invalid forecast flagged',()=>assert.ok(reviewResponse('SALES','invalid','stop',p).flags.includes('Previsao estruturada invalida')));
