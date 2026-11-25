import { t, getLocale, decimalSeparator } from "../i18n";
import { useEffect, useState } from "react";
import { api, ApiError, type Schemas } from "../api/product";
import { userMessage } from "../api/messages";
import "./dashboard.css";
import { dashboardPeriodKey, validDashboardPeriod } from "./dashboard-period";
const shownDate = (value: string | null) =>
  value ? new Date(value).toLocaleString(getLocale()) : t("Desconhecido");
const spend = (value: string | null, currency: string) => {
  if (value === null) return t("Indisponível");
  const amount = BigInt(value);
  return (
    currency +
    " " +
    (amount / 1000000n).toLocaleString(getLocale()) +
    decimalSeparator() +
    (amount % 1000000n).toString().padStart(6, "0")
  );
};
export default function Dashboard({
  workspace,
  onOpen,
  onConnections,
}: {
  workspace: Schemas["Workspace"];
  onOpen: (id: string) => void;
  onConnections: () => void;
}) {
  const [loaded, setLoaded] = useState<{ key: string; snapshot: Schemas["DashboardSnapshot"] }>();
  const [failure, setFailure] = useState<{ key: string; error: unknown }>();
  const [refresh, setRefresh] = useState(0);
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(
    new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10)
  );
  const [to, setTo] = useState(today);
  const validPeriod = validDashboardPeriod(from, to);
  const periodKey = dashboardPeriodKey(workspace.id, from, to);
  const snapshot = validPeriod && loaded?.key === periodKey ? loaded.snapshot : undefined;
  const error = validPeriod && failure?.key === periodKey ? failure.error : undefined;
  useEffect(() => {
    if (!validPeriod) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await api<"DashboardSnapshot">(
          "/workspaces/" +
            workspace.id +
            "/dashboard?" +
            new URLSearchParams({ from, to })
        );
        if (active) {
          setLoaded({ key: periodKey, snapshot: result });
          setFailure(undefined);
        }
      } catch (e) {
        if (active) setFailure({ key: periodKey, error: e });
      } finally {
        if (active) timer = setTimeout(() => void load(), 15000);
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [workspace.id, refresh, from, to, periodKey, validPeriod]);
  return (
    <section className="dashboard">
      <p className="eyebrow">{t("CAMPANHAS VINCULADAS AO GAIA")}</p>
      <h1>{t("Visão geral")}</h1>
      <p>{t("Campanhas, conexões e operações salvas neste espaço.")}</p>
      <div
        className="dashboard-window"
        role="group"
        aria-label={t("Período das métricas")}
      >
        <label>
          {t("De")}
          <input
            type="date"
            value={from}
            max={to}
            onChange={e => setFrom(e.target.value)}
          />
        </label>
        <label>
          {t("Até")}
          <input
            type="date"
            value={to}
            min={from}
            onChange={e => setTo(e.target.value)}
          />
        </label>
      </div>
      <button className="secondary" disabled={!validPeriod} onClick={() => setRefresh(n => n + 1)}>
        {t("Atualizar painel")}
      </button>
      {!validPeriod && (
        <p role="alert">{t("Selecione um período válido de até 90 dias.")}</p>
      )}
      {error !== undefined && (
        <p role="alert">
          {userMessage(error instanceof ApiError ? error.code : undefined)}{" "}
          {t(" Os dados anteriores podem estar desatualizados.")}
        </p>
      )}
      {!validPeriod ? null : !snapshot ? (
        <p role="status">
          {error === undefined
            ? t("Carregando painel…")
            : t("O painel não está disponível. Tente atualizar novamente.")}
        </p>
      ) : (
        <>
          <p className="muted">
            {t("Snapshot local: ")}
            {new Date(snapshot.generatedAt).toLocaleString(getLocale())}
            {t(
              ". Atualização a cada 15 segundos; não indica atualização dos dados do provedor."
            )}
          </p>
          <dl
            className="dashboard-summary"
            aria-label={t("Resumo do snapshot local")}
          >
            <div className="card">
              <dt>{t("Planos incluídos")}</dt>
              <dd>
                <strong>{snapshot.coverage.includedPlans}</strong>
                <span>
                  {t("Visualização limitada a ")}
                  {snapshot.coverage.planLimit} {t(" planos")}
                </span>
              </dd>
            </div>
            <div className="card">
              <dt>{t("Cobertura de métricas")}</dt>
              <dd>
                <strong>
                  {snapshot.coverage.observedCampaigns}
                  <small> / {snapshot.coverage.expectedCampaigns}</small>
                </strong>
                <span>
                  {snapshot.coverage.metricsComplete
                    ? t("Completa neste período")
                    : t("Incompleta neste período")}
                </span>
              </dd>
            </div>
            <div className="card">
              <dt>{t("Na fila")}</dt>
              <dd>
                <strong>
                  {snapshot.jobs.items.filter(j => j.state === "queued").length}
                </strong>
                <span>{t("Nas operações recentes")}</span>
              </dd>
            </div>
            <div className="card">
              <dt>{t("Em execução")}</dt>
              <dd>
                <strong>
                  {
                    snapshot.jobs.items.filter(j => j.state === "running")
                      .length
                  }
                </strong>
                <span>{t("Nas operações recentes")}</span>
              </dd>
            </div>
            <div className="card">
              <dt>{t("Resultado incerto")}</dt>
              <dd>
                <strong>
                  {
                    snapshot.jobs.items.filter(j => j.state === "uncertain")
                      .length
                  }
                </strong>
                <span>{t("Exige conferência antes de repetir")}</span>
              </dd>
            </div>
          </dl>
          <p className="muted dashboard-scope">
            {t(
              "Somente campanhas vinculadas ao GAIA. Dados dos provedores podem estar atrasados. Contagens de operações consideram as últimas 100 solicitações locais."
            )}
          </p>
          <article className="card">
            <h2>{t("Cobertura e gastos")}</h2>
            <p>
              {snapshot.coverage.includedPlans}{" "}
              {t(" planos nesta visualização.")}{" "}
              {snapshot.coverage.observedCampaigns} {t(" de")}{" "}
              {snapshot.coverage.expectedCampaigns}{" "}
              {t(" campanhas/destinos com coleta integral para ")}
              {snapshot.from} {t(" até ")}
              {snapshot.to}.
              {!snapshot.spendByCurrency.length &&
                t(" Gasto total: indisponível.")}
            </p>
            <div className="dashboard-grid">
              {snapshot.spendByCurrency.map(group => (
                <section
                  key={group.currency + group.timeZone}
                  className="dashboard-spend"
                >
                  <h3>
                    {group.currency} · {group.timeZone}
                  </h3>
                  <p>
                    {t("Subtotal observado:")}{" "}
                    <strong>
                      {spend(group.knownSubtotalMicros, group.currency)}
                    </strong>
                  </p>
                  <p>
                    {t("Total:")}{" "}
                    <strong>{spend(group.totalMicros, group.currency)}</strong>
                  </p>
                  <p>
                    {group.observedCampaigns} {t(" campanhas deduplicadas.")}{" "}
                    {group.complete
                      ? t("Cobertura completa para este escopo.")
                      : t(
                          "Cobertura incompleta; subtotal não representa o gasto total."
                        )}
                  </p>
                  <p>
                    {t("Coleta mais antiga incluída:")}{" "}
                    {shownDate(group.lastCollectedAt)}
                    {t(". Dados informados até:")}{" "}
                    {shownDate(group.sourceDataAsOf)}.
                  </p>
                </section>
              ))}
            </div>
            <details className="dashboard-data-notes">
              <summary>{t("Cobertura e origem dos dados")}</summary>
              <ul>
                {snapshot.warnings.map(w => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          </article>
          <h2>{t("Campanhas")}</h2>
          {!snapshot.campaigns.length && (
            <p>{t("Nenhuma campanha vinculada ao GAIA neste espaço.")}</p>
          )}
          <div className="dashboard-grid">
            {snapshot.campaigns.map(c => (
              <article className="card" key={c.planId}>
                <h3>{c.name}</h3>
                <p>
                  {
                    {
                      draft: t("Rascunho"),
                      review: t("Em revisão"),
                      publishing: "Publicando",
                      paused: t("Pausada"),
                      active: t("Ativa"),
                      completed: t("Encerrada"),
                      failed: t("Falhou"),
                      attention: t("Requer atenção"),
                      archived: "Arquivada",
                    }[c.state]
                  }
                </p>
                <p>
                  {c.destinations.length} {t(" destinos selecionados.")}{" "}
                  {c.metrics.availability === "available"
                    ? t("Cobertura de métricas completa.")
                    : c.metrics.availability === "partial"
                      ? t(
                          "Métricas com cobertura parcial ou contextos distintos."
                        )
                      : t("Métricas unificadas indisponíveis.")}
                </p>
                {c.destinations.map(d => (
                  <div key={d.id}>
                    <strong>
                      {d.provider === "meta" ? t("Meta Ads") : t("Google Ads")}
                    </strong>
                    <p>
                      {
                        {
                          confirmed: t("Publicação confirmada"),
                          unconfirmed: t("Resultado não confirmado"),
                          partial_resources: t("Recursos parciais confirmados"),
                          not_confirmed: t("Sem publicação confirmada"),
                        }[d.publication]
                      }
                    </p>
                    <p>
                      {t("Configuração observada:")}{" "}
                      {
                        {
                          paused: t("Pausada"),
                          active: t("Ativa"),
                          completed: t("Encerrada"),
                          unknown: t("Desconhecida"),
                          not_observed: t("Não consultada"),
                        }[d.configuration]
                      }
                    </p>
                    <p>
                      {t("Conta: ")}
                      {d.accountId ?? t("Sem vínculo confirmado")}
                    </p>
                    <p>
                      {t("Campanha externa:")}{" "}
                      {d.externalCampaignId ??
                        t("Sem confirmação de publicação")}
                    </p>
                    <p>
                      {t("Última observação de configuração:")}{" "}
                      {d.lastCheckedAt
                        ? new Date(d.lastCheckedAt).toLocaleString(getLocale())
                        : t("Não observada")}
                    </p>
                  </div>
                ))}
                {c.metricSeries.map(series => (
                  <section
                    className="dashboard-observation"
                    key={JSON.stringify([
                      series.provider,
                      series.accountId,
                      series.externalCampaignId,
                    ])}
                  >
                    <h4>
                      {series.provider === "meta"
                        ? t("Meta Ads")
                        : t("Google Ads")}{" "}
                      · {series.metrics.currency} · {series.metrics.timeZone}
                    </h4>
                    <p>
                      {t("Conta ")}
                      {series.accountId} {t(" · Campanha")}{" "}
                      {series.externalCampaignId}
                    </p>
                    <p>
                      {t("Gasto reportado:")}{" "}
                      {spend(
                        series.metrics.costMicros,
                        series.metrics.currency!
                      )}
                      {t(". Impressões: ")}
                      {series.metrics.impressions}
                      {t(". Cliques:")} {series.metrics.clicks}.
                    </p>
                    <p>
                      {t("Coleta: ")}
                      {shownDate(series.metrics.lastCollectedAt)}
                      {t(". Início: ")}
                      {shownDate(series.metrics.collectionStartedAt)}.
                    </p>
                    <p>
                      {t("Dados informados até:")}{" "}
                      {shownDate(series.metrics.sourceDataAsOf)}
                      {t(". Relatório coletado: ")}
                      {series.observationFrom} {t(" até")}{" "}
                      {series.observationTo}.
                    </p>
                  </section>
                ))}
                <button onClick={() => onOpen(c.planId)}>
                  {t("Abrir campanha e revisar ações")}
                </button>
              </article>
            ))}
          </div>
          <h2>{t("Conexões e cobertura")}</h2>
          <button className="secondary" onClick={onConnections}>
            {t("Gerenciar conexões")}
          </button>
          <div className="dashboard-grid">
            {snapshot.platforms.items.map(p => (
              <article className="card" key={p.id}>
                <h3>{p.name}</h3>
                <p>
                  {p.configuredConnections} {t(" conexões configuradas;")}{" "}
                  {p.discoveredAccounts} {t(" contas na última verificação.")}
                </p>
                <p>
                  {t("Verificação:")}{" "}
                  {p.lastCheckedAt
                    ? new Date(p.lastCheckedAt).toLocaleString(getLocale())
                    : t("Não realizada")}
                </p>
                <details className="dashboard-capabilities">
                  <summary>{t("Capacidades e limitações")}</summary>
                  <ul>
                    {p.limitations.map(l => (
                      <li key={l}>{t(l)}</li>
                    ))}
                  </ul>
                </details>
              </article>
            ))}
          </div>
          <h2>{t("Operações recentes")}</h2>
          <p>
            {t(
              "Solicitações registradas; conclusão local não comprova entrega ou cobrança no provedor."
            )}
          </p>
          {!snapshot.jobs.items.length && (
            <p>{t("Nenhuma operação registrada.")}</p>
          )}
          {snapshot.jobs.items.map(j => (
            <p key={j.id}>
              <button className="secondary" onClick={() => onOpen(j.planId)}>
                {t("Abrir campanha")}
              </button>{" "}
              {
                {
                  queued: t("Na fila"),
                  running: t("Em execução"),
                  complete: t("Concluída"),
                  failed: t("Falhou"),
                  uncertain: t("Resultado não confirmado"),
                  cancelled: t("Cancelada"),
                }[j.state]
              }
            </p>
          ))}
        </>
      )}
    </section>
  );
}
