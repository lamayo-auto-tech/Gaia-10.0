import { useEffect, useState } from "react";
import { api, ApiError, type Schemas } from "../api/product";
import { userMessage } from "../api/messages";
import "./dashboard.css";
const shownDate = (value: string | null) =>
  value ? new Date(value).toLocaleString() : "Desconhecido";
const spend = (value: string | null, currency: string) => {
  if (value === null) return "Indisponível";
  const amount = BigInt(value);
  return (
    currency +
    " " +
    (amount / 1000000n).toLocaleString() +
    "," +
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
  const [snapshot, setSnapshot] = useState<Schemas["DashboardSnapshot"]>();
  const [error, setError] = useState<unknown>();
  const [refresh, setRefresh] = useState(0);
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(
    new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10)
  );
  const [to, setTo] = useState(today);
  useEffect(() => {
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
          setSnapshot(result);
          setError(undefined);
        }
      } catch (e) {
        if (active) setError(e);
      } finally {
        if (active) timer = setTimeout(() => void load(), 15000);
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [workspace.id, refresh, from, to]);
  return (
    <section className="dashboard">
      <p className="eyebrow">CAMPANHAS VINCULADAS AO GAIA</p>
      <h1>Visão geral</h1>
      <p>Campanhas, conexões e operações salvas neste espaço.</p>
      <div
        className="dashboard-window"
        role="group"
        aria-label="Período das métricas"
      >
        <label>
          De
          <input
            type="date"
            value={from}
            max={to}
            onChange={e => setFrom(e.target.value)}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={to}
            min={from}
            onChange={e => setTo(e.target.value)}
          />
        </label>
      </div>
      <button className="secondary" onClick={() => setRefresh(n => n + 1)}>
        Atualizar painel
      </button>
      {error !== undefined && (
        <p role="alert">
          {userMessage(error instanceof ApiError ? error.code : undefined)} Os
          dados anteriores podem estar desatualizados.
        </p>
      )}
      {!snapshot ? (
        <p role="status">
          {error === undefined
            ? "Carregando painel…"
            : "O painel não está disponível. Tente atualizar novamente."}
        </p>
      ) : (
        <>
          <p className="muted">
            Snapshot local: {new Date(snapshot.generatedAt).toLocaleString()}.
            Atualização a cada 15 segundos; não indica atualização dos dados do
            provedor.
          </p>
          <dl
            className="dashboard-summary"
            aria-label="Resumo do snapshot local"
          >
            <div className="card">
              <dt>Planos incluídos</dt>
              <dd>
                <strong>{snapshot.coverage.includedPlans}</strong>
                <span>
                  Visualização limitada a {snapshot.coverage.planLimit} planos
                </span>
              </dd>
            </div>
            <div className="card">
              <dt>Cobertura de métricas</dt>
              <dd>
                <strong>
                  {snapshot.coverage.observedCampaigns}
                  <small> / {snapshot.coverage.expectedCampaigns}</small>
                </strong>
                <span>
                  {snapshot.coverage.metricsComplete
                    ? "Completa neste período"
                    : "Incompleta neste período"}
                </span>
              </dd>
            </div>
            <div className="card">
              <dt>Na fila</dt>
              <dd>
                <strong>
                  {snapshot.jobs.items.filter(j => j.state === "queued").length}
                </strong>
                <span>Nas operações recentes</span>
              </dd>
            </div>
            <div className="card">
              <dt>Em execução</dt>
              <dd>
                <strong>
                  {
                    snapshot.jobs.items.filter(j => j.state === "running")
                      .length
                  }
                </strong>
                <span>Nas operações recentes</span>
              </dd>
            </div>
            <div className="card">
              <dt>Resultado incerto</dt>
              <dd>
                <strong>
                  {
                    snapshot.jobs.items.filter(j => j.state === "uncertain")
                      .length
                  }
                </strong>
                <span>Exige conferência antes de repetir</span>
              </dd>
            </div>
          </dl>
          <p className="muted dashboard-scope">
            Somente campanhas vinculadas ao GAIA. Dados dos provedores podem
            estar atrasados. Contagens de operações consideram as últimas 100
            solicitações locais.
          </p>
          <article className="card">
            <h2>Cobertura e gastos</h2>
            <p>
              {snapshot.coverage.includedPlans} planos nesta visualização.{" "}
              {snapshot.coverage.observedCampaigns} de{" "}
              {snapshot.coverage.expectedCampaigns} campanhas/destinos com
              coleta integral para {snapshot.from} até {snapshot.to}.
              {!snapshot.spendByCurrency.length &&
                " Gasto total: indisponível."}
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
                    Subtotal observado:{" "}
                    <strong>
                      {spend(group.knownSubtotalMicros, group.currency)}
                    </strong>
                  </p>
                  <p>
                    Total:{" "}
                    <strong>{spend(group.totalMicros, group.currency)}</strong>
                  </p>
                  <p>
                    {group.observedCampaigns} campanhas deduplicadas.{" "}
                    {group.complete
                      ? "Cobertura completa para este escopo."
                      : "Cobertura incompleta; subtotal não representa o gasto total."}
                  </p>
                  <p>
                    Coleta mais antiga incluída:{" "}
                    {shownDate(group.lastCollectedAt)}. Dados informados até:{" "}
                    {shownDate(group.sourceDataAsOf)}.
                  </p>
                </section>
              ))}
            </div>
            <details className="dashboard-data-notes">
              <summary>Cobertura e origem dos dados</summary>
              <ul>
                {snapshot.warnings.map(w => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          </article>
          <h2>Campanhas</h2>
          {!snapshot.campaigns.length && (
            <p>Nenhuma campanha vinculada ao GAIA neste espaço.</p>
          )}
          <div className="dashboard-grid">
            {snapshot.campaigns.map(c => (
              <article className="card" key={c.planId}>
                <h3>{c.name}</h3>
                <p>
                  {
                    {
                      draft: "Rascunho",
                      review: "Em revisão",
                      publishing: "Publicando",
                      paused: "Pausada",
                      active: "Ativa",
                      completed: "Encerrada",
                      failed: "Falhou",
                      attention: "Requer atenção",
                      archived: "Arquivada",
                    }[c.state]
                  }
                </p>
                <p>
                  {c.destinations.length} destinos selecionados.{" "}
                  {c.metrics.availability === "available"
                    ? "Cobertura de métricas completa."
                    : c.metrics.availability === "partial"
                      ? "Métricas com cobertura parcial ou contextos distintos."
                      : "Métricas unificadas indisponíveis."}
                </p>
                {c.destinations.map(d => (
                  <div key={d.id}>
                    <strong>
                      {d.provider === "meta" ? "Meta Ads" : "Google Ads"}
                    </strong>
                    <p>
                      {
                        {
                          confirmed: "Publicação confirmada",
                          unconfirmed: "Resultado não confirmado",
                          partial_resources: "Recursos parciais confirmados",
                          not_confirmed: "Sem publicação confirmada",
                        }[d.publication]
                      }
                    </p>
                    <p>
                      Configuração observada:{" "}
                      {
                        {
                          paused: "Pausada",
                          active: "Ativa",
                          completed: "Encerrada",
                          unknown: "Desconhecida",
                          not_observed: "Não consultada",
                        }[d.configuration]
                      }
                    </p>
                    <p>Conta: {d.accountId ?? "Sem vínculo confirmado"}</p>
                    <p>
                      Campanha externa:{" "}
                      {d.externalCampaignId ?? "Sem confirmação de publicação"}
                    </p>
                    <p>
                      Última observação de configuração:{" "}
                      {d.lastCheckedAt
                        ? new Date(d.lastCheckedAt).toLocaleString()
                        : "Não observada"}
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
                      {series.provider === "meta" ? "Meta Ads" : "Google Ads"} ·{" "}
                      {series.metrics.currency} · {series.metrics.timeZone}
                    </h4>
                    <p>
                      Conta {series.accountId} · Campanha{" "}
                      {series.externalCampaignId}
                    </p>
                    <p>
                      Gasto reportado:{" "}
                      {spend(
                        series.metrics.costMicros,
                        series.metrics.currency!
                      )}
                      . Impressões: {series.metrics.impressions}. Cliques:{" "}
                      {series.metrics.clicks}.
                    </p>
                    <p>
                      Coleta: {shownDate(series.metrics.lastCollectedAt)}.
                      Início: {shownDate(series.metrics.collectionStartedAt)}.
                    </p>
                    <p>
                      Dados informados até:{" "}
                      {shownDate(series.metrics.sourceDataAsOf)}. Relatório
                      coletado: {series.observationFrom} até{" "}
                      {series.observationTo}.
                    </p>
                  </section>
                ))}
                <button onClick={() => onOpen(c.planId)}>
                  Abrir campanha e revisar ações
                </button>
              </article>
            ))}
          </div>
          <h2>Conexões e cobertura</h2>
          <button className="secondary" onClick={onConnections}>
            Gerenciar conexões
          </button>
          <div className="dashboard-grid">
            {snapshot.platforms.items.map(p => (
              <article className="card" key={p.id}>
                <h3>{p.name}</h3>
                <p>
                  {p.configuredConnections} conexões configuradas;{" "}
                  {p.discoveredAccounts} contas na última verificação.
                </p>
                <p>
                  Verificação:{" "}
                  {p.lastCheckedAt
                    ? new Date(p.lastCheckedAt).toLocaleString()
                    : "Não realizada"}
                </p>
                <details className="dashboard-capabilities">
                  <summary>Capacidades e limitações</summary>
                  <ul>
                    {p.limitations.map(l => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </details>
              </article>
            ))}
          </div>
          <h2>Operações recentes</h2>
          <p>
            Solicitações registradas; conclusão local não comprova entrega ou
            cobrança no provedor.
          </p>
          {!snapshot.jobs.items.length && <p>Nenhuma operação registrada.</p>}
          {snapshot.jobs.items.map(j => (
            <p key={j.id}>
              <button className="secondary" onClick={() => onOpen(j.planId)}>
                Abrir campanha
              </button>{" "}
              {
                {
                  queued: "Na fila",
                  running: "Em execução",
                  complete: "Concluída",
                  failed: "Falhou",
                  uncertain: "Resultado não confirmado",
                  cancelled: "Cancelada",
                }[j.state]
              }
            </p>
          ))}
        </>
      )}
    </section>
  );
}
