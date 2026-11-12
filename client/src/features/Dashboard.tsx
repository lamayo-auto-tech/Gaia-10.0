import { useEffect, useState } from "react";
import { api, ApiError, type Schemas } from "../api/product";
import { userMessage } from "../api/messages";
import "./dashboard.css";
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
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await api<"DashboardSnapshot">(
          "/workspaces/" + workspace.id + "/dashboard"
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
  }, [workspace.id, refresh]);
  return (
    <section className="dashboard">
      <p className="eyebrow">CAMPANHAS VINCULADAS AO GAIA</p>
      <h1>Visão geral</h1>
      <p>Campanhas, conexões e operações salvas neste espaço.</p>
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
        <p role="status">Carregando painel…</p>
      ) : (
        <>
          <p className="muted">
            Snapshot local: {new Date(snapshot.generatedAt).toLocaleString()}.
            Atualização a cada 15 segundos; não indica atualização dos dados do
            provedor.
          </p>
          <article className="card">
            <h2>Cobertura e gastos</h2>
            <p>
              {snapshot.coverage.includedPlans} planos nesta visualização. Gasto
              total: indisponível.
            </p>
            {snapshot.warnings.map(w => (
              <p key={w}>{w}</p>
            ))}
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
                  {c.destinations.length} destinos selecionados. Métricas
                  unificadas indisponíveis.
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
                {p.limitations.map(l => (
                  <p key={l}>{l}</p>
                ))}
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
