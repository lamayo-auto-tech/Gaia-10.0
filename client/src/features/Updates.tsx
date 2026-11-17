import {useEffect,useState} from "react";

type UpdateState =
  | {status:"no_approved_release";currentVersion:string}
  | {status:"current";currentVersion:string}
  | {status:"unavailable";currentVersion:string}
  | {status:"available";currentVersion:string;version:string;notes?:string};
interface GaiaUpdateBridge {
  check:()=>Promise<UpdateState>;
  onAvailable:(callback:(result:Extract<UpdateState,{status:"available"}>)=>void)=>()=>void;
}
declare global {
  interface Window { gaiaUpdates?:GaiaUpdateBridge; }
}
export const gaiaUpdatePage =
  "https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/";

export default function Updates(){
  const [result,setResult]=useState<UpdateState>();
  const [checking,setChecking]=useState(false);
  useEffect(()=>{
    return window.gaiaUpdates?.onAvailable(setResult);
  },[]);
  if(!window.gaiaUpdates)return null;
  const check=async()=>{
    setChecking(true);
    try{setResult(await window.gaiaUpdates!.check());}
    catch{setResult({status:"unavailable",currentVersion:""});}
    finally{setChecking(false);}
  };
  return <article className="card">
    <h2>Atualizações do GAIA</h2>
    <p>O GAIA verifica novas versões oficiais ao abrir e, enquanto estiver em execução,
       a cada seis horas. Nenhum arquivo é instalado sem sua autorização.</p>
    <button type="button" disabled={checking} onClick={()=>void check()}>
      {checking?"Procurando atualização…":"Verificar atualizações"}
    </button>
    {result && <div role="status" className="notice">
      {result.status==="available"
        ? <><strong>Nova versão do GAIA disponível: {result.version}</strong>
            <p>{result.notes||"Há uma atualização homologada disponível."}</p>
            <a href={gaiaUpdatePage} target="_blank" rel="noopener noreferrer">
              Consultar atualização no site oficial
            </a>
          </>
        : result.status==="current"
          ? <p>Você já está na versão oficial mais recente.</p>
          : result.status==="no_approved_release"
            ? <p>Nenhuma atualização homologada foi publicada para instalação.</p>
            : <p>Não foi possível verificar atualizações. Confira sua internet e tente novamente.</p>}
    </div>}
  </article>;
}
