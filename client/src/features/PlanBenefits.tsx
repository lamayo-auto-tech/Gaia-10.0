import { useEffect, useState } from "react";
import GuestWalletCheckout from "./GuestWalletCheckout";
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
        ? "Use o GAIA gratuitamente para organizar seus trabalhos. Os planos de 30 dias pré-pagos usam PicPay no navegador; a assinatura mensal Stripe está em homologação separada, também fora do aplicativo."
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
            <p className="eyebrow">{plan.audience}</p>
            <p>{plan.description}</p>
            <h3>O que está incluído</h3>
            <ul className="gaia-plan-features">
              {plan.features.map(feature=><li key={feature}>{feature}</li>)}
            </ul>
            <p className="muted"><strong>Limites:</strong> {plan.limitation}</p>
            {local && plan.id!=="free" &&
              <a className="btn btn-primary" href="#gaia-commerce-account"
                onClick={()=>window.dispatchEvent(new CustomEvent("gaia-select-plan",{detail:{plan:plan.id}}))}>
                {tier===plan.id?"Seu plano atual":"Escolher "+plan.name}
              </a>}
            {local && plan.id==="free" && <span className="muted">Disponível sem compra</span>}
          </section>
        ))}
      </div>
      <p className="muted">
        Os valores pré-pagos PicPay correspondem a 30 dias de acesso,
        sem renovação automática. A modalidade mensal Stripe continua indisponível comercialmente. O plano GAIA não inclui verba de mídia,
        créditos de IA ou taxas de terceiros. As integrações externas
        dependem de autorização do provedor; publicar ou sincronizar
        não é garantido sem uma conexão validada. A cobrança é externa
        via PicPay e a liberação exige confirmação do servidor.
      </p>
      {local && (
        <>
          <h3>Contratação e ativação</h3>
          <p>Escolha o plano e siga para o pagamento seguro no PicPay, sem criar conta comercial nem senha adicional. Uma sessão protegida identifica esta instalação. A liberação Premium depende do pagamento e da licença confirmados pelo servidor. Não há renovação automática.</p>
          <GuestWalletCheckout />
          <StripeWindowsCheckout />
          <p className="muted">O checkout PicPay de 30 dias e a assinatura mensal Stripe são modalidades diferentes. Stripe permanece em homologação e não será cobrado neste aplicativo enquanto o backend não validar o canal TEST e publicar autorização. O preço dos planos não inclui verba de anúncios nem créditos de API de terceiros.</p>
        </>
      )}
    </article>
  );
}
