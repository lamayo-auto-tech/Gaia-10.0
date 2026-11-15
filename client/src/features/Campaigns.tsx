import { t, getLocale } from "../i18n";
import { useEffect, useState } from "react";
import { api, money, minorUnits, type Schemas } from "../api/product";
import { data, value, Field, Modal, Feedback, useAction, Empty } from "./ui";
export const objectives: Record<string, string> = {
  awareness: "Reconhecimento",
  traffic: "Tráfego",
  leads: "Cadastros e contatos",
  sales: "Vendas",
};
const channels: Record<string, string> = {
  undecided: "Escolher depois",
  meta: "Meta Ads",
  google_ads: "Google Ads",
};
export default function Campaigns({
  workspace,
}: {
  workspace: Schemas["Workspace"];
}) {
  const [items, setItems] = useState<Schemas["Campaign"][]>([]),
    [next, setNext] = useState<string | null>(null),
    [loaded, setLoaded] = useState(false),
    [editing, setEditing] = useState<Schemas["Campaign"] | "new">(),
    [filter, setFilter] = useState(""),
    [status, setStatus] = useState("all"),
    [confirmation, setConfirmation] = useState<Schemas["Campaign"]>();
  const action = useAction(),
    formAction = useAction(),
    base = "/workspaces/" + workspace.id + "/campaigns",
    canEdit = workspace.role !== "analyst";
  async function load(more = false) {
    const r = await api<"CampaignList">(
      base + (more && next ? "?before=" + encodeURIComponent(next) : "")
    );
    setItems(old => (more ? [...old, ...r.items] : r.items));
    setNext(r.nextCursor);
    setLoaded(true);
  }
  useEffect(() => {
    void action.run(() => load());
  }, [workspace.id]);
  const selected = typeof editing === "object" ? editing : undefined;
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("SEU PLANEJAMENTO")}</p>
          <h1>{t("Campanhas")}</h1>
          <p>
            {t("Organize objetivos, público e orçamento antes de anunciar.")}
          </p>
        </div>
        {canEdit && (
          <button
            onClick={() => {
              formAction.clear();
              setEditing("new");
            }}
          >
            {t("Criar campanha")}
          </button>
        )}
      </div>
      <Feedback action={action} />
      <div className="toolbar">
        <Field label={t("Buscar campanhas")}>
          <input
            type="search"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder={t("Nome da campanha")}
          />
        </Field>
        <Field label={t("Mostrar")}>
          <select value={status} onChange={e => setStatus(e.target.value)}>
            <option value="all">{t("Todas")}</option>
            <option value="draft">{t("Rascunhos")}</option>
            <option value="archived">{t("Arquivadas")}</option>
          </select>
        </Field>
        <button
          className="secondary"
          disabled={action.busy}
          onClick={() => void action.run(() => load())}
        >
          {t("Atualizar")}
        </button>
      </div>
      {loaded && items.length === 0 ? (
        <Empty title={t("Sua primeira campanha começa aqui")}>
          {t(
            "Crie um rascunho. Você pode salvar e editar sem conectar uma conta de anúncios."
          )}
        </Empty>
      ) : (
        <div className="campaign-grid">
          {items
            .filter(
              c =>
                c.name
                  .toLocaleLowerCase(getLocale())
                  .includes(filter.toLocaleLowerCase(getLocale())) &&
                (status === "all" || c.status === status)
            )
            .map(c => (
              <article className="card" key={c.id}>
                <div className="row">
                  <span className="pill">
                    {c.status === "draft" ? t("Rascunho") : "Arquivada"}
                  </span>
                  <span className="muted">{t(channels[c.channel])}</span>
                </div>
                <h2>{c.name}</h2>
                <p>{t(objectives[c.objective])}</p>
                <dl>
                  <dt>{t("Orçamento planejado")}</dt>
                  <dd>{money(c.budgetMinor, c.currency)}</dd>
                  <dt>{t("Início")}</dt>
                  <dd>
                    {c.startsOn
                      ? c.startsOn.split("-").reverse().join("/")
                      : t("Sem data")}
                  </dd>
                </dl>
                <div className="actions">
                  <button
                    className="secondary"
                    onClick={() => {
                      formAction.clear();
                      setEditing(c);
                    }}
                  >
                    {canEdit && c.status === "draft"
                      ? t("Editar")
                      : t("Ver detalhes")}
                  </button>
                  {canEdit && (
                    <button
                      className="quiet"
                      onClick={() => setConfirmation(c)}
                    >
                      {c.status === "draft" ? "Arquivar" : t("Restaurar")}
                    </button>
                  )}
                </div>
              </article>
            ))}
        </div>
      )}
      {next && (
        <button
          className="secondary"
          disabled={action.busy}
          onClick={() => void action.run(() => load(true))}
        >
          {t("Carregar mais campanhas")}
        </button>
      )}
      <p className="notice muted">
        {t(
          "Rascunhos ficam neste computador. Salvar uma campanha não publica anúncios e não gera gasto nas plataformas. Métricas de anúncios ainda não estão disponíveis nesta versão."
        )}
      </p>
      {editing && (
        <Modal
          title={selected ? t("Detalhes da campanha") : t("Criar campanha")}
          onClose={() => setEditing(undefined)}
        >
          <form
            onSubmit={e => {
              const f = data(e);
              void formAction.run(async () => {
                const body = {
                  name: value(f, "name"),
                  objective: value(f, "objective"),
                  channel: value(f, "channel"),
                  budgetMinor: minorUnits(value(f, "budget")),
                  currency: value(f, "currency"),
                  audience: value(f, "audience"),
                  notes: value(f, "notes"),
                  startsOn: value(f, "startsOn") || null,
                  endsOn: value(f, "endsOn") || null,
                  ...(selected ? { version: selected.version } : {}),
                };
                await api<"Campaign">(
                  base + (selected ? "/" + selected.id : ""),
                  selected ? "PUT" : "POST",
                  body
                );
                setEditing(undefined);
                await load();
              }, "Campanha salva.");
            }}
          >
            <Feedback action={formAction} />
            <fieldset
              disabled={
                formAction.busy || !canEdit || selected?.status === "archived"
              }
            >
              <Field label={t("Nome da campanha")}>
                <input
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={selected?.name}
                  autoFocus
                />
              </Field>
              <div className="two">
                <Field label={t("Objetivo")}>
                  <select
                    name="objective"
                    defaultValue={selected?.objective ?? "traffic"}
                  >
                    {Object.entries(objectives).map(([k, v]) => (
                      <option value={k} key={k}>
                        {t(v)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Canal">
                  <select
                    name="channel"
                    defaultValue={selected?.channel ?? "undecided"}
                  >
                    {Object.entries(channels).map(([k, v]) => (
                      <option value={k} key={k}>
                        {t(v)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label={t("Orçamento total planejado")}
                  hint={t("Exemplo: 250,00. Este valor não autoriza gastos.")}
                >
                  <input
                    name="budget"
                    inputMode="decimal"
                    required
                    pattern="[0-9]{1,10}([.,][0-9]{1,2})?"
                    defaultValue={
                      selected
                        ? (Number(selected.budgetMinor) / 100)
                            .toFixed(2)
                            .replace(".", ",")
                        : "0,00"
                    }
                  />
                </Field>
                <Field label={t("Moeda")}>
                  <select
                    name="currency"
                    defaultValue={selected?.currency ?? "BRL"}
                  >
                    <option value="BRL">{t("Real (BRL)")}</option>
                    <option value="USD">{t("Dólar (USD)")}</option>
                    <option value="EUR">{t("Euro (EUR)")}</option>
                  </select>
                </Field>
                <Field label={t("Data de início")}>
                  <input
                    type="date"
                    name="startsOn"
                    defaultValue={selected?.startsOn ?? ""}
                  />
                </Field>
                <Field label={t("Data de término")}>
                  <input
                    type="date"
                    name="endsOn"
                    defaultValue={selected?.endsOn ?? ""}
                  />
                </Field>
              </div>
              <Field
                label={t("Público")}
                hint={t(
                  "Descreva quem deseja alcançar. Evite dados pessoais sensíveis."
                )}
              >
                <textarea
                  name="audience"
                  maxLength={4000}
                  rows={3}
                  defaultValue={selected?.audience}
                />
              </Field>
              <Field label={t("Anotações e mensagem")}>
                <textarea
                  name="notes"
                  maxLength={10000}
                  rows={4}
                  defaultValue={selected?.notes}
                />
              </Field>
            </fieldset>
            <div className="actions">
              {canEdit && (!selected || selected.status === "draft") && (
                <button disabled={formAction.busy}>
                  {t("Salvar campanha")}
                </button>
              )}
              <button
                type="button"
                className="secondary"
                onClick={() => setEditing(undefined)}
              >
                {t("Fechar")}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {confirmation && (
        <Modal
          title={
            confirmation.status === "draft"
              ? t("Arquivar campanha?")
              : t("Restaurar campanha?")
          }
          onClose={() => setConfirmation(undefined)}
        >
          <p>
            {confirmation.name}
            {t(". O registro será preservado.")}
          </p>
          <Feedback action={formAction} />
          <div className="actions">
            <button
              disabled={formAction.busy}
              onClick={() =>
                void formAction.run(async () => {
                  await api<"Campaign">(
                    base + "/" + confirmation.id + "/archive",
                    "POST",
                    { version: confirmation.version }
                  );
                  setConfirmation(undefined);
                  await load();
                })
              }
            >
              {t("Confirmar")}
            </button>
            <button
              className="secondary"
              onClick={() => setConfirmation(undefined)}
            >
              {t("Cancelar")}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
