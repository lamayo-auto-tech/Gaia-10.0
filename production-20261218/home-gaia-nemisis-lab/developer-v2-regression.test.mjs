import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyReview} from './review-triage.mjs';
const pending='Aprovacao humana pendente';
test('developer is catalogued without granting authorization',()=>{
  assert.deepEqual(classifyReview('DEVELOPER',[pending]),{
    category:'routine_review',reasons:[],approval_required:true
  });
});
test('developer alerts remain restricted',()=>{
  for (const flag of ['Valor financeiro exige verificacao','Resposta invalida','unknown flag']) {
    const r=classifyReview('DEVELOPER',[pending,flag]);
    assert.equal(r.category,'requires_attention');
    assert.equal(r.approval_required,true);
  }
});
test('finance, unknown agents and absent metadata stay restricted',()=>{
  for(const [agent,flags] of [['FINANCE',[pending]],['OTHER',[pending]],['DEVELOPER',null]]) {
    const r=classifyReview(agent,flags);
    assert.equal(r.category,'requires_attention');
    assert.equal(r.approval_required,true);
  }
});
