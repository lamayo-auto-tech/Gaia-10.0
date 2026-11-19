import test from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY,readProjects,createProject,updateProject,setProjectState,removeProject,
  importArchive,exportArchive,validateArchive,projectTotals
} from "../../mobile/store.mjs";
function store(){
  const map=new Map();
  return {getItem:key=>map.get(key)??null,setItem:(key,val)=>map.set(key,val)};
}
const id="123e4567-e89b-42d3-a456-426614174001",now=new Date("2026-11-18T19:00:00.000Z");
const project={name:"Campanha de Novembro",platform:"Meta Ads",
  budget:125.5,objective:"Divulgar uma promoção",state:"rascunho"};

test("offline campaign storage creates, edits and deletes safely",()=>{
  const s=store();
  const created=createProject(s,project,id,now);
  assert.equal(created.length,1);
  assert.equal(created[0].budget,125.5);
  assert.equal(created[0].createdAt,now.toISOString());
  assert.equal(s.getItem(STORAGE_KEY)!==null,true);
  assert.equal(readProjects(s)[0].name,"Campanha de Novembro");
  const active=setProjectState(s,id,"em andamento");
  assert.equal(active[0].state,"em andamento");
  assert.deepEqual(projectTotals(active),{total:1,active:1,budget:125.5});
  removeProject(s,id);
  assert.deepEqual(readProjects(s),[]);
});
test("backup roundtrip survives local export and import",()=>{
  const local=store(),second=store();
  createProject(local,project,id,now);
  const backup=exportArchive(local);
  assert.deepEqual(importArchive(second,backup),readProjects(local));
});
test("reject invalid platforms, status, costs, IDs and unsafe inputs",()=>{
  for(const changes of [
    {budget:-1},{budget:Infinity},{budget:1000000000},
    {platform:"Stripe Billing"},{platform:"<script>"},
    {state:"paid"},{name:""}
  ]){
    const s=store();
    assert.throws(()=>createProject(s,{...project,...changes},id,now));
    assert.equal(s.getItem(STORAGE_KEY),null);
  }
  assert.throws(()=>createProject(store(),project,"bad-id",now));
  assert.throws(()=>setProjectState(store(),id,"paid"));
});
test("archives reject duplicates, unknown schemas and oversized payloads",()=>{
  const s=store();
  const one=createProject(s,project,id,now)[0];
  assert.throws(()=>validateArchive({schema:"wrong",projects:[]}));
  assert.throws(()=>validateArchive({schema:"gaia-mobile-v1",projects:[one,one]}));
  assert.throws(()=>importArchive(s,"x".repeat(103000)),/GAIA_ARCHIVE_TOO_LARGE/);
  assert.throws(()=>importArchive(s,"not-json"));
  assert.equal(readProjects(s).length,1);
});
test("stored corrupt JSON fails closed rather than executing or exposing data",()=>{
  const s=store();
  s.setItem(STORAGE_KEY,"malformed");
  assert.deepEqual(readProjects(s),[]);
  s.setItem(STORAGE_KEY,JSON.stringify({schema:"gaia-mobile-v1",projects:[
    {...project,id:"missing-date",createdAt:"invalid"}
  ]}));
  assert.deepEqual(readProjects(s),[]);
});
test("record name is rendered by textContent, not injected into HTML",async()=>{
  const {readFile}=await import("node:fs/promises");
  const {fileURLToPath}=await import("node:url");
  const app=await readFile(fileURLToPath(new URL("../../mobile/app.js",import.meta.url)),"utf8");
  assert.match(app,/item\.textContent=text/);
  assert.doesNotMatch(app,/\.innerHTML\s*=/);
  assert.doesNotMatch(app,/localStorage\.setItem\(["'](?:token|secret|password)/i);
});

test("edit existing campaign while preserving ID, date, state and other records",()=>{
  const s=store();
  createProject(s,project,id,now);
  const otherId="123e4567-e89b-42d3-a456-426614174002";
  createProject(s,{...project,name:"Outra campanha"},otherId,now);
  setProjectState(s,id,"planejado");
  const before=readProjects(s);
  const updated=updateProject(s,id,{
    name:"Nova campanha",objective:"Novo objetivo",
    platform:"Google Ads",budget:287.75,
    state:"concluido",id:"xxxxxxxx",createdAt:"2035-01-01"
  });
  const changed=updated.find(x=>x.id===id);
  assert.equal(changed.id,id);
  assert.equal(changed.state,"planejado");
  assert.equal(changed.createdAt,now.toISOString());
  assert.equal(changed.name,"Nova campanha");
  assert.equal(changed.objective,"Novo objetivo");
  assert.equal(changed.platform,"Google Ads");
  assert.equal(changed.budget,287.75);
  assert.deepEqual(updated.find(x=>x.id===otherId),before.find(x=>x.id===otherId));
  assert.equal(readProjects(s).length,2);
});
test("invalid edits preserve previously saved campaigns",()=>{
  const s=store();
  createProject(s,project,id,now);
  const snapshot=s.getItem(STORAGE_KEY);
  for(const edits of [
    {platform:"Stripe Payments"},{budget:-20},{budget:Infinity},
    {name:""},{state:"paid",budget:1e12}
  ]){
    assert.throws(()=>updateProject(s,id,edits));
    assert.equal(s.getItem(STORAGE_KEY),snapshot);
  }
  assert.throws(()=>updateProject(s,"123e4567-e89b-42d3-a456-426614174099",{name:"X"}),/GAIA_NOT_FOUND/);
  assert.equal(s.getItem(STORAGE_KEY),snapshot);
});
test("mobile UI exposes accessible offline search and editing",async()=>{
  const {readFile}=await import("node:fs/promises");
  const {fileURLToPath}=await import("node:url");
  const html=await readFile(fileURLToPath(new URL("../../mobile/index.html",import.meta.url)),"utf8");
  const app=await readFile(fileURLToPath(new URL("../../mobile/app.js",import.meta.url)),"utf8");
  assert.match(html,/id="search"/);
  assert.match(html,/id="cancel-edit"/);
  assert.match(html,/id="save-project"/);
  assert.match(app,/search\.addEventListener\("input",render\)/);
  assert.match(app,/updateProject\(storage,editingId,readForm\(\)\)/);
  assert.match(app,/form\.scrollIntoView/);
});
