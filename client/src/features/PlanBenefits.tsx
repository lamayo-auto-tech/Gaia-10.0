import CommerceAccount from "./CommerceAccount";
import { t } from "../i18n";

/** Public plan information only. Never grants access or simulates a payment. */
export default function PlanBenefits({
  deployment,
}: {
  deployment: "web" | "desktop";
}) {
  const local = deployment === "desktop";
  const benefits = [
    "Organize campanhas e rascunhos em um único espaço de trabalho.",
    "Conecte plataformas de anúncios autorizadas e consulte os recursos disponíveis.",
    "Revise e aprove publicações antes de enviar às redes, com limites de orçamento.",
    "Acompanhe métricas por plataforma, moeda e período quando a API disponibilizar dados.",
    "Use assistentes de IA com suas próprias chaves e limites de consumo.",
    "Converse por voz com a IA em português, inglês ou espanhol, conforme acesso à API.",
    "Mantenha registros de auditoria e controles de acesso para sua equipe.",
  ];
  const plans = [
    { id: "free", name: "Free", amount: "R$ 0", description: "Uso local disponível" },
    { id: "starter", name: "Starter", amount: "R$ 39,90", description: "Para começar a organizar campanhas" },
    { id: "pro", name: "Pro", amount: "R$ 79,90", description: "Para trabalhar com mais frentes" },
    { id: "studio", name: "Studio", amount: "R$ 159,90", description: "Para equipes e projetos maiores" },
  ] as const;
  return (
    <article className="card" aria-labelledby="plan-benefits-title">
      <p className="eyebrow">{t(local ? "GAIA LOCAL" : "GAIA ONLINE")}</p>
      <h2 id="plan-benefits-title">{t("Vantagens da assinatura GAIA")}</h2>
      <p>
        {t(
          local
            ? "Conheça as vantagens do GAIA. A instalação Windows continua com uso local sem cobrança de assinatura nesta versão; contratação e ativação remota para desktop ainda não foram lançadas."
            : "Assinatura mensal por espaço de trabalho. As funções dependem das credenciais e permissões de cada plataforma."
        )}
      </p>
      <p className="notice" role="status">
        {t(
          "Planos pagos em preparação. Nenhum pagamento, licença ou renovação está ativo nesta versão."
        )}
      </p>
      {local && (
        <section aria-label={t("Como funcionará a assinatura no GAIA Windows")}>
          <h3>{t("Como funcionará a contratação pelo GAIA Windows")}</h3>
          <ol>
            <li>{t("Escolha seu plano no aplicativo instalado.")}</li>
            <li>{t("Confira o pagamento em ambiente protegido, quando disponível.")}</li>
            <li>{t("A licença será ativada somente após confirmação do pagamento pelo servidor.")}</li>
          </ol>
          <p>{t("Cada assinatura GAIA permite a ativação em 1 computador. Renovações e upgrades preservam o computador autorizado; outro dispositivo requer uma transferência aprovada.")}</p>
          <p className="muted">{t("Fluxo em preparação: os botões de assinatura permanecem desativados. Não há cobrança ou ativação nesta versão.")}</p>
        </section>
      )}
      {local && <CommerceAccount />}
      {local && (
        <section className="card" aria-label={t("Minha assinatura GAIA Windows")}>
          <p className="eyebrow">{t("MINHA ASSINATURA")}</p>
          <h3>{t("Conta e dispositivos")}</h3>
          <dl className="detail-grid">
            <div><dt>{t("Assinatura remota")}</dt><dd>{t("Ainda não ativada nesta versão")}</dd></div>
            <div><dt>{t("Limite de computadores")}</dt><dd>1</dd></div>
            <div><dt>{t("Validação de pagamento")}</dt><dd>{t("Aguardando integração")}</dd></div>
            <div><dt>{t("Troca de computador")}</dt><dd>{t("Exigirá autorização do titular")}</dd></div>
          </dl>
          <p className="muted">
            {t("Esta é uma prévia de interface. Os dados de conta, renovação e licença serão consultados no serviço remoto seguro depois da ativação e dos testes.")}
          </p>
        </section>
      )}
      <div className="license-plan-grid" aria-label={t("Planos disponíveis para consulta")}>
        {plans.map(plan => (
          <section key={plan.id} className="license-plan-card">
            <p className="eyebrow">GAIA {plan.name}</p>
            <strong>{plan.amount}</strong>
            <small>{plan.id === "free" ? t("Gratuito") : t("Valor mensal proposto")}</small>
            <p>{t(plan.description)}</p>
            <button
              type="button"
              disabled
              aria-label={
                plan.id === "free"
                  ? t("Free já disponível localmente")
                  : t("Assinatura ainda indisponível")
              }
            >
              {plan.id === "free"
                ? t("Free já disponível localmente")
                : t("Assinatura ainda indisponível")}
            </button>
          </section>
        ))}
      </div>
      <ul>
        {benefits.map(benefit => (
          <li key={benefit}>{t(benefit)}</li>
        ))}
      </ul>
      <p className="muted">
        {t(
          "A assinatura não inclui verba de publicidade nem créditos de API de terceiros. Resultados e disponibilidade dependem das plataformas conectadas."
        )}
      </p>
      {local && (
        <p className="notice" role="status">
          {t(
            "Pagamento do GAIA LOCAL ainda não disponível. Nenhuma cobrança ou ativação de licença será iniciada nesta tela."
          )}
        </p>
      )}
    </article>
  );
}
