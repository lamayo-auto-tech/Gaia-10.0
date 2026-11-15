import { t, getLocale, decimalSeparator } from "../i18n";
import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { Field, Feedback, useAction } from "./ui";
import PlanBenefits from "./PlanBenefits";
import PicPayPixInfo from "./PicPayPixInfo";
function exactMoney(minor: string, currency: string) {
  const value = BigInt(minor),
    digits =
      new Intl.NumberFormat(getLocale(), {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2;
  const unit = 10n ** BigInt(digits),
    absolute = value < 0n ? -value : value;
  return `${value < 0n ? "−" : ""}${(absolute / unit).toLocaleString(getLocale())}${digits ? decimalSeparator() + (absolute % unit).toString().padStart(digits, "0") : ""} ${currency}`;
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
    ? new Intl.DateTimeFormat(getLocale(), {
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
        <p className="eyebrow">{t("GAIA WEB")}</p>
        <h1 id="billing-title">{t("Assinatura e cobrança")}</h1>
        <p>
          {t("Uma assinatura para este espaço de trabalho:")}{" "}
          <strong>{workspace.name}</strong>.
        </p>
      </div>
      <PlanBenefits deployment="web" />
      <PicPayPixInfo />
      <Feedback action={action} />
      {returned && (
        <p className="notice" role="status">
          {returned === "cancel"
            ? t(
                "Você voltou da contratação. Nenhum acesso pago é liberado por este retorno."
              )
            : t(
                "Você voltou do Stripe. Aguarde a confirmação do pagamento nesta tela."
              )}
        </p>
      )}
      {!snapshot ? (
        <p role="status">{t("Carregando assinatura…")}</p>
      ) : (
        <>
          {snapshot.mode === "test" && (
            <p className="notice">
              {t(
                "Ambiente de teste Stripe. Estes pagamentos não são cobranças reais."
              )}
            </p>
          )}
          <article className="card">
            <h2>{t("GAIA mensal")}</h2>
            <p className="billing-price">
              <strong>{t("R$ 79,90")}</strong>{" "}
              {t(" por mês por espaço de trabalho")}
            </p>
            <p>
              {t(
                "Inclui ferramentas de gestão e publicação de anúncios nos formatos disponíveis, com revisão, aprovação e limites de segurança."
              )}
            </p>
            <p>
              {t(
                "A verba de mídia é paga diretamente às plataformas de anúncios. Serviços de IA usam as conexões e limites configurados. Não há garantia de alcance, vendas ou aprovação pela rede."
              )}
            </p>
            <dl className="detail-grid">
              <div>
                <dt>{t("Assinatura")}</dt>
                <dd>
                  {t(statusLabels[snapshot.status] ?? t("Em conferência"))}
                </dd>
              </div>
              <div>
                <dt>{t("Acesso pago confirmado")}</dt>
                <dd>{snapshot.paid ? t("Sim") : t("Ainda não")}</dd>
              </div>
              <div>
                <dt>{t("Fim do período atual")}</dt>
                <dd>{date(snapshot.periodEnd)}</dd>
              </div>
              <div>
                <dt>{t("Pagamento confirmado até")}</dt>
                <dd>{date(snapshot.paidThrough)}</dd>
              </div>
            </dl>
            {snapshot.cancelAtPeriodEnd && (
              <p className="notice">
                {t(
                  "Cancelamento agendado. O acesso termina no fim do período pago, salvo alteração confirmada pelo Stripe."
                )}
              </p>
            )}
            {!snapshot.paid && (
              <p className="notice">
                {t(
                  reasonLabels[snapshot.reason] ??
                    t(
                      "Confirme a assinatura para criar publicações, retomar anúncios e aumentar orçamentos."
                    )
                )}
              </p>
            )}
            <p>
              {t(
                "Consulta de dados, pausa de anúncios e redução manual de orçamento permanecem disponíveis. A cobrança nunca ativa uma campanha automaticamente."
              )}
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
                        label: t("Continuar no Checkout seguro do Stripe"),
                      });
                    })
                  }
                >
                  {t("Assinar por R$ 79,90/mês")}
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
                        label: t("Abrir Gerenciar assinatura no Stripe"),
                      });
                    })
                  }
                >
                  {t("Gerenciar assinatura")}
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
                  {t("Verificar pagamento")}
                </button>
              </div>
            ) : (
              <p>
                {t(
                  "O proprietário deste espaço gerencia pagamentos e cancelamento."
                )}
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
              {t(
                "O cartão é informado somente na página hospedada pelo Stripe."
              )}
            </p>
          </article>
          {snapshot.canManage && snapshot.configured && (
            <>
              <article className="card">
                <h2>{t("Perfil de cobrança")}</h2>
                <p>
                  {t(
                    "Perfil autodeclarado, sem verificação de identidade. CPF e CNPJ não são coletados nesta tela."
                  )}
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
                  <Field label={t("Tipo de pessoa")}>
                    <select
                      value={profile}
                      onChange={e =>
                        setProfile(e.target.value as "individual" | "company")
                      }
                    >
                      <option value="individual">{t("Pessoa física")}</option>
                      <option value="company">{t("Pessoa jurídica")}</option>
                    </select>
                  </Field>
                  <button className="secondary" disabled={action.busy}>
                    {t("Salvar perfil")}
                  </button>
                </form>
              </article>
              <article className="card">
                <h2>{t("Faturas")}</h2>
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
                  {t("Consultar faturas")}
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
                                open: t("Em aberto"),
                                draft: t("Em preparação"),
                                void: "Anulada",
                                uncollectible: t("Não recebida"),
                              } as Record<string, string>
                            )[i.status] ?? t("Em conferência")}
                          </span>
                          {i.url && (
                            <a href={i.url} rel="noreferrer">
                              {t("Ver fatura no Stripe")}
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>{t("Nenhuma fatura disponível para este espaço.")}</p>
                  ))}
                {invoices?.hasMore && (
                  <p>
                    {t(
                      "Mostrando as 20 faturas mais recentes. Consulte o histórico completo em Gerenciar assinatura."
                    )}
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
