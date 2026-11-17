import {useEffect,useState} from "react";
import {api,type Schemas} from "../api/product";
import {adConnectionNames,isAdConnection} from "../api/ad-connections";
import {commerceAllowed,activeCommerceTier} from "./commerceAccess";
import Dashboard from "./Dashboard";
import Campaigns from "./Campaigns";
import NativeCampaigns from "./NativeCampaigns";
import Operations from "./Operations";
import Connections from "./Connections";

type Area="overview"|"drafts"|"publishers"|"operations"|"connections";
const areas:{id:Area;name:string;minimum:"free"|"pro"|"studio"}[]=[
  {id:"overview",name:"Visão geral",minimum:"free"},
  {id:"drafts",name:"Rascunhos",minimum:"free"},
  {id:"publishers",name:"Publicadores",minimum:"pro"},
  {id:"operations",name:"Gestão em lote",minimum:"studio"},
  {id:"connections",name:"Contas conectadas",minimum:"free"}
];
const providers:{key:string;name:string}[]=[
  {key:"meta",name:"Meta Ads"},
  {key:"google_ads",name:"Google Ads"},
  ...Object.entries(adConnectionNames).map(([key,name])=>({key,name}))
];

export default function CampaignCenter({
  workspace,onOpenStudio
}:{
  workspace:Schemas["Workspace"];
  onOpenStudio:(id:string)=>void;
}) {
  const [area,setArea]=useState<Area>("overview");
  const [connections,setConnections]=useState<Schemas["Integration"][]>([]);
  const [connectionError,setConnectionError]=useState(false);
  const [checking,setChecking]=useState(false);
  const [reload,setReload]=useState(0);
  const [tier,setTier]=useState(()=>activeCommerceTier());
  useEffect(()=>{
    const update=()=>setTier(activeCommerceTier());
    window.addEventListener("gaia-commerce-entitlement-changed",update);
    return ()=>window.removeEventListener("gaia-commerce-entitlement-changed",update);
  },[]);
  useEffect(()=>{
    let alive=true;
    setChecking(true);
    void api<"IntegrationList">("/workspaces/"+workspace.id+"/integrations")
      .then(response=>{
        if(!alive)return;
        setConnections(response.items);
        setConnectionError(false);
      })
      .catch(()=>{if(alive)setConnectionError(true);})
      .finally(()=>{if(alive)setChecking(false);});
    return ()=>{alive=false;};
  },[workspace.id,reload]);

  const connected=connections.filter(x=>
    (x.provider==="meta"||x.provider==="google_ads"||isAdConnection(x.provider)) &&
    x.status==="connected").length;
  const total=connections.filter(x=>x.provider==="meta"||
    x.provider==="google_ads"||isAdConnection(x.provider)).length;
  const current=areas.find(x=>x.id===area)!;
  return (
    <section className="stack" aria-label="Central de campanhas multicanal">
      <header className="page-heading">
        <div>
          <p className="eyebrow">GAIA · CAMPANHAS MULTIPLATAFORMA</p>
          <h1>Central de campanhas</h1>
          <p>Planeje, revise, publique onde houver integração verificada e acompanhe ações em um só painel, sem alternar de site.</p>
        </div>
        <button type="button" className="secondary" disabled={checking}
          onClick={()=>setReload(x=>x+1)}>Atualizar conexões</button>
      </header>
      <div className="dashboard-summary" aria-label="Resumo das contas integradas">
        <div className="card"><strong>{connected}</strong><p>Conexões verificadas</p></div>
        <div className="card"><strong>{total}</strong><p>Conexões de anúncios cadastradas</p></div>
        <div className="card"><strong>{tier.toUpperCase()}</strong><p>Plano comercial atual</p></div>
      </div>
      {connectionError && <p className="notice" role="alert">
        Não foi possível consultar as conexões. Os dados anteriores podem estar desatualizados.
      </p>}
      <div className="card">
        <h2>Plataformas de publicidade</h2>
        <div className="license-plan-grid">
          {providers.map(provider=>{
            const matches=connections.filter(x=>x.provider===provider.key);
            const verified=matches.filter(x=>x.status==="connected").length;
            return <article key={provider.key} className="license-plan-card">
              <strong>{provider.name}</strong>
              <p className="muted">{verified>0
                ?verified+" conexão(ões) verificada(s)"
                :matches.length>0
                  ?matches.length+" cadastrada(s), sem validação ativa"
                  :"Nenhuma conta verificada"}
              </p>
              <button type="button" className="secondary" onClick={()=>setArea("connections")}>
                Gerenciar conexão
              </button>
            </article>;
          })}
        </div>
        <p className="muted">
          Conexão cadastrada não significa autorização para publicar. As operações e métricas
          dependem de permissão real da API, recursos disponíveis e aprovação do usuário.
          Dados ausentes não são tratados como gasto zero.
        </p>
      </div>
      <div role="tablist" aria-label="Ferramentas da central de campanhas" className="actions">
        {areas.map(item=><button key={item.id} type="button" role="tab"
          aria-selected={area===item.id} className={area===item.id?"nav-item active":"secondary"}
          onClick={()=>setArea(item.id)}>
          {item.name}{item.minimum!=="free"?" · "+item.minimum.toUpperCase():""}
        </button>)}
      </div>
      <div role="tabpanel" aria-label={current.name}>
        {!commerceAllowed(current.minimum) ? (
          <div className="card">
            <h2>Recurso do plano {current.minimum.toUpperCase()}</h2>
            <p>Esta área exige um plano Premium ativo confirmado pelo servidor GAIA. O modo Free mantém o painel e os rascunhos disponíveis.</p>
            <button type="button" className="secondary" onClick={()=>setArea("overview")}>Voltar ao painel gratuito</button>
          </div>
        ) : area==="overview" ? (
          <Dashboard workspace={workspace} onOpen={onOpenStudio}
            onConnections={()=>setArea("connections")}/>
        ) : area==="drafts" ? <Campaigns workspace={workspace}/>
          : area==="publishers" ? <NativeCampaigns workspace={workspace}/>
          : area==="operations" ? <Operations workspace={workspace} onOpen={onOpenStudio}/>
          : <Connections workspace={workspace}/>
        }
      </div>
    </section>
  );
}
