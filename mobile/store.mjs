// GAIA Mobile local-first records. No credentials, payments or remote sync.
export const STORAGE_KEY = "gaia.mobile.projects.v1";
export const PLAN_STATES = Object.freeze(["rascunho", "planejado", "em andamento", "concluido"]);
export const PLATFORMS = Object.freeze(["Meta Ads", "Google Ads", "TikTok Ads", "Spotify Ads", "Outra"]);
const MAX_ITEMS=100, MAX_JSON_BYTES=102400;
const clean=(v,max)=>String(v??"").trim().slice(0,max);
function normalizedRecord(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("GAIA_RECORD_INVALID");
  const name=clean(raw.name,120), objective=clean(raw.objective,280),
    platform=clean(raw.platform,32),state=clean(raw.state,24);
  const budget=Number(raw.budget);
  if(!name||!PLATFORMS.includes(platform)||!PLAN_STATES.includes(state)||
      !Number.isFinite(budget)||budget<0||budget>100000000)
    throw Error("GAIA_RECORD_INVALID");
  const id=clean(raw.id,72);
  if(!/^[A-Za-z0-9-]{8,72}$/.test(id))throw Error("GAIA_ID_INVALID");
  const createdAt=new Date(raw.createdAt);
  if(!Number.isFinite(createdAt.getTime()))throw Error("GAIA_DATE_INVALID");
  return {id,name,objective,platform,state,budget,
    createdAt:createdAt.toISOString()};
}
export function validateArchive(input){
  if(!input||input.schema!=="gaia-mobile-v1"||!Array.isArray(input.projects)||
     input.projects.length>MAX_ITEMS)throw Error("GAIA_ARCHIVE_INVALID");
  const projects=input.projects.map(normalizedRecord);
  if(new Set(projects.map(p=>p.id)).size!==projects.length)
    throw Error("GAIA_DUPLICATE_ID");
  return {schema:"gaia-mobile-v1",projects};
}
export function readProjects(storage){
  try{
    const raw=storage.getItem(STORAGE_KEY);
    if(!raw)return [];
    if(raw.length>MAX_JSON_BYTES)return [];
    return validateArchive(JSON.parse(raw)).projects;
  }catch{return [];}
}
export function saveProjects(storage,projects){
  const checked=validateArchive({schema:"gaia-mobile-v1",projects});
  const data=JSON.stringify(checked);
  if(data.length>MAX_JSON_BYTES)throw Error("GAIA_STORAGE_LIMIT");
  storage.setItem(STORAGE_KEY,data);
  return checked.projects;
}
export function createProject(storage,input,id,now=new Date()){
  if(typeof id!=="string")throw Error("GAIA_ID_INVALID");
  const project=normalizedRecord({...input,id,createdAt:now.toISOString()});
  const existing=readProjects(storage);
  if(existing.length>=MAX_ITEMS)throw Error("GAIA_PROJECT_LIMIT");
  return saveProjects(storage,[project,...existing]);
}
/** Edit a saved plan without changing its identity, creation date, or review status. */
export function updateProject(storage,id,changes){
  if(!changes||typeof changes!=="object"||Array.isArray(changes))
    throw Error("GAIA_RECORD_INVALID");
  const existing=readProjects(storage);
  const previous=existing.find(p=>p.id===id);
  if(!previous)throw Error("GAIA_NOT_FOUND");
  const updated=normalizedRecord({
    ...previous,
    name:changes.name??previous.name,
    objective:changes.objective??previous.objective,
    platform:changes.platform??previous.platform,
    budget:changes.budget??previous.budget,
    id:previous.id,state:previous.state,createdAt:previous.createdAt
  });
  return saveProjects(storage,existing.map(p=>p.id===id?updated:p));
}
export function setProjectState(storage,id,state){
  if(!PLAN_STATES.includes(state))throw Error("GAIA_STATE_INVALID");
  const existing=readProjects(storage);
  if(!existing.some(x=>x.id===id))throw Error("GAIA_NOT_FOUND");
  return saveProjects(storage,existing.map(x=>x.id===id?{...x,state}:x));
}
export function removeProject(storage,id){
  return saveProjects(storage,readProjects(storage).filter(x=>x.id!==id));
}
export function importArchive(storage,rawText){
  if(typeof rawText!=="string"||rawText.length>MAX_JSON_BYTES)
    throw Error("GAIA_ARCHIVE_TOO_LARGE");
  const validated=validateArchive(JSON.parse(rawText));
  return saveProjects(storage,validated.projects);
}
export function exportArchive(storage){
  return JSON.stringify({schema:"gaia-mobile-v1",projects:readProjects(storage)},null,2);
}
export function projectTotals(projects){
  return {total:projects.length,active:projects.filter(p=>p.state==="em andamento").length,
    budget:projects.reduce((sum,p)=>sum+p.budget,0)};
}
