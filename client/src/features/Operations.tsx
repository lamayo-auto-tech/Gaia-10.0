import { t, getLocale } from "../i18n";
import { useEffect, useState } from "react";
import { api, minorUnits, type Schemas } from "../api/product";
import { userMessage } from "../api/messages";
import { Feedback, useAction } from "./ui";
const actions = {
  pause: "Pausar",
  resume: "Retomar",
  change_budget: "Alterar orçamento",
  sync_metrics: "Coletar métricas",
};
const states = {
  running: "Em andamento",
  attention: "Atenção: resultado incerto",
  uncertain: "Resultado incerto",
  partial: "Resultado parcial",
  complete: "Concluída",
  failed: "Falha registrada",
  cancelled: "Cancelada antes do envio",
  queued: "Na fila",
  blocked: "Bloqueado",
};
type Plan = {
  plan: Schemas["Plan"];
  destinations: Schemas["CampaignDestination"][];
};
export default function Operations({
  workspace,
  onOpen,
}: {
  workspace: Schemas["Workspace"];
  onOpen: (id: string) => void;
}) {
  const base = "/workspaces/" + workspace.id,
    endpoint = base + "/campaign-operations",
    action = useAction();
  const [plans, setPlans] = useState<Plan[]>([]),
    [operations, setOperations] = useState<Schemas["UnifiedOperation"][]>([]),
    [selection, setSelection] = useState<Record<string, string[]>>({}),
    [operation, setOperation] =
      useState<Schemas["OperationReviewRequest"]["action"]>("pause"),
    [budget, setBudget] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [review, setReview] = useState<Schemas["OperationReview"]>(),
    [confirmation, setConfirmation] = useState(""),
    [approvalKey, setApprovalKey] = useState(() => crypto.randomUUID()),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(false),
    [plansError, setPlansError] = useState(false),
    [truncated, setTruncated] = useState(false),
    [loading, setLoading] = useState(true),
    [now, setNow] = useState(Date.now());
  const editable = workspace.role !== "analyst",
    count = Object.values(selection).filter(ids => ids.length).length;
  function invalidate() {
    setReview(undefined);
    setConfirmation("");
    setApprovalKey(crypto.randomUUID());
  }
  useEffect(() => {
    let active = true;
    setLoading(true);
    void api<"OperationPlanList">(endpoint + "/plans")
      .then(r => {
        if (active) {
          setPlans(r.items);
          setTruncated(r.possiblyTruncated);
          setPlansError(false);
        }
      })
      .catch(() => {
        if (active) setPlansError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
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
        const r = await api<"OperationList">(endpoint);
        if (active) {
          setOperations(r.items);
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
  }, [workspace.id, revision]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const expired = !!review?.expiresAt && Date.parse(review.expiresAt) <= now;
  return (
    <section className="operations-page">
      <p className="eyebrow">{t("REVISÃO · APROVAÇÃO · ACOMPANHAMENTO")}</p>
      <h1>{t("Operações unificadas")}</h1>
      <p>
        {t(
          "Revise uma ação sobre até 20 planos gerenciados e acompanhe o resultado de cada item."
        )}
      </p>
      <p className="muted">
        {t(
          "Selecione destinos Meta ou Google já vinculados. Os destinos de um mesmo plano compartilham a execução. Campanhas externas precisam de adoção própria antes de receber controles."
        )}
      </p>
      <article className="card" aria-label="O que oferece Operações unificadas">
        <h2>Para que servem as Operações unificadas?</h2>
        <p>Para executar e acompanhar ações em grupo sobre campanhas
          gerenciadas pelo GAIA, evitando repetir o mesmo trabalho em cada conta.</p>
        <ul>
          <li><strong>Até 20 planos por revisão:</strong> selecione planos e
            seus destinos já vinculados a contas Meta Ads e Google Ads.</li>
          <li><strong>Controle operacional:</strong> prepare pedidos para pausar,
            retomar, alterar orçamentos diários ou coletar métricas por período.</li>
          <li><strong>Revisão antes de executar:</strong> confira contas,
            valores e destinos e confirme explicitamente cada lote.</li>
          <li><strong>Acompanhamento:</strong> consulte resultados por item,
            incluindo falhas, execuções parciais e estados incertos que
            precisam de conferência antes de qualquer repetição.</li>
        </ul>
        <p className="muted"><strong>Plano:</strong> GAIA Studio.
          Requer conexão autorizada, permissões da API e campanhas já
          vinculadas. Campanhas descobertas fora do GAIA não recebem
          controle automático. Alterações reais podem afetar anúncios e
          orçamento após sua aprovação.</p>
      </article>
      <Feedback action={action} />
      {truncated && (
        <p role="status">
          {t(
            "A seleção mostra até 100 planos; pode haver outros planos fora desta lista."
          )}
        </p>
      )}
      {(error || plansError) && (
        <p role="alert">
          {t(
            "Não foi possível atualizar todos os registros. Atualize antes de revisar uma nova ação."
          )}
        </p>
      )}
      <button
        className="secondary"
        onClick={() => {
          invalidate();
          setSelection({});
          setRevision(n => n + 1);
        }}
      >
        {t("Atualizar operações e planos")}
      </button>
      <form
        onSubmit={e => {
          e.preventDefault();
          void action.run(async () => {
            const items = plans
              .filter(p => selection[p.plan.id]?.length)
              .map(p => ({
                planId: p.plan.id,
                version: p.plan.version,
                destinationIds: selection[p.plan.id]!,
                dailyBudgetMinor:
                  operation === "change_budget" ? minorUnits(budget) : null,
                from: operation === "sync_metrics" ? from : null,
                to: operation === "sync_metrics" ? to : null,
              }));
            invalidate();
            setReview(
              await api<"OperationReview">(endpoint + "/review", "POST", {
                action: operation,
                items,
              })
            );
          });
        }}
      >
        <fieldset
          className="operation-picker"
          disabled={!editable || action.busy || loading || plansError}
        >
          <legend>{t("Selecionar ação e destinos")}</legend>
          <label>
            {t("Ação do lote")}
            <select
              value={operation}
              onChange={e => {
                invalidate();
                setOperation(e.target.value as typeof operation);
              }}
            >
              {Object.entries(actions).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {operation === "change_budget" && (
            <label>
              {t("Novo orçamento diário por plano (moeda de cada plano)")}
              <input
                required
                value={budget}
                onChange={e => {
                  invalidate();
                  setBudget(e.target.value);
                }}
                placeholder="250,00"
                inputMode="decimal"
              />
              <small>
                {t(
                  "Distribuído apenas entre os destinos selecionados em cada plano. Confira moeda, conta e valor na revisão."
                )}
              </small>
            </label>
          )}
          {operation === "sync_metrics" && (
            <div className="actions">
              <label>
                {t("De")}
                <input
                  type="date"
                  required
                  value={from}
                  onChange={e => {
                    invalidate();
                    setFrom(e.target.value);
                  }}
                />
              </label>
              <label>
                {t("Até")}
                <input
                  type="date"
                  required
                  value={to}
                  onChange={e => {
                    invalidate();
                    setTo(e.target.value);
                  }}
                />
              </label>
            </div>
          )}
          {loading ? (
            <p role="status">{t("Carregando planos e destinos…")}</p>
          ) : plans.length === 0 ? (
            <p>{t("Nenhum plano gerenciado disponível.")}</p>
          ) : (
            plans.map(({ plan, destinations }) => (
              <article className="card" key={plan.id}>
                <h3>{plan.blueprint.name}</h3>
                <p>
                  {plan.blueprint.currency} {t(" · versão ")}
                  {plan.version}
                </p>
                {destinations.map(d => (
                  <label key={d.id}>
                    <input
                      type="checkbox"
                      checked={selection[plan.id]?.includes(d.id) ?? false}
                      disabled={
                        !d.externalCampaignId ||
                        (!selection[plan.id]?.length && count >= 20)
                      }
                      onChange={e => {
                        invalidate();
                        const checked = e.target.checked;
                        setSelection(old => ({
                          ...old,
                          [plan.id]: checked
                            ? [...(old[plan.id] ?? []), d.id]
                            : (old[plan.id] ?? []).filter(id => id !== d.id),
                        }));
                      }}
                    />
                    {d.provider === "meta" ? t("Meta Ads") : t("Google Ads")}{" "}
                    {t(" · conta")} {d.accountId ?? t("não vinculada")}{" "}
                    {t(" · campanha")}{" "}
                    {d.externalCampaignId ?? t("sem publicação confirmada")}
                  </label>
                ))}
              </article>
            ))
          )}
          <p>
            {count}{" "}
            {t(
              " de 20 planos selecionados. A revisão pode bloquear itens individualmente."
            )}
          </p>
          <button disabled={count === 0 || action.busy}>
            {t("Revisar lote")}
          </button>
        </fieldset>
      </form>
      {!editable && (
        <p>
          {t(
            "Você pode acompanhar as operações. Criar e cancelar exige permissão de edição."
          )}
        </p>
      )}
      {review && (
        <article className="card" aria-label={t("Revisão do lote")}>
          <h2>
            {t("Revisão: ")}
            {t(actions[review.action])}
          </h2>
          {review.items.map(i => (
            <div key={i.planId}>
              <h3>
                {i.planName} ·{" "}
                {i.status === "ready" ? t("Elegível") : "Bloqueado"}
              </h3>
              <p>{i.summary}</p>
              {i.code && (
                <details>
                  <summary>{t("Detalhes do bloqueio")}</summary>
                  <code>{i.code}</code>
                </details>
              )}
            </div>
          ))}
          {review.canApprove && (
            <form
              onSubmit={e => {
                e.preventDefault();
                void action.run(async () => {
                  await api<"UnifiedOperation">(
                    endpoint,
                    "POST",
                    { approvalId: review.approvalId, confirmation },
                    approvalKey
                  );
                  invalidate();
                  setSelection({});
                  setRevision(n => n + 1);
                });
              }}
            >
              <p>
                {t(
                  "A confirmação cria jobs para os itens elegíveis. O envio revalida permissões, versões e limites; um item pode ser bloqueado após esta revisão."
                )}
              </p>
              <p>
                {t("Validade: ")}
                {new Date(review.expiresAt!).toLocaleString(getLocale())}.{" "}
                {expired ? t("Revisão expirada; revise novamente.") : ""}
              </p>
              <label>
                {t("Digite a confirmação exibida")}
                <input
                  readOnly
                  value={review.confirmation ?? ""}
                  aria-label={t("Confirmação exigida")}
                />
              </label>
              <label>
                {t("Confirmação do lote")}
                <input
                  autoComplete="off"
                  value={confirmation}
                  onChange={e => setConfirmation(e.target.value)}
                />
              </label>
              <button
                disabled={
                  !editable ||
                  action.busy ||
                  expired ||
                  confirmation !== review.confirmation
                }
              >
                {t("Aprovar itens elegíveis")}
              </button>
            </form>
          )}
        </article>
      )}
      <h2>{t("Operações recentes")}</h2>
      <p className="muted">
        {t(
          "Até 100 operações. Atualização local a cada 15 segundos; conclusão do job não comprova entrega ou cobrança."
        )}
      </p>
      {!operations.length && <p>{t("Nenhuma operação registrada.")}</p>}
      {operations.map(o => (
        <article className="card" key={o.id}>
          <h3>
            {t(actions[o.action])} · {t(states[o.state])}
          </h3>
          <small>{new Date(o.createdAt).toLocaleString(getLocale())}</small>
          {o.items.map(i => (
            <div key={i.planId}>
              <h4>
                {i.planName} · {t(states[i.state])}
              </h4>
              <p>
                {i.destinationIds.length} {t(" destino(s) selecionado(s).")}
              </p>
              {i.code && <p>{userMessage(i.code)}</p>}
              {i.state === "failed" && (
                <p>
                  {t(
                    "Uma falha não desfaz etapas já executadas. Confira o plano antes de solicitar uma nova ação."
                  )}
                </p>
              )}
              {i.cancelCode && (
                <p>
                  {t("Cancelamento: ")}
                  {userMessage(i.cancelCode)}
                </p>
              )}
              <details>
                <summary>{t("Identificadores para suporte")}</summary>
                <p>
                  {t("Operação: ")}
                  {o.id}
                  <br />
                  {t("Job: ")}
                  {i.jobId ?? t("não criado")}
                  <br />
                  {t("Destinos: ")}
                  {i.destinationIds.join(", ")}
                  <br />
                  {i.code} {i.cancelCode}
                </p>
              </details>
              <button className="secondary" onClick={() => onOpen(i.planId)}>
                {t("Abrir plano ")}
                {i.planName}
              </button>
            </div>
          ))}
          {editable &&
            o.items.some(i =>
              ["queued", "running", "uncertain"].includes(i.state)
            ) && (
              <button
                className="secondary"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await api<"UnifiedOperation">(
                      endpoint + "/" + o.id + "/cancel",
                      "POST",
                      {}
                    );
                    setRevision(n => n + 1);
                  })
                }
              >
                {t("Cancelar itens ainda não enviados")}
              </button>
            )}
        </article>
      ))}
    </section>
  );
}
