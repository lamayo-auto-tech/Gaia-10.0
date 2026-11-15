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
