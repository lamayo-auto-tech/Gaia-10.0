import {
  readProjects,createProject,updateProject,setProjectState,removeProject,importArchive,exportArchive,
  projectTotals,PLAN_STATES,PLATFORMS
} from "./store.mjs";

const $=id=>document.getElementById(id);
const storage=(()=>{
  try {
    const native=window.localStorage;
    native.getItem("gaia.mobile.projects.v1");
    return native;
  } catch {
    return {
      getItem(){return null;},
      setItem(){throw Error("GAIA_STORAGE_UNAVAILABLE");}
    };
  }
})();
const money=amount=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(amount);
const form=$("project-form"),list=$("project-list"),empty=$("empty-state");
const status=$("notice"),filter=$("filter"),search=$("search");
let editingId=null;
function notice(message,isError=false){
  status.textContent=message;
  status.dataset.error=isError?"true":"false";
  status.hidden=false;
}
function element(tag,cls,text){
  const item=document.createElement(tag);
  if(cls)item.className=cls;
  if(text!==undefined)item.textContent=text;
  return item;
}
function render(){
  const projects=readProjects(storage),totals=projectTotals(projects);
  $("total-projects").textContent=String(totals.total);
  $("active-projects").textContent=String(totals.active);
  $("total-budget").textContent=money(totals.budget);
  list.replaceChildren();
  const term=search.value.trim().toLocaleLowerCase("pt-BR");
  const filtered=projects.filter(p=>(!filter.value||p.state===filter.value)&&
    (!term||[p.name,p.platform,p.objective].some(v=>
      v.toLocaleLowerCase("pt-BR").includes(term))));
  empty.hidden=filtered.length>0;
  for(const p of filtered){
    const card=element("article","project-card");
    const top=element("div","project-top");
    const heading=element("div","project-heading");
    heading.append(element("strong","project-title",p.name),
      element("small","project-platform",p.platform));
    top.append(heading,element("span","state-tag",p.state));
    card.append(top);
    if(p.objective)card.append(element("p","project-objective",p.objective));
    const footer=element("div","project-footer");
    footer.append(element("span","project-budget",money(p.budget)));
    const select=element("select","project-state");
    select.setAttribute("aria-label","Estado da campanha "+p.name);
    for(const state of PLAN_STATES){
      const opt=element("option","",state);
      opt.value=state;
      if(state===p.state)opt.selected=true;
      select.append(opt);
    }
    select.addEventListener("change",()=>{
      try{setProjectState(storage,p.id,select.value);render();}
      catch{notice("Não foi possível atualizar esta campanha.",true);}
    });
    const edit=element("button","edit-project","Editar");
    edit.type="button";
    edit.setAttribute("aria-label","Editar campanha "+p.name);
    edit.addEventListener("click",()=>startEdit(p));
    const del=element("button","delete-project","Excluir");
    del.type="button";
    del.setAttribute("aria-label","Excluir campanha "+p.name);
    del.addEventListener("click",()=>{
      if(!window.confirm("Excluir a campanha "+p.name+" deste dispositivo?"))return;
      try{
        removeProject(storage,p.id);
        if(editingId===p.id)cancelEdit();
        render();notice("Campanha excluída deste dispositivo.");
      }
      catch{notice("Não foi possível excluir a campanha.",true);}
    });
    footer.append(select,edit,del);card.append(footer);list.append(card);
  }
}
function cancelEdit(){
  editingId=null;
  form.reset();
  $("create-heading").textContent="Nova campanha";
  $("save-project").firstChild.textContent="Salvar rascunho ";
  $("cancel-edit").hidden=true;
}
function startEdit(project){
  editingId=project.id;
  for(const [name,value] of Object.entries({
    name:project.name,objective:project.objective,
    platform:project.platform,budget:project.budget
  })){
    const field=form.elements.namedItem(name);
    if(field)field.value=String(value);
  }
  $("create-heading").textContent="Editar campanha";
  $("save-project").firstChild.textContent="Salvar alterações ";
  $("cancel-edit").hidden=false;
  form.scrollIntoView({behavior:"smooth",block:"start"});
  form.elements.namedItem("name")?.focus();
}
function readForm(){
  const data=new FormData(form);
  const name=String(data.get("name")??"");
  const objective=String(data.get("objective")??"");
  const platform=String(data.get("platform")??"");
  const budget=Number(data.get("budget"));
  return {name,objective,platform,budget,state:"rascunho"};
}
for(const platform of PLATFORMS){
  const option=element("option","",platform);
  option.value=platform;$("platform").append(option);
}
for(const state of ["",...PLAN_STATES]){
  const option=element("option","",state||"Todos os estados");
  option.value=state;filter.append(option);
}
filter.addEventListener("change",render);
search.addEventListener("input",render);
$("cancel-edit").addEventListener("click",cancelEdit);
form.addEventListener("submit",e=>{
  e.preventDefault();
  if(!form.reportValidity())return;
  try{
    const wasEditing=Boolean(editingId);
    if(editingId)updateProject(storage,editingId,readForm());
    else createProject(storage,readForm(),crypto.randomUUID());
    cancelEdit();render();
    notice(wasEditing?"Campanha atualizada neste dispositivo.":"Rascunho salvo neste dispositivo.");
  }catch{notice("Confira os dados ou o espaço disponível neste dispositivo.",true);}
});
$("export-button").addEventListener("click",()=>{
  const json=exportArchive(storage);
  if(typeof window.gaiaMac?.saveBackup==="function"){
    void window.gaiaMac.saveBackup(json)
      .then(saved=>{
        if(saved)notice("Backup salvo no local escolhido.");
      })
      .catch(()=>notice("Não foi possível salvar o backup.",true));
    return;
  }
  const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
  const a=element("a");a.href=url;
  a.download="gaia-mobile-backup-"+new Date().toISOString().slice(0,10)+".json";
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  notice("Cópia de segurança preparada. Guarde o arquivo em local seguro.");
});
$("import-button").addEventListener("click",()=>$("import-file").click());
$("import-file").addEventListener("change",async e=>{
  const file=e.target.files?.[0];
  e.target.value="";
  if(!file)return;
  if(file.size>102400){notice("Arquivo muito grande.",true);return;}
  try{
    const raw=await file.text();
    if(readProjects(storage).length &&
       !window.confirm("Substituir os rascunhos atuais pelo backup selecionado?"))return;
    importArchive(storage,raw);render();notice("Rascunhos recuperados deste backup.");
  }catch{notice("O arquivo não é um backup válido do GAIA Mobile.",true);}
});
const install=$("install-button");
let installEvent=null;
window.addEventListener("beforeinstallprompt",e=>{
  e.preventDefault();installEvent=e;install.hidden=false;
});
install.addEventListener("click",async()=>{
  if(!installEvent)return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent=null;install.hidden=true;
});
window.addEventListener("appinstalled",()=>{install.hidden=true;});
const secure=location.protocol==="https:"||location.hostname==="localhost";
if(secure&&"serviceWorker" in navigator){
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("./service-worker.js",{scope:"./"}).catch(()=>{});
  });
}
render();
