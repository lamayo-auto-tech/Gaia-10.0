import { t, getLocale } from "../i18n";
import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { Feedback, useAction } from "./ui";
const providers = {
  meta: "Meta Ads",
  google_ads: "Google Ads",
  pinterest_ads: "Pinterest Ads",
};
const jobStates = {
  queued: "Na fila",
  running: "Consultando",
  complete: "Listagem concluída",
  failed: "Consulta interrompida",
  limited: "Limite de páginas atingido",
};
const configurations = {
  active: "Ativa",
  paused: "Pausada",
  completed: "Encerrada",
  removed: "Removida",
  unknown: "Não informada",
};
export default function Inventory({
  workspace,
  onOpen,
}: {
  workspace: Schemas["Workspace"];
  onOpen: (id: string) => void;
}) {
  const base = "/workspaces/" + workspace.id,
    action = useAction();
  const [snapshot, setSnapshot] = useState<Schemas["InventorySnapshot"]>(),
    [integrations, setIntegrations] = useState<Schemas["Integration"][]>([]),
    [integrationId, setIntegrationId] = useState(""),
    [accountId, setAccountId] = useState(""),
    [cursor, setCursor] = useState(""),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(false),
    [connectionError, setConnectionError] = useState(false);
  const selected = integrations.find(i => i.id === integrationId),
    editable = workspace.role !== "analyst";
  useEffect(() => {
    let active = true;
    void api<"IntegrationList">(base + "/integrations")
      .then(r => {
        if (active) {
          setConnectionError(false);
          setIntegrations(
            r.items.filter(
              i =>
                i.configured &&
                i.status === "connected" &&
                Object.hasOwn(providers, i.provider)
            )
          );
        }
      })
      .catch(() => {
        if (active) setConnectionError(true);
      });
    return () => {
      active = false;
    };
  }, [workspace.id, revision]);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const r = await api<"InventorySnapshot">(
          base +
            "/ad-inventory" +
            (cursor ? "?after=" + encodeURIComponent(cursor) : "")
        );
        if (active) {
          setSnapshot(r);
          setError(false);
        }
      } catch {
        if (active) setError(true);
      } finally {
        if (active) timer = setTimeout(() => void load(), 15000);
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [workspace.id, revision, cursor]);
  return (
    <section>
      <p className="eyebrow">{t("CONTAS E CAMPANHAS EXTERNAS")}</p>
      <h1>{t("Inventário de campanhas")}</h1>
      <p>
        {t(
          "Consulte campanhas das contas autorizadas, inclusive as criadas fora do GAIA. A leitura não publica nem autoriza alterações."
        )}
      </p>
      <p className="muted">
        {t(
          "Leitura disponível para Meta, Google e Pinterest. As demais plataformas aguardam integração de inventário; isso não altera suas capacidades de publicação."
        )}
      </p>
      <article className="card" aria-label="O que oferece o Inventário externo">
        <h2>Para que serve o Inventário externo?</h2>
        <p>Para enxergar campanhas que já existem nas suas contas de anúncios,
          mesmo quando foram criadas diretamente na plataforma e não no GAIA.</p>
        <ul>
          <li><strong>Leitura por conta:</strong> consulte campanhas de Meta Ads,
            Google Ads e Pinterest Ads com uma conexão previamente verificada.</li>
          <li><strong>Sincronização sob demanda:</strong> solicite uma busca,
            acompanhe a fila, páginas consultadas e total observado.</li>
          <li><strong>Histórico e cobertura:</strong> veja nome, identificador externo,
            situação informada e data da última observação, com avisos quando
            a listagem for incompleta ou estiver desatualizada.</li>
          <li><strong>Relação com o planejamento:</strong> abra o plano GAIA
            correspondente quando já houver vínculo. Campanhas descobertas
            externamente não ganham autorização de controle automaticamente.</li>
        </ul>
        <p className="muted"><strong>Plano:</strong> GAIA Pro ou Studio.
          Somente leitura: essa ferramenta não cria, publica, pausa ou
          altera orçamento de anúncios. Limite técnico por consulta:
          50 páginas de até 100 campanhas.</p>
      </article>
      <Feedback action={action} />
      {(error || connectionError) && (
        <p role="alert">
          {t(
            "Não foi possível atualizar o inventário. Os registros anteriores podem estar desatualizados."
          )}
        </p>
      )}
      <article className="card">
        <h2>{t("Consultar uma conta")}</h2>
        <form
          onSubmit={e => {
            e.preventDefault();
            void action.run(async () => {
              await api<"InventoryJob">(base + "/ad-inventory/sync", "POST", {
                integrationId,
                accountId,
              });
              setCursor("");
              setRevision(n => n + 1);
            });
          }}
        >
          <fieldset disabled={!editable || action.busy}>
            <label>
              {t("Conexão verificada")}
              <select
                aria-label={t("Conexão do inventário")}
                required
                value={integrationId}
                onChange={e => {
                  setIntegrationId(e.target.value);
                  setAccountId("");
                }}
              >
                <option value="">{t("Selecione uma conexão")}</option>
                {integrations.map(i => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Conta autorizada")}
              <select
                aria-label={t("Conta do inventário")}
                required
                value={accountId}
                onChange={e => setAccountId(e.target.value)}
              >
                <option value="">{t("Selecione uma conta")}</option>
                {selected?.accounts.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.id}
                  </option>
                ))}
              </select>
            </label>
            <button disabled={!integrationId || !accountId || action.busy}>
              {t("Sincronizar inventário")}
            </button>
          </fieldset>
        </form>
        {!editable && (
          <p>
            {t(
              "A sincronização exige permissão de edição. Você pode consultar os registros locais abaixo."
            )}
          </p>
        )}
        <p className="muted">
          {t(
            "A solicitação entra na fila e consulta páginas da plataforma. Um clique não significa que a listagem já foi concluída. Limite: 50 páginas de até 100 campanhas por consulta."
          )}
        </p>
      </article>
      <button className="secondary" onClick={() => setRevision(n => n + 1)}>
        {t("Atualizar registros locais")}
      </button>
      {!snapshot ? (
        <p role="status">{t("Carregando inventário…")}</p>
      ) : (
        <>
          <p className="muted">
            {t("Snapshot local: ")}
            {new Date(snapshot.generatedAt).toLocaleString(getLocale())}.
          </p>
          <details>
            <summary>{t("Escopo e cobertura do inventário")}</summary>
            {snapshot.warnings.map(w => (
              <p key={w}>{w}</p>
            ))}
            {snapshot.accountsTruncated && (
              <p>
                {t(
                  "Mais de 100 contas registradas; parte das contas não aparece nesta página."
                )}
              </p>
            )}
          </details>
          <h2>{t("Consultas recentes")}</h2>
          {!snapshot.jobs.length && (
            <p>{t("Nenhuma consulta de campanhas externas foi solicitada.")}</p>
          )}
          {snapshot.jobs.map(j => (
            <article className="card" key={j.id}>
              <strong>
                {providers[j.provider]} · {t(jobStates[j.state])}
              </strong>
              <p>
                {j.pages} {t(" páginas confirmadas; ")}
                {j.observedCount}{" "}
                {t(" campanhas únicas observadas nessa consulta.")}
              </p>
              <p>
                {j.complete
                  ? t(
                      "Cobertura da listagem concluída no escopo do provedor; não comprova atualidade instantânea."
                    )
                  : t(
                      "Cobertura incompleta. Registros anteriores foram preservados; ausência não significa zero ou exclusão."
                    )}
              </p>
              <small>
                {t("Solicitada em ")}
                {new Date(j.createdAt).toLocaleString(getLocale())}
                {t("; última atualização ")}
                {new Date(j.updatedAt).toLocaleString(getLocale())}.
              </small>
            </article>
          ))}
          <h2>{t("Campanhas observadas")}</h2>
          {!snapshot.campaigns.length && (
            <p>
              {t(
                "Nenhuma campanha observada nesta página. Confira as consultas e a cobertura antes de concluir que a conta está vazia."
              )}
            </p>
          )}
          <div className="dashboard-grid">
            {snapshot.campaigns.map(c => {
              const a = snapshot.accounts.find(a => a.id === c.accountId);
              return (
                <article className="card" key={c.id}>
                  <h3>{c.name}</h3>
                  <p>
                    {a ? providers[a.provider] : t("Conta registrada")} ·{" "}
                    {a?.name ?? t("Conta fora da seleção de 100 contas")}
                  </p>
                  <p>
                    {t("Campanha externa: ")}
                    {c.externalId}
                  </p>
                  <p>
                    {t("Configuração observada: ")}
                    {t(configurations[c.configuration])}
                    {t(". Moderação e entrega não consultadas.")}
                  </p>
                  <p className="muted">
                    {t("Observada em ")}
                    {new Date(c.lastObservedAt).toLocaleString(
                      getLocale()
                    )}.{" "}
                    {c.sourceComplete
                      ? t("Origem: listagem concluída.")
                      : t("Origem: consulta com cobertura incompleta.")}
                  </p>
                  {c.linkedPlanIds.length ? (
                    c.linkedPlanIds.map(id => (
                      <button key={id} onClick={() => onOpen(id)}>
                        {t("Abrir plano vinculado no Studio")}
                      </button>
                    ))
                  ) : (
                    <p>
                      {t(
                        "Campanha descoberta externamente. Controle indisponível até adoção e revisão próprias."
                      )}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
          <div className="actions">
            {cursor && (
              <button className="secondary" onClick={() => setCursor("")}>
                {t("Primeira página")}
              </button>
            )}
            {snapshot.nextCursor && (
              <button onClick={() => setCursor(snapshot.nextCursor!)}>
                {t("Próximas campanhas")}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
