import { useEffect, useState } from "react";
import StripeWindowsCheckout from "./StripeWindowsCheckout";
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
    {id:"free",name:"Free",amount:"R$ 0",audience:"Para começar sem pagar",
      description:"Organize suas campanhas e conheça o GAIA no seu computador.",
      features:[
        "Central de campanhas: visão geral e acompanhamento dos registros locais.",
        "Planejamento, criação e edição de rascunhos.",
        "Cadastro e verificação de conexões às APIs, conforme credenciais e permissões.",
        "Configurações locais e cópias de recuperação disponíveis no aplicativo."
      ],
      limitation:"Não inclui IA/mensagens premium, inventário externo, publicadores nativos ou operações unificadas."},
    {id:"starter",name:"Starter",amount:"R$ 39,90",audience:"Para criar com apoio de IA",
      description:"Free + assistência inteligente e mensagens.",
      features:[
        "Todos os recursos do plano Free.",
        "Assistente de IA com chaves e créditos das APIs do próprio cliente.",
        "Ferramentas de mensagens com integrações e permissões configuradas.",
        "Revisão humana e autorização antes de ações externas suportadas."
      ],
      limitation:"Não inclui Inventário externo, Publicadores nativos ou Operações unificadas."},
    {id:"pro",name:"Pro",amount:"R$ 79,90",audience:"Para administrar anúncios",
      description:"Starter + leitura externa e publicação nativa onde houver suporte.",
      features:[
        "Todos os recursos dos planos Free e Starter.",
        "Inventário externo: consulta de campanhas em Meta Ads, Google Ads e Pinterest Ads.",
        "Publicadores nativos: configurar, revisar e solicitar publicação, pausa, retomada e métricas nos formatos suportados.",
        "Acompanhamento das consultas e dos estados de campanha observados."
      ],
      limitation:"Cada operação externa depende de conta verificada, API autorizada e disponibilidade do provedor. Não inclui Operações unificadas em lote."},
    {id:"studio",name:"Studio",amount:"R$ 159,90",audience:"Para operar múltiplas contas",
      description:"Pro + gestão unificada de campanhas e contas autorizadas.",
      features:[
        "Todos os recursos Free, Starter e Pro.",
        "Operações unificadas em lote para até 20 planos por revisão.",
        "Pausar, retomar, alterar orçamentos diários e sincronizar métricas nas contas Meta e Google vinculadas.",
        "Revisão com aprovação explícita e acompanhamento de falhas e estados incertos."
      ],
      limitation:"Não publica nem altera anúncios automaticamente. Cada lote exige revisão, permissão e confirmação do usuário."}
  ] as const;
  return (
    <article className="card" aria-labelledby="plan-benefits-title">
      <p className="eyebrow">{t(local?"GAIA WINDOWS":"GAIA ONLINE")}</p>
      <h2 id="plan-benefits-title">GAIA Free e Premium</h2>
      <p>{local
        ? "Use o GAIA gratuitamente. A assinatura mensal Starter, Pro ou Studio utilizará exclusivamente o Checkout hospedado no Stripe, após a homologação financeira e a ativação segura das licenças."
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
            <small>{plan.id==="free"?"Gratuito":"Valor mensal previsto; contratação em homologação"}</small>
            <p className="eyebrow">{plan.audience}</p>
            <p>{plan.description}</p>
            <h3>O que está incluído</h3>
            <ul className="gaia-plan-features">
              {plan.features.map(feature=><li key={feature}>{feature}</li>)}
            </ul>
            <p className="muted"><strong>Limites:</strong> {plan.limitation}</p>
            {local && plan.id!=="free" &&
              <a className="btn btn-primary" href="#gaia-stripe-checkout"
                onClick={()=>window.dispatchEvent(new CustomEvent("gaia-select-plan",{detail:{plan:plan.id}}))}>
                {tier===plan.id?"Seu plano atual":"Escolher "+plan.name}
              </a>}
            {local && plan.id==="free" && <span className="muted">Disponível sem compra</span>}
          </section>
        ))}
      </div>
      <p className="muted">
        Os valores informados para os planos Premium correspondem a mensalidades planejadas, não a uma oferta de cobrança já habilitada.
        O Stripe é o único provedor previsto para novas assinaturas Windows. A liberação depende da confirmação financeira no servidor e da licença assinada e validada.
        O plano GAIA não inclui verba de anúncios, créditos de IA nem taxas de terceiros. As integrações externas dependem de permissão e disponibilidade dos provedores.
      </p>
      {local && (
        <>
          <h3>Contratação e ativação</h3>
          <p>O pagamento será realizado exclusivamente no site seguro do Stripe, fora do aplicativo. A assinatura mensal e a ativação Premium só serão liberadas depois de uma confirmação financeira verificável e da emissão de licença assinada. Enquanto a homologação não terminar, o modo Free permanece disponível.</p>
          <StripeWindowsCheckout />
          <p className="muted">O Stripe ainda está em homologação na GAIA 1.6. Nenhuma compra será iniciada sem autorização do backend. Serviços externos, publicidade e consumo de APIs podem ter custos adicionais.</p>
        </>
      )}
    </article>
  );
}
