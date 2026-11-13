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
      <p className="eyebrow">REVISÃO · APROVAÇÃO · ACOMPANHAMENTO</p>
      <h1>Operações unificadas</h1>
      <p>
        Revise uma ação sobre até 20 planos gerenciados e acompanhe o resultado
        de cada item.
      </p>
      <p className="muted">
        Selecione destinos Meta ou Google já vinculados. Os destinos de um mesmo
        plano compartilham a execução. Campanhas externas precisam de adoção
        própria antes de receber controles.
      </p>
      <Feedback action={action} />
      {truncated && (
        <p role="status">
          A seleção mostra até 100 planos; pode haver outros planos fora desta
          lista.
        </p>
      )}
      {(error || plansError) && (
        <p role="alert">
          Não foi possível atualizar todos os registros. Atualize antes de
          revisar uma nova ação.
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
        Atualizar operações e planos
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
          <legend>Selecionar ação e destinos</legend>
          <label>
            Ação do lote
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
              Novo orçamento diário por plano (moeda de cada plano)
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
                Distribuído apenas entre os destinos selecionados em cada plano.
                Confira moeda, conta e valor na revisão.
              </small>
            </label>
          )}
          {operation === "sync_metrics" && (
            <div className="actions">
              <label>
                De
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
                Até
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
            <p role="status">Carregando planos e destinos…</p>
          ) : plans.length === 0 ? (
            <p>Nenhum plano gerenciado disponível.</p>
          ) : (
            plans.map(({ plan, destinations }) => (
              <article className="card" key={plan.id}>
                <h3>{plan.blueprint.name}</h3>
                <p>
                  {plan.blueprint.currency} · versão {plan.version}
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
                    {d.provider === "meta" ? "Meta Ads" : "Google Ads"} · conta{" "}
                    {d.accountId ?? "não vinculada"} · campanha{" "}
                    {d.externalCampaignId ?? "sem publicação confirmada"}
                  </label>
                ))}
              </article>
            ))
          )}
          <p>
            {count} de 20 planos selecionados. A revisão pode bloquear itens
            individualmente.
          </p>
          <button disabled={count === 0 || action.busy}>Revisar lote</button>
        </fieldset>
      </form>
      {!editable && (
        <p>
          Você pode acompanhar as operações. Criar e cancelar exige permissão de
          edição.
        </p>
      )}
      {review && (
        <article className="card" aria-label="Revisão do lote">
          <h2>Revisão: {actions[review.action]}</h2>
          {review.items.map(i => (
            <div key={i.planId}>
              <h3>
                {i.planName} · {i.status === "ready" ? "Elegível" : "Bloqueado"}
              </h3>
              <p>{i.summary}</p>
              {i.code && (
                <details>
                  <summary>Detalhes do bloqueio</summary>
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
                A confirmação cria jobs para os itens elegíveis. O envio
                revalida permissões, versões e limites; um item pode ser
                bloqueado após esta revisão.
              </p>
              <p>
                Validade: {new Date(review.expiresAt!).toLocaleString()}.{" "}
                {expired ? "Revisão expirada; revise novamente." : ""}
              </p>
              <label>
                Digite a confirmação exibida
                <input
                  readOnly
                  value={review.confirmation ?? ""}
                  aria-label="Confirmação exigida"
                />
              </label>
              <label>
                Confirmação do lote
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
                Aprovar itens elegíveis
              </button>
            </form>
          )}
        </article>
      )}
      <h2>Operações recentes</h2>
      <p className="muted">
        Até 100 operações. Atualização local a cada 15 segundos; conclusão do
        job não comprova entrega ou cobrança.
      </p>
      {!operations.length && <p>Nenhuma operação registrada.</p>}
      {operations.map(o => (
        <article className="card" key={o.id}>
          <h3>
            {actions[o.action]} · {states[o.state]}
          </h3>
          <small>{new Date(o.createdAt).toLocaleString()}</small>
          {o.items.map(i => (
            <div key={i.planId}>
              <h4>
                {i.planName} · {states[i.state]}
              </h4>
              <p>{i.destinationIds.length} destino(s) selecionado(s).</p>
              {i.code && <p>{userMessage(i.code)}</p>}
              {i.state === "failed" && (
                <p>
                  Uma falha não desfaz etapas já executadas. Confira o plano
                  antes de solicitar uma nova ação.
                </p>
              )}
              {i.cancelCode && <p>Cancelamento: {userMessage(i.cancelCode)}</p>}
              <details>
                <summary>Identificadores para suporte</summary>
                <p>
                  Operação: {o.id}
                  <br />
                  Job: {i.jobId ?? "não criado"}
                  <br />
                  Destinos: {i.destinationIds.join(", ")}
                  <br />
                  {i.code} {i.cancelCode}
                </p>
              </details>
              <button className="secondary" onClick={() => onOpen(i.planId)}>
                Abrir plano {i.planName}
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
                Cancelar itens ainda não enviados
              </button>
            )}
        </article>
      ))}
    </section>
  );
}
