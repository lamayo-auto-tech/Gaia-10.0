import { t } from "../i18n";
import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { date } from "./ui";
const publication = {
  confirmed: "Publicação confirmada",
  unconfirmed: "Resultado não confirmado",
  partial_resources: "Recursos parciais confirmados",
  not_confirmed: "Sem publicação confirmada",
};
const configuration = {
  paused: "Pausada",
  active: "Ativa",
  completed: "Encerrada",
  unknown: "Desconhecida",
  not_observed: "Não consultada",
};
const jobState = {
  queued: "Na fila",
  running: "Em execução",
  complete: "Concluída",
  failed: "Falhou",
  uncertain: "Resultado não confirmado",
  cancelled: "Cancelada",
};
export default function DestinationStatus({
  base,
  planId,
  version,
  revision,
}: {
  base: string;
  planId: string;
  version: number;
  revision: unknown;
}) {
  const [result, setResult] = useState<Schemas["CampaignDestinationList"]>(),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setResult(undefined);
    setFailed(false);
    void api<"CampaignDestinationList">(`${base}/plans/${planId}/destinations`)
      .then(data => {
        if (alive) setResult(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [base, planId, version, revision, retry]);
  return (
    <section className="ad-foundation" aria-label={t("Estado por plataforma")}>
      <h3>{t("Estado por plataforma")}</h3>
      {failed ? (
        <div role="alert">
          {t("Não foi possível consultar os destinos.")}{" "}
          <button className="quiet" onClick={() => setRetry(r => r + 1)}>
            {t("Consultar destinos novamente")}
          </button>
        </div>
      ) : !result ? (
        <p role="status">{t("Consultando destinos…")}</p>
      ) : (
        <div className="ad-platform-grid">
          {result.items.map(d => (
            <article className="card" key={d.id}>
              <h4>{d.provider === "meta" ? t("Meta Ads") : t("Google Ads")}</h4>
              <p className="pill">{t(publication[d.publication])}</p>
              <dl className="destination-facts">
                <dt>{t("Configuração")}</dt>
                <dd>{t(configuration[d.configuration])}</dd>
                <dt>{t("Moderação")}</dt>
                <dd>{t("Não consultada")}</dd>
                <dt>{t("Entrega de anúncios")}</dt>
                <dd>{t("Não consultada")}</dd>
                <dt>{t("Recursos confirmados")}</dt>
                <dd>{d.confirmedResourceCount}</dd>
              </dl>
              <p className="muted">
                {t("Última consulta remota: ")}
                {date(d.lastCheckedAt)}
              </p>
              <p>
                {d.access === "not_bound"
                  ? t("Conta ainda não vinculada a recursos confirmados.")
                  : d.access === "disconnected"
                    ? t(
                        "Conexão indisponível; recursos anteriores foram preservados."
                      )
                    : d.access === "needs_verification"
                      ? t("O acesso à conta precisa de verificação.")
                      : t("Acesso baseado na verificação anterior da conexão.")}
              </p>
              {d.latestOperation && (
                <p>
                  {t("Operação compartilhada do plano:")}{" "}
                  {t(jobState[d.latestOperation.state])}
                  {t(
                    ". Esse resultado não confirma a entrega nesta plataforma."
                  )}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="muted">
        {t(
          "Configuração ativa não confirma aprovação nem entrega. Este painel consulta registros locais e não executa ações nas plataformas."
        )}
      </p>
    </section>
  );
}
