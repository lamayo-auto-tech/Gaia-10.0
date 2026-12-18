// Only non-customer, allowlisted operational metadata; never grants approval.
const prospectAgents=new Set(['HUNTER','SALES']);
const technicalAgents=new Set(['DEVELOPER','CREATIVE','QUALITY']);
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function fresh(v,now,maxAge){
  const time=typeof v==='number'&&Number.isSafeInteger(v)?v*1000:
    typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)?Date.parse(v):NaN;
  return Number.isFinite(time)&&time<=now&&now-time<=maxAge;
}
export function normalizeOperationalMemory(agent,row,now=Date.now()){
  if(!obj(row)||!obj(row.memory_value))return null;
  const v=row.memory_value;
  if(prospectAgents.has(agent)&&row.agent===agent&&row.memory_key==='prospect-reconciliation-v1'&&row.origin==='gaia-prospect-review-v1'){
    if(!fresh(v.checked_at,now,60*60*1000)||!obj(v.counts)||!count(v.total)||v.external_contact_allowed!==false)return null;
    const allowed=['expired','verify_deadline','verify_source','closed','finish_qualification','review_draft','review_policy_flags','verify_current_notice','news_requires_original_notice','news_funding_program_not_verified_procurement','physical_goods_outside_catalog','software_resale_not_verified_catalog','bundled_service_requires_capability_review'];
    const entries=Object.entries(v.counts);
    if(entries.some(([k,n])=>!allowed.includes(k)||!count(n))||entries.reduce((s,[,n])=>s+n,0)!==v.total)return null;
    // Expose only a task-independent checklist, never aggregate lead details as project facts.
    return {kind:'internal_research_checklist',verify_source:true,verify_deadline:true,
      verify_scope:true,verify_contact_permission:true};
  }
  if(technicalAgents.has(agent)&&row.agent==='DEVELOPER'&&row.memory_key==='qa-baseline-v1'&&row.origin==='gaia-developer-review-v1'){
    if(!fresh(v.checked_at,now,60*60*1000)||typeof v.ok!=='boolean'||!count(v.tests)||v.tests===0||!count(v.passed)||!count(v.failed)||v.passed+v.failed!==v.tests)return null;
    if(v.ok!==(v.failed===0&&v.passed===v.tests&&v.exit_code===0))return null;
    return {kind:'internal_technical_checklist',verify_requirements:true,require_positive_negative_tests:true,
      require_regression_tests:true,require_project_specific_evidence:true};
  }
  return null;
}
export async function getOperationalMemory(db,agent,task,now=Date.now()){
  // Do not add operational memory to inbound client replies or finance operations.
  if(!obj(task)||task.incoming_message_id||typeof task.prompt!=='string'||task.prompt.startsWith('FORECAST_JSON:'))return null;
  let source,key,origin;
  if(prospectAgents.has(agent)){source=agent;key='prospect-reconciliation-v1';origin='gaia-prospect-review-v1';}
  else if(technicalAgents.has(agent)){source='DEVELOPER';key='qa-baseline-v1';origin='gaia-developer-review-v1';}
  else return null;
  try{
    const r=await db.query(`SELECT agent,memory_key,origin,memory_value FROM nemisis_lab.agent_memory
      WHERE agent=$1 AND memory_key=$2 AND origin=$3 AND customer_id IS NULL
      AND retention_until>now() LIMIT 2`,[source,key,origin]);
    if(!Array.isArray(r.rows)||r.rows.length!==1)return null;
    const baseline=normalizeOperationalMemory(agent,r.rows[0],now);
    if(!baseline||!technicalAgents.has(agent))return baseline;
    try{
      const product=await db.query(`SELECT agent,memory_key,origin,memory_value FROM nemisis_lab.agent_memory
        WHERE agent=$1 AND ((memory_key=$2 AND origin=$3) OR (memory_key='installed-automation-qa-v1' AND origin='gaia-installed-product-qa-v1')) AND customer_id IS NULL
        AND retention_until>now() LIMIT 3`,['DEVELOPER','product-qa-concurrency-v1','gaia-product-qa-v1']);
      if(!Array.isArray(product.rows)||product.rows.length>2)return baseline;
      const candidates=product.rows.filter(r=>r?.memory_key==='product-qa-concurrency-v1');
      const installed=product.rows.filter(r=>r?.memory_key==='installed-automation-qa-v1');
      if(candidates.length>1||installed.length>1||candidates.length+installed.length!==product.rows.length)return baseline;
      return {...baseline,...normalizeProductLesson(candidates[0],now),...normalizeInstalledLesson(installed[0],now)};
    }catch{return baseline;}
  }catch{return null;}
}

export function normalizeProductLesson(row,now=Date.now()){
  if(!obj(row)||row.agent!=='DEVELOPER'||row.memory_key!=='product-qa-concurrency-v1'||row.origin!=='gaia-product-qa-v1'||!obj(row.memory_value))return null;
  const v=row.memory_value;
  if(!fresh(v.checked_at,now,30*24*60*60*1000)||v.product!=='AUTOMATION'||v.candidate_only!==true||
    v.concurrent_duplicate_before!==true||v.concurrent_duplicate_after!==false||
    v.functional_checks_passed!==4||v.existing_selftest_passed!==true||
    typeof v.candidate_sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.candidate_sha256))return null;
  // A lesson is not evidence that the current project or production code is fixed.
  return {verify_concurrent_execution:true,verify_duplicate_prevention:true,
    verify_rollback:true,require_deployed_version_evidence:true};
}

export function normalizeInstalledLesson(row,now=Date.now()){
  if(!obj(row)||row.agent!=='DEVELOPER'||row.memory_key!=='installed-automation-qa-v1'||row.origin!=='gaia-installed-product-qa-v1'||!obj(row.memory_value))return null;
  const v=row.memory_value,c=v.concurrency,f=v.functional,r=v.crash_recovery;
  if(!fresh(v.checked_at,now,2*60*60*1000)||v.product!=='AUTOMATION'||v.scope!=='installed_engine_isolated_fixtures'||v.ok!==true||
    v.customer_delivery_verified!==false||v.crash_recovery_verified!==true||v.existing_selftest_passed!==true||
    typeof v.installed_sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.installed_sha256)||
    !obj(c)||c.history_entries!==1||c.ledger_entries!==1||!Array.isArray(c.outcomes)||c.outcomes.length!==2||c.outcomes[0]!=='completed'||c.outcomes[1]!=='duplicate'||
    !obj(f)||!['csv_totals','html_escaping','no_overwrite','path_scope'].every(k=>f[k]===true)||!obj(r))return null;
  const keys=['.workflow-pending.json','idempotency_ledger.json','run_history.jsonl'];
  if(Object.keys(r).length!==3||!keys.every(k=>obj(r[k])&&r[k].history===1&&r[k].ledger===1&&r[k].pending===false))return null;
  return {verify_interrupted_execution:true,verify_durable_recovery:true,verify_history_ledger_consistency:true,require_customer_specific_validation:true};
}
