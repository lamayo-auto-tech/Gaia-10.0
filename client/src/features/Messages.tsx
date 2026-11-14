import { t, getLocale } from "../i18n";
import { userMessage } from "../api/messages";
import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import {
  data,
  value,
  Field,
  Secret,
  Feedback,
  Modal,
  useAction,
  Empty,
} from "./ui";
const statuses: Record<Schemas["Notification"]["state"], string> = {
  queued: "Na fila",
  sending: "Enviando",
  accepted: "Aceita pela Meta",
  sent: "Enviada",
  delivered: "Entregue",
  read: "Lida",
  failed: "Falhou",
  uncertain: "Resultado não confirmado",
  cancelled: "Cancelada",
};
export default function Messages({
  workspace,
  onConnections,
}: {
  workspace: Schemas["Workspace"];
  onConnections: () => void;
}) {
  const base = "/workspaces/" + workspace.id,
    action = useAction(),
    formAction = useAction(),
    editable = workspace.role !== "analyst";
  const [contacts, setContacts] = useState<Schemas["Contact"][]>([]),
    [connections, setConnections] = useState<Schemas["Integration"][]>([]),
    [notifications, setNotifications] = useState<Schemas["Notification"][]>([]),
    [decisions, setDecisions] = useState<Schemas["Decision"][]>([]),
    [editing, setEditing] = useState<Schemas["Contact"] | "new">(),
    [integration, setIntegration] = useState(""),
    [templates, setTemplates] = useState<Schemas["MessageTemplate"][]>([]),
    [templateId, setTemplateId] = useState(""),
    [parameters, setParameters] = useState<string[]>([]),
    [review, setReview] = useState<Schemas["MessageReview"]>(),
    [recipient, setRecipient] = useState(""),
    [decision, setDecision] = useState(""),
    [codeIndex, setCodeIndex] = useState(0),
    [allowApprovals, setAllowApprovals] = useState(false),
    [hasMore, setHasMore] = useState(false),
    [optIn, setOptIn] = useState(true);
  async function load() {
    const [c, i, n, d] = await Promise.all([
      api<"ContactList">(base + "/contacts"),
      api<"IntegrationList">(base + "/integrations"),
      api<"NotificationList">(base + "/notifications"),
      api<"DecisionList">(base + "/decisions"),
    ]);
    setContacts(c.items);
    setConnections(
      i.items.filter(i => i.provider === "whatsapp" && i.status === "connected")
    );
    setNotifications(n.items);
    setDecisions(d.items.filter(d => d.state === "proposed"));
  }
  useEffect(() => {
    void action.run(load);
  }, [workspace.id]);
  useEffect(() => {
    if (!notifications.some(n => ["queued", "sending"].includes(n.state)))
      return;
    const id = setTimeout(() => void action.run(load), 2000);
    return () => clearTimeout(id);
  }, [notifications]);
  const selected = typeof editing === "object" ? editing : undefined,
    template = templates.find(t => t.id === templateId),
    contact = contacts.find(c => c.id === recipient);
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("COMUNICAÇÃO COM CONSENTIMENTO")}</p>
          <h1>{t("Mensagens")}</h1>
          <p>
            {t(
              "Envie templates aprovados do WhatsApp Business e acompanhe os retornos disponíveis."
            )}
          </p>
        </div>
        {editable && (
          <button
            onClick={() => {
              setEditing("new");
              setAllowApprovals(false);
              setOptIn(true);
              formAction.clear();
            }}
          >
            {t("Adicionar contato")}
          </button>
        )}
      </div>
      <Feedback action={action} />
      <p className="notice">
        {t(
          "O envio de templates pode ser cobrado pela Meta. No aplicativo local, a confirmação inicial significa que a Meta aceitou a mensagem. Entrega, leitura e respostas exigem um webhook público HTTPS na hospedagem. Sem esse webhook, aprove recomendações no painel do GAIA."
        )}
      </p>
      {!connections.length && (
        <Empty title={t("Conecte o WhatsApp Business")}>
          {t(
            "Adicione e verifique a conexão com a conta e o número registrados na Meta."
          )}{" "}
          <button type="button" className="quiet" onClick={onConnections}>
            {t("Abrir conexões")}
          </button>
        </Empty>
      )}
      <div className="two align-start">
        <article className="card">
          <h2>{t("Contatos e consentimento")}</h2>
          {!contacts.length && (
            <p className="muted">
              {t(
                "Registre o consentimento do destinatário antes de enviar mensagens."
              )}
            </p>
          )}
          {contacts.map(c => (
            <div className="member" key={c.id}>
              <strong>{c.name}</strong>
              <span>{c.phone}</span>
              <small>
                {c.optIn
                  ? t("Consentimento ativo")
                  : t("Envio bloqueado · sem consentimento")}
                {c.allowApprovals ? t(" · Pode aprovar pelo WhatsApp") : ""}
              </small>
              <small>
                {c.consentSource} ·{" "}
                {new Date(c.consentAt).toLocaleDateString(getLocale())}
              </small>
              {editable && (
                <button
                  className="quiet"
                  onClick={() => {
                    setEditing(c);
                    setAllowApprovals(c.allowApprovals);
                    setOptIn(c.optIn);
                    formAction.clear();
                  }}
                >
                  {t("Editar consentimento")}
                </button>
              )}
            </div>
          ))}
        </article>
        {editable && (
          <article className="card">
            <h2>{t("Preparar uma mensagem")}</h2>
            <form
              onSubmit={e => {
                e.preventDefault();
                void action.run(async () => {
                  const result = await api<"MessageReview">(
                    base + "/notifications/review",
                    "POST",
                    {
                      integrationId: integration,
                      contactId: recipient,
                      templateId,
                      parameters: parameters.map((p, i) =>
                        decision && i === codeIndex ? t("código a gerar") : p
                      ),
                      decisionId: decision || null,
                      approvalParameterIndex: decision ? codeIndex : null,
                    }
                  );
                  setReview(result);
                });
              }}
            >
              <fieldset disabled={action.busy}>
                <Field label={t("Conexão WhatsApp Business")}>
                  <select
                    required
                    value={integration}
                    onChange={e => {
                      setIntegration(e.target.value);
                      setTemplates([]);
                      setTemplateId("");
                      setParameters([]);
                    }}
                  >
                    <option value="">{t("Selecione")}</option>
                    {connections.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <button
                  type="button"
                  className="secondary"
                  disabled={!integration || action.busy}
                  onClick={() =>
                    void action.run(async () => {
                      const r = await api<"MessageTemplateList">(
                        base + "/integrations/" + integration + "/templates",
                        "POST",
                        {}
                      );
                      setTemplates(r.items);
                      setHasMore(r.hasMore);
                    })
                  }
                >
                  {t("Consultar templates aprovados")}
                </button>
                <p className="muted">
                  {t(
                    "São aceitos templates de texto com variáveis numéricas, sem mídia ou botões dinâmicos."
                  )}{" "}
                  {hasMore &&
                    t(
                      "A Meta retornou uma lista parcial; os primeiros 100 itens foram consultados."
                    )}
                </p>
                <Field label={t("Destinatário com consentimento")}>
                  <select
                    required
                    value={recipient}
                    onChange={e => {
                      setRecipient(e.target.value);
                      setDecision("");
                    }}
                  >
                    <option value="">{t("Selecione")}</option>
                    {contacts
                      .filter(c => c.optIn)
                      .map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.phone}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label={t("Template aprovado")}>
                  <select
                    required
                    value={templateId}
                    onChange={e => {
                      const t = templates.find(t => t.id === e.target.value);
                      setTemplateId(e.target.value);
                      setParameters(
                        Array.from({ length: t?.parameterCount ?? 0 }, () => "")
                      );
                      setDecision("");
                      setCodeIndex(0);
                    }}
                  >
                    <option value="">{t("Selecione após consultar")}</option>
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} · {t.language}
                      </option>
                    ))}
                  </select>
                </Field>
                {template && <p className="notice pre-wrap">{template.body}</p>}
                {parameters.map((p, index) => (
                  <Field key={index} label={t("Variável ") + (index + 1)}>
                    <input
                      required={!decision || codeIndex !== index}
                      disabled={!!decision && codeIndex === index}
                      maxLength={1024}
                      value={
                        decision && codeIndex === index
                          ? "Código de aprovação será gerado"
                          : p
                      }
                      onChange={e =>
                        setParameters(old =>
                          old.map((v, i) => (i === index ? e.target.value : v))
                        )
                      }
                    />
                  </Field>
                ))}
                {contact?.allowApprovals &&
                  template &&
                  template.parameterCount > 0 && (
                    <>
                      <Field
                        label={t(
                          "Incluir aprovação de recomendação (requer webhook público)"
                        )}
                      >
                        <select
                          value={decision}
                          onChange={e => setDecision(e.target.value)}
                        >
                          <option value="">
                            {t("Enviar somente notificação")}
                          </option>
                          {decisions.map(d => (
                            <option key={d.id} value={d.id}>
                              {d.reason.slice(0, 100)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      {decision && (
                        <>
                          <Field
                            label={t(
                              "Variável que receberá o comando de aprovação"
                            )}
                          >
                            <select
                              value={codeIndex}
                              onChange={e =>
                                setCodeIndex(Number(e.target.value))
                              }
                            >
                              {parameters.map((_, i) => (
                                <option key={i} value={i}>
                                  {t("Variável ")}
                                  {i + 1}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <p className="muted">
                            {t(
                              "O destinatário deverá responder com APROVAR e o código recebido. A autorização expira e continua sujeita aos limites do espaço."
                            )}
                          </p>
                        </>
                      )}
                    </>
                  )}
                <button disabled={action.busy || !template}>
                  {t("Revisar mensagem e custo")}
                </button>
              </fieldset>
            </form>
          </article>
        )}
      </div>
      <article className="card">
        <div className="section-line">
          <h2>{t("Histórico de envios")}</h2>
          <button className="quiet" onClick={() => void action.run(load)}>
            {t("Atualizar")}
          </button>
        </div>
        {!notifications.length ? (
          <p className="muted">
            {t("Nenhuma mensagem enviada por este espaço.")}
          </p>
        ) : (
          <div className="table-scroll">
            <table>
              <caption>{t("Últimas 100 mensagens")}</caption>
              <thead>
                <tr>
                  <th>{t("Contato")}</th>
                  <th>{t("Estado")}</th>
                  <th>{t("Atualização")}</th>
                  <th>{t("Referência")}</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map(n => (
                  <tr key={n.id}>
                    <td>
                      {contacts.find(c => c.id === n.contactId)?.name ??
                        t("Contato")}
                    </td>
                    <td>
                      {t(statuses[n.state])}
                      {n.code && (
                        <small className="block">
                          {" "}
                          · {userMessage(n.code)}
                        </small>
                      )}
                    </td>
                    <td>{new Date(n.updatedAt).toLocaleString(getLocale())}</td>
                    <td>{n.id.slice(0, 8)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
      {editing && (
        <Modal
          title={selected ? t("Editar consentimento") : t("Adicionar contato")}
          onClose={() => setEditing(undefined)}
        >
          <form
            onSubmit={e => {
              const f = data(e);
              void formAction.run(async () => {
                await api<"Contact">(
                  base + "/contacts" + (selected ? "/" + selected.id : ""),
                  selected ? "PUT" : "POST",
                  {
                    name: value(f, "name"),
                    phone: value(f, "phone"),
                    optIn,
                    consentSource: value(f, "source"),
                    allowApprovals: allowApprovals && optIn,
                    password: value(f, "password"),
                    ...(selected ? { version: selected.version } : {}),
                  }
                );
                setEditing(undefined);
                await load();
              });
            }}
          >
            <fieldset disabled={formAction.busy}>
              <Field label={t("Nome do contato")}>
                <input
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={selected?.name}
                />
              </Field>
              <Field
                label={t("Número com código de país")}
                hint={t(
                  "Exemplo: +5511999999999. Use apenas o número completo autorizado pelo destinatário."
                )}
              >
                <input
                  name="phone"
                  type="tel"
                  required
                  pattern="\+[1-9][0-9]{7,14}"
                  maxLength={16}
                  defaultValue={selected?.phone}
                />
              </Field>
              <Field
                label={t("Como o consentimento foi obtido")}
                hint={t(
                  "Registre a fonte e a data da autorização. Não inclua informações sensíveis desnecessárias."
                )}
              >
                <textarea
                  name="source"
                  required
                  maxLength={1000}
                  defaultValue={selected?.consentSource}
                />
              </Field>
              <label className="check">
                <input
                  type="checkbox"
                  checked={optIn}
                  onChange={e => {
                    setOptIn(e.target.checked);
                    if (!e.target.checked) setAllowApprovals(false);
                  }}
                />
                {t(
                  "O destinatário autorizou receber estas mensagens. Desmarque para bloquear novos envios."
                )}
              </label>
              {workspace.role === "owner" && (
                <label className="check">
                  <input
                    type="checkbox"
                    disabled={!optIn}
                    checked={allowApprovals}
                    onChange={e => setAllowApprovals(e.target.checked)}
                  />
                  {t(
                    "Autorizo este número a aprovar recomendações usando meu acesso de proprietário, incluindo ações que podem gerar gasto."
                  )}
                </label>
              )}
              {allowApprovals && (
                <Secret
                  name="password"
                  label={t("Confirme sua senha para autorizar aprovações")}
                  autoComplete="current-password"
                />
              )}
              <Feedback action={formAction} />
              <button disabled={formAction.busy}>
                {t("Salvar consentimento")}
              </button>
            </fieldset>
          </form>
        </Modal>
      )}
      {review && (
        <Modal
          title={t("Confirmar envio pelo WhatsApp")}
          onClose={() => setReview(undefined)}
        >
          <p>
            {t("Destinatário: ")}
            <strong>{review.recipient}</strong>
          </p>
          <p className="notice pre-wrap">{review.body}</p>
          <p>
            {t(
              "A Meta pode cobrar por este template. O GAIA limita o espaço a 100 envios por 24 horas e 10 por minuto."
            )}
          </p>
          {review.approvalCodeIncluded && (
            <p className="notice">
              {t(
                "A mensagem contém uma autorização de ação. O destinatário poderá confirmar a recomendação até a expiração, se o webhook público estiver configurado."
              )}
            </p>
          )}
          <form
            onSubmit={e => {
              e.preventDefault();
              void action.run(async () => {
                await api<"Notification">(base + "/notifications", "POST", {
                  approvalId: review.approvalId,
                  confirmation: review.confirmation,
                });
                setReview(undefined);
                await load();
              });
            }}
          >
            <label className="check">
              <input type="checkbox" required />
              {t(
                "Revisei o destinatário e o conteúdo e autorizo o envio e eventual cobrança pela Meta."
              )}
            </label>
            <Feedback action={action} />
            <button disabled={action.busy}>{t("Confirmar envio")}</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
