import test from 'node:test';
import assert from 'node:assert/strict';
import { getProjectContext, getApprovedContext } from './task-context.mjs';
const meta = {stage:'production',brief_revision:1,brief_status:'approved',criteria_total:'2',criteria_passed:'1'};
const dbWith = rows => ({query:async()=>({rows})});
test('project context retains valid counts',async()=>{
  const r=await getProjectContext(dbWith([meta]),1);
  assert.equal(r.criteria_total,2); assert.equal(r.criteria_passed,1);
});
test('missing counts must not appear as zero',async()=>{
  for(const invalid of [null,undefined,'',false,' ','1e0','+1','01']){
    assert.equal(await getProjectContext(dbWith([{...meta,criteria_total:invalid,criteria_passed:'0'}]),1),null);
    assert.equal(await getProjectContext(dbWith([{...meta,criteria_passed:invalid}]),1),null);
  }
});
test('real zero counts remain valid',async()=>{
  const r=await getProjectContext(dbWith([{...meta,criteria_total:'0',criteria_passed:'0'}]),1);
  assert.equal(r.criteria_total,0);
});
test('invalid project counts and ambiguous projects are refused',async()=>{
  assert.equal(await getProjectContext(dbWith([{...meta,criteria_passed:'3'}]),1),null);
  assert.equal(await getProjectContext(dbWith([meta,meta]),1),null);
  assert.equal(await getProjectContext(dbWith([]),1),null);
});
test('no approved parent means no memory',async()=>{
  assert.deepEqual(await getApprovedContext(dbWith([]),1),[]);
});
test('approved chain is bounded and cycle stops traversal',async()=>{
  const rows={1:{queue_id:2,task_id:20,parent_queue_id:3,agent:'SALES',response:'x'.repeat(2000)},2:{queue_id:3,task_id:30,parent_queue_id:1,agent:'QUALITY',response:'y'.repeat(1000)}};
  const db={query:async(_sql,[id])=>({rows:rows[id]?[rows[id]]:[]})};
  const result=await getApprovedContext(db,1);
  assert.equal(result.length,2);
  assert.equal(result[0].draft.length,1500);
  assert.equal(result[1].draft.length,500);
  assert.equal(result[0].truncated,true);
});
