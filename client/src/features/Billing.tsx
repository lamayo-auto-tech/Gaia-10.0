import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { Field, Feedback, useAction } from "./ui";
function exactMoney(minor: string, currency: string) {
  const value = BigInt(minor),
    digits =
      new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2;
  const unit = 10n ** BigInt(digits),
    absolute = value < 0n ? -value : value;
  return `${value < 0n ? "−" : ""}${(absolute / unit).toLocaleString("pt-BR")}${digits ? "," + (absolute % unit).toString().padStart(digits, "0") : ""} ${currency}`;
}

const statusLabels: Record<string, string> = {
  none: "Sem assinatura",
  active: "Ativa",
  incomplete: "Pagamento pendente",
  incomplete_expired: "Contratação expirada",
  past_due: "Pagamento em atraso",
  unpaid: "Pagamento não confirmado",
  canceled: "Cancelada",
  paused: "Pausada",
  trialing: "Período de teste sem acesso pago",
  conflict: "Conferência necessária",
  unrecognized_plan: "Plano em conferência",
};
const reasonLabels: Record<string, string> = {
  not_configured: "A contratação ainda não está disponível nesta instalação.",
  sync_pending:
    "Aguardando confirmação atualizada do Stripe. O retorno do Checkout sozinho não libera o plano.",
  payment_pending:
    "O pagamento ainda não foi confirmado. Confira a fatura em Gerenciar assinatura.",
  refunded: "O pagamento foi reembolsado. Confira a situação da assinatura.",
  action_required:
    "O cartão precisa de confirmação adicional. Confira a fatura ou abra Gerenciar assinatura no Stripe.",
  disputed: "Há uma contestação de pagamento em conferência.",
  reconciliation_required:
    "A cobrança precisa de conferência pelo responsável antes de outra contratação.",
};
const date = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "long",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(value))
    : "—";
export default function Billing({
  workspace,
}: {
  workspace: Schemas["Workspace"];
}) {
  const [snapshot, setSnapshot] = useState<Schemas["BillingSnapshot"]>(),
    [invoices, setInvoices] = useState<Schemas["BillingInvoices"]>(),
    [profile, setProfile] = useState<"individual" | "company">("individual"),
    [link, setLink] = useState<{ url: string; label: string }>(),
    action = useAction(),
    base = `/workspaces/${workspace.id}/billing`;
  const load = async () => {
    const s = await api<"BillingSnapshot">(base);
    setSnapshot(s);
    if (s.configured && s.canManage) {
      const p = await api<"BillingProfile">(base + "/profile");
      setProfile(p.personType);
    }
  };
  useEffect(() => {
    void action.run(load);
  }, [workspace.id]);
  useEffect(() => {
    const timer = setInterval(() => {
      void api<"BillingSnapshot">(base)
        .then(setSnapshot)
        .catch(() => {});
    }, 15000);
    return () => clearInterval(timer);
  }, [workspace.id]);
  const returned = new URLSearchParams(window.location.search).get("billing");
  return (
    <section className="stack" aria-labelledby="billing-title">
      <div>
        <p className="eyebrow">GAIA WEB</p>
        <h1 id="billing-title">Assinatura e cobrança</h1>
        <p>
          Uma assinatura para este espaço de trabalho:{" "}
          <strong>{workspace.name}</strong>.
        </p>
      </div>
      <Feedback action={action} />
      {returned && (
        <p className="notice" role="status">
          {returned === "cancel"
            ? "Você voltou da contratação. Nenhum acesso pago é liberado por este retorno."
            : "Você voltou do Stripe. Aguarde a confirmação do pagamento nesta tela."}
        </p>
      )}
      {!snapshot ? (
        <p role="status">Carregando assinatura…</p>
      ) : (
        <>
          {snapshot.mode === "test" && (
            <p className="notice">
              Ambiente de teste Stripe. Estes pagamentos não são cobranças
              reais.
            </p>
          )}
          <article className="card">
            <h2>GAIA mensal</h2>
            <p className="billing-price">
              <strong>R$ 79,90</strong> por mês por espaço de trabalho
            </p>
            <p>
              Inclui ferramentas de gestão e publicação de anúncios nos formatos
              disponíveis, com revisão, aprovação e limites de segurança.
            </p>
            <p>
              A verba de mídia é paga diretamente às plataformas de anúncios.
              Serviços de IA usam as conexões e limites configurados. Não há
              garantia de alcance, vendas ou aprovação pela rede.
            </p>
            <dl className="detail-grid">
              <div>
                <dt>Assinatura</dt>
                <dd>{statusLabels[snapshot.status] ?? "Em conferência"}</dd>
              </div>
              <div>
                <dt>Acesso pago confirmado</dt>
                <dd>{snapshot.paid ? "Sim" : "Ainda não"}</dd>
              </div>
              <div>
                <dt>Fim do período atual</dt>
                <dd>{date(snapshot.periodEnd)}</dd>
              </div>
              <div>
                <dt>Pagamento confirmado até</dt>
                <dd>{date(snapshot.paidThrough)}</dd>
              </div>
            </dl>
            {snapshot.cancelAtPeriodEnd && (
              <p className="notice">
                Cancelamento agendado. O acesso termina no fim do período pago,
                salvo alteração confirmada pelo Stripe.
              </p>
            )}
            {!snapshot.paid && (
              <p className="notice">
                {reasonLabels[snapshot.reason] ??
                  "Confirme a assinatura para criar publicações, retomar anúncios e aumentar orçamentos."}
              </p>
            )}
            <p>
              Consulta de dados, pausa de anúncios e redução manual de orçamento
              permanecem disponíveis. A cobrança nunca ativa uma campanha
              automaticamente.
            </p>
            {snapshot.canManage ? (
              <div className="actions">
                <button
                  disabled={
                    action.busy ||
                    !snapshot.configured ||
                    !["none", "canceled", "incomplete_expired"].includes(
                      snapshot.status
                    )
                  }
                  onClick={() =>
                    void action.run(async () => {
                      setLink(undefined);
                      const r = await api<"BillingLink">(
                        base + "/checkout",
                        "POST",
                        {}
                      );
                      setLink({
                        ...r,
                        label: "Continuar no Checkout seguro do Stripe",
                      });
                    })
                  }
                >
                  Assinar por R$ 79,90/mês
                </button>
                <button
                  className="secondary"
                  disabled={
                    action.busy || !snapshot.configured || !snapshot.hasCustomer
                  }
                  onClick={() =>
                    void action.run(async () => {
                      setLink(undefined);
                      const r = await api<"BillingLink">(
                        base + "/portal",
                        "POST",
                        {}
                      );
                      setLink({
                        ...r,
                        label: "Abrir Gerenciar assinatura no Stripe",
                      });
                    })
                  }
                >
                  Gerenciar assinatura
                </button>
                <button
                  className="secondary"
                  disabled={
                    action.busy || !snapshot.configured || !snapshot.hasCustomer
                  }
                  onClick={() =>
                    void action.run(async () => {
                      setSnapshot(
                        await api<"BillingSnapshot">(base + "/sync", "POST", {})
                      );
                    }, "Verificação solicitada. Aguarde a atualização da assinatura.")
                  }
                >
                  Verificar pagamento
                </button>
              </div>
            ) : (
              <p>
                O proprietário deste espaço gerencia pagamentos e cancelamento.
              </p>
            )}
            {link && (
              <p className="notice">
                <a href={link.url} rel="noreferrer">
                  {link.label}
                </a>
              </p>
            )}
            <p className="muted">
              O cartão é informado somente na página hospedada pelo Stripe.
            </p>
          </article>
          {snapshot.canManage && snapshot.configured && (
            <>
              <article className="card">
                <h2>Perfil de cobrança</h2>
                <p>
                  Perfil autodeclarado, sem verificação de identidade. CPF e
                  CNPJ não são coletados nesta tela.
                </p>
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    void action.run(async () => {
                      await api<"BillingProfile">(base + "/profile", "PUT", {
                        personType: profile,
                      });
                    }, "Perfil de cobrança salvo.");
                  }}
                >
                  <Field label="Tipo de pessoa">
                    <select
                      value={profile}
                      onChange={e =>
                        setProfile(e.target.value as "individual" | "company")
                      }
                    >
                      <option value="individual">Pessoa física</option>
                      <option value="company">Pessoa jurídica</option>
                    </select>
                  </Field>
                  <button className="secondary" disabled={action.busy}>
                    Salvar perfil
                  </button>
                </form>
              </article>
              <article className="card">
                <h2>Faturas</h2>
                <button
                  className="secondary"
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(async () => {
                      setInvoices(
                        await api<"BillingInvoices">(base + "/invoices")
                      );
                    })
                  }
                >
                  Consultar faturas
                </button>
                {invoices &&
                  (invoices.items.length ? (
                    <ul className="billing-invoices">
                      {invoices.items.map(i => (
                        <li key={i.id}>
                          <strong>{date(i.createdAt)}</strong>
                          <span>
                            {exactMoney(i.amountDueMinor, i.currency)} ·{" "}
                            {(
                              {
                                paid: "Paga",
                                open: "Em aberto",
                                draft: "Em preparação",
                                void: "Anulada",
                                uncollectible: "Não recebida",
                              } as Record<string, string>
                            )[i.status] ?? "Em conferência"}
                          </span>
                          {i.url && (
                            <a href={i.url} rel="noreferrer">
                              Ver fatura no Stripe
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>Nenhuma fatura disponível para este espaço.</p>
                  ))}
                {invoices?.hasMore && (
                  <p>
                    Mostrando as 20 faturas mais recentes. Consulte o histórico
                    completo em Gerenciar assinatura.
                  </p>
                )}
              </article>
            </>
          )}
        </>
      )}
    </section>
  );
}
