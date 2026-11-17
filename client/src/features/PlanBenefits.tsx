import { useEffect, useState } from "react";
import CommerceAccount from "./CommerceAccount";
import { activeCommerceTier } from "./commerceAccess";
import { t } from "../i18n";

/** Display only. The private server verifies each premium authorization. */
export default function PlanBenefits({
  deployment,
}: {
  deployment:"web"|"desktop";
}) {
  const local=deployment==="desktop";
  const [tier,setTier]=useState(()=>activeCommerceTier());
  useEffect(()=>{
    const update=()=>setTier(activeCommerceTier());
    window.addEventListener("gaia-commerce-entitlement-changed",update);
    const timer=setInterval(update,60_000);
    return ()=>{
      window.removeEventListener("gaia-commerce-entitlement-changed",update);
      clearInterval(timer);
    };
  },[]);
  const plans=[
    {id:"free",name:"Free",amount:"R$ 0",
      description:"Painel, rascunhos, organização e configurações locais",
      features:"Sem cobrança; recursos premium ficam bloqueados"},
    {id:"starter",name:"Starter",amount:"R$ 39,90",
      description:"Assistente de IA e mensagens, com suas próprias chaves de API",
      features:"Inclui todos os recursos Free"},
    {id:"pro",name:"Pro",amount:"R$ 79,90",
      description:"Inventário de anúncios e publicadores nativos",
      features:"Inclui Starter e Free"},
    {id:"studio",name:"Studio",amount:"R$ 159,90",
      description:"Operações unificadas entre campanhas e contas",
      features:"Inclui Pro, Starter e Free"}
  ] as const;
  return (
    <article className="card" aria-labelledby="plan-benefits-title">
      <p className="eyebrow">{t(local?"GAIA WINDOWS":"GAIA ONLINE")}</p>
      <h2 id="plan-benefits-title">GAIA Free e Premium</h2>
      <p>{local
        ? "Use o GAIA gratuitamente para organizar seus trabalhos. Escolha um plano quando quiser desbloquear recursos premium. O pagamento é processado pelo PicPay, fora do aplicativo."
        : "Consulte as condições dos planos GAIA Windows. A cobrança da versão web é gerenciada separadamente."
      }</p>
      {local && (
        <p role="status" className="notice">
          Seu acesso atual: <strong>{tier.toUpperCase()}</strong>.
          {tier==="free"
            ?" Sem pagamento, você continua com painel, rascunhos e configurações."
            :" O acesso premium depende da validade confirmada no servidor GAIA."}
        </p>
      )}
      <div className="license-plan-grid" aria-label="Comparar planos GAIA">
        {plans.map(plan=>(
          <section className="license-plan-card" key={plan.id}>
            <p className="eyebrow">GAIA {plan.name}</p>
            <strong>{plan.amount}</strong>
            <small>{plan.id==="free"?"Gratuito":"30 dias de acesso pré-pago"}</small>
            <p>{plan.description}</p>
            <p className="muted">{plan.features}</p>
            {local && plan.id!=="free" &&
              <a className="btn btn-primary" href="#gaia-commerce-account">
                {tier===plan.id?"Seu plano atual":"Escolher "+plan.name}
              </a>}
            {local && plan.id==="free" && <span className="muted">Disponível sem compra</span>}
          </section>
        ))}
      </div>
      {local && (
        <>
          <h3>Contratação e ativação</h3>
          <p>Entre com sua conta comercial, selecione o plano e aceite os termos. Após a confirmação do PicPay pelo servidor, o GAIA libera os recursos premium correspondentes. A contratação é avulsa: não há renovação automática.</p>
          <CommerceAccount />
          <p className="muted">O preço do plano não inclui verba de anúncios nem créditos de API de terceiros. Não são realizadas campanhas ou cobranças automaticamente.</p>
        </>
      )}
    </article>
  );
}
