import { t } from "../i18n";
import Updates from "./Updates";
import { useEffect, useState } from "react";
import { api, raw, currentAccess, type Schemas } from "../api/product";
import {
  data,
  value,
  Field,
  Secret,
  Modal,
  Feedback,
  useAction,
  date,
} from "./ui";
export const roles: Record<string, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  analyst: "Leitura",
};
const actions: Record<string, string> = {
  "workspace.created": "Espaço criado",
  "member.invited": "Convite criado",
  "member.joined": "Membro entrou",
  "member.role_changed": "Permissão alterada",
  "member.removed": "Membro removido",
  "campaign.created": "Campanha criada",
  "campaign.updated": "Campanha editada",
  "campaign.status_changed": "Estado da campanha alterado",
  "connection.saved": "Credenciais salvas",
  "connection.checked": "Conexão verificada",
  "connection.disconnected": "Conexão removida",
  "connection.model_selected": "Modelo de IA selecionado",
  "assistant.requested": "Consulta de IA solicitada",
  "assistant.completed": "Consulta de IA concluída",
};
export default function Settings({
  workspace,
  session,
  onSession,
  onWorkspace,
}: {
  workspace: Schemas["Workspace"];
  session: Schemas["Session"];
  onSession: (s: Schemas["Session"] | undefined) => void;
  onWorkspace: () => Promise<void>;
}) {
  const [members, setMembers] = useState<Schemas["Member"][]>([]),
    [sessions, setSessions] = useState<Schemas["SessionList"]["items"]>([]),
    [invite, setInvite] = useState<Schemas["Invitation"]>(),
    [events, setEvents] = useState<Schemas["AuditEvent"][]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [recoveryKey, setRecoveryKey] = useState<Schemas["PasswordRecoveryKeyResult"]>(),
    [confirm, setConfirm] = useState<{
      title: string;
      perform: () => Promise<void>;
    }>();
  const action = useAction(),
    base = "/workspaces/" + workspace.id,
    canEdit = workspace.role !== "analyst";
  async function load() {
    const [m, s] = await Promise.all([
      api<"MemberList">(base + "/members"),
      api<"SessionList">("/auth/sessions"),
    ]);
    setMembers(m.items);
    setSessions(s.items);
    if (canEdit) {
      const a = await api<"AuditList">(base + "/audit");
      setEvents(a.items);
      setCursor(a.nextCursor);
    }
  }
  useEffect(() => {
    void action.run(load);
  }, [workspace.id]);
  async function csrf() {
    return (await raw<"SessionProof">("/auth/session")).csrfToken;
  }
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("SEU ESPAÇO E SUA CONTA")}</p>
          <h1>{t("Configurações")}</h1>
          <p>
            {t("Você está em ")}
            {workspace.name}
            {t(", com acesso de")} {t(roles[workspace.role])!.toLowerCase()}.
          </p>
        </div>
      </div>
      <Feedback action={action} />
      <Updates />
      <div className="two align-start">
        <article className="card">
          <h2>{t("Equipe")}</h2>
          <p>
            {t(
              "Proprietários gerenciam os acessos. Administradores editam campanhas e conexões. Leitores consultam dados."
            )}
          </p>
          <ul className="clean">
            {members.map(m => (
              <li key={m.userId} className="member">
                <strong>{m.name}</strong>
                <span>{m.email}</span>
                <span className="muted">
                  {t(roles[m.role])}
                  {m.userId === session.user.id ? t(" · Você") : ""}
                </span>
                {canEdit &&
                  m.userId !== session.user.id &&
                  (workspace.role === "owner" || m.role === "analyst") && (
                    <div className="actions">
                      <select
                        aria-label={t("Acesso de ") + m.name}
                        value={m.role}
                        onChange={e => {
                          const role = e.target.value;
                          setConfirm({
                            title: t("Alterar o acesso de ") + m.name + "?",
                            perform: async () => {
                              await api<"MemberChanged">(
                                base + "/members/" + m.userId,
                                "PATCH",
                                { role }
                              );
                              await load();
                            },
                          });
                        }}
                      >
                        {Object.entries(roles)
                          .filter(
                            ([k]) =>
                              workspace.role === "owner" || k === "analyst"
                          )
                          .map(([k, v]) => (
                            <option key={k} value={k}>
                              {t(v)}
                            </option>
                          ))}
                      </select>
                      <button
                        className="quiet"
                        onClick={() =>
                          setConfirm({
                            title: t("Remover ") + m.name + t(" deste espaço?"),
                            perform: async () => {
                              await api<"MemberChanged">(
                                base + "/members/" + m.userId,
                                "DELETE"
                              );
                              await load();
                            },
                          })
                        }
                      >
                        {t("Remover")}
                      </button>
                    </div>
                  )}
              </li>
            ))}
          </ul>
          {canEdit && (
            <form
              onSubmit={e => {
                const f = data(e);
                void action.run(async () => {
                  setInvite(
                    await api<"Invitation">(base + "/invitations", "POST", {
                      email: value(f, "email"),
                      role: value(f, "role"),
                    })
                  );
                  await load();
                });
              }}
            >
              <h3>{t("Convidar uma pessoa")}</h3>
              <Field label={t("E-mail da pessoa")}>
                <input type="email" name="email" required maxLength={254} />
              </Field>
              <Field label={t("Acesso do convite")}>
                <select name="role" defaultValue="analyst">
                  {Object.entries(roles)
                    .filter(
                      ([k]) => workspace.role === "owner" || k === "analyst"
                    )
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {t(v)}
                      </option>
                    ))}
                </select>
              </Field>
              <button disabled={action.busy}>{t("Gerar convite")}</button>
            </form>
          )}
        </article>
        <article className="card">
          <h2>{t("Espaços de trabalho")}</h2>
          <form
            onSubmit={e => {
              const f = data(e),
                form = e.currentTarget;
              void action.run(async () => {
                await api<"Workspace">("/workspaces", "POST", {
                  name: value(f, "name"),
                });
                form.reset();
                await onWorkspace();
              }, "Espaço criado. Selecione-o no menu superior.");
            }}
          >
            <Field label={t("Nome do novo espaço")}>
              <input name="name" required maxLength={100} />
            </Field>
            <button className="secondary" disabled={action.busy}>
              {t("Criar espaço")}
            </button>
          </form>
          <hr />
          <form
            onSubmit={e => {
              const f = data(e),
                form = e.currentTarget;
              void action.run(async () => {
                await api<"InvitationAccepted">("/invitations/accept", "POST", {
                  inviteCode: value(f, "inviteCode"),
                });
                form.reset();
                await onWorkspace();
              }, "Convite aceito. O espaço está disponível no menu superior.");
            }}
          >
            <Field
              label={t("Código de convite recebido")}
              hint={t(
                "O convite é pessoal, vinculado ao seu e-mail e válido por sete dias."
              )}
            >
              <input
                name="inviteCode"
                required
                minLength={43}
                maxLength={43}
                autoComplete="off"
              />
            </Field>
            <button className="secondary" disabled={action.busy}>
              {t("Aceitar convite")}
            </button>
          </form>
        </article>
      </div>
      <div className="two align-start">
        <article className="card">
          <h2>{t("Alterar senha")}</h2>
          <form
            onSubmit={e => {
              const f = data(e),
                form = e.currentTarget;
              void action.run(async () => {
                const s = await raw<"Session">(
                  "/auth/password",
                  "POST",
                  {
                    currentPassword: String(f.get("currentPassword") ?? ""),
                    newPassword: String(f.get("newPassword") ?? ""),
                  },
                  {
                    Authorization: "Bearer " + (await currentAccess()),
                    "X-CSRF-Token": await csrf(),
                  }
                );
                onSession(s);
                form.reset();
                await load();
              }, "Senha alterada. As outras sessões foram encerradas.");
            }}
          >
            <Secret
              label={t("Senha atual")}
              name="currentPassword"
              autoComplete="current-password"
            />
            <Secret
              label={t("Nova senha")}
              name="newPassword"
              autoComplete="new-password"
              minLength={12}
              hint={t(
                "Use pelo menos 12 caracteres. Guarde a senha em um gerenciador de senhas."
              )}
            />
            <button disabled={action.busy}>{t("Alterar senha")}</button>
          </form>
          <hr />
          <h3>Chave de recuperação de senha</h3>
          <p>
            Crie uma chave pessoal para conseguir redefinir sua senha nesta
            instalação se esquecê-la. Guarde a chave fora do computador.
            Ela não será exibida novamente e deixa de funcionar após o uso.
          </p>
          <form
            onSubmit={e => {
              const f = data(e), form = e.currentTarget;
              void action.run(async () => {
                const result = await raw<"PasswordRecoveryKeyResult">(
                  "/auth/recovery/key",
                  "POST",
                  { currentPassword: value(f, "recoveryCurrentPassword") },
                  {
                    Authorization: "Bearer " + (await currentAccess()),
                    "X-CSRF-Token": await csrf(),
                  }
                );
                setRecoveryKey(result);
                form.reset();
              }, "Chave gerada. Copie e guarde em local seguro.");
            }}
          >
            <Secret
              label="Confirme sua senha atual"
              name="recoveryCurrentPassword"
              autoComplete="current-password"
            />
            <button disabled={action.busy} type="submit">
              Gerar ou substituir chave de recuperação
            </button>
          </form>
          {recoveryKey && (
            <div className="notice" role="status">
              <p><strong>Guarde esta chave agora.</strong> Não é enviada por e-mail.</p>
              <Field label="Sua chave de recuperação (exibição única)">
                <input
                  type="text"
                  readOnly
                  value={recoveryKey.recoveryCode}
                  onFocus={e => e.currentTarget.select()}
                  aria-label="Chave de recuperação: copie e guarde em local seguro"
                />
              </Field>
              <p>Válida até {date(recoveryKey.expiresAt)}. Uma nova chave substitui a anterior.</p>
              <button className="quiet" type="button" onClick={() => setRecoveryKey(undefined)}>
                Já guardei minha chave. Ocultar.
              </button>
            </div>
          )}
          <p className="muted">
            Se esquecer a senha, use esta chave na opção "Esqueci minha senha"
            do login. Sem a chave cadastrada, não é seguro redefinir o acesso
            apenas com o endereço de e-mail.
          </p>
        </article>
        <article className="card">
          <h2>{t("Sessões abertas")}</h2>
          <ul className="clean">
            {sessions.map(s => (
              <li key={s.id} className="member">
                <strong>
                  {s.current ? t("Esta sessão") : t("Outra sessão")}
                </strong>
                <span>
                  {t("Início: ")}
                  {date(s.createdAt)}
                </span>
                <span className="muted">
                  {t("Último uso: ")}
                  {date(s.lastUsedAt)}
                </span>
                <button
                  className="quiet"
                  onClick={() =>
                    setConfirm({
                      title: s.current
                        ? t("Sair desta sessão?")
                        : t("Encerrar esta sessão?"),
                      perform: async () => {
                        await raw<"SessionRevoked">(
                          "/auth/sessions/" + s.id,
                          "DELETE",
                          undefined,
                          {
                            Authorization: "Bearer " + (await currentAccess()),
                            "X-CSRF-Token": await csrf(),
                          }
                        );
                        if (s.current) onSession(undefined);
                        else await load();
                      },
                    })
                  }
                >
                  {t("Encerrar sessão")}
                </button>
              </li>
            ))}
          </ul>
        </article>
      </div>
      {canEdit && (
        <article className="card">
          <h2>{t("Histórico de atividades")}</h2>
          <p className="muted">
            {t(
              "Registros de ações deste espaço. Credenciais e conteúdo das perguntas não aparecem no histórico."
            )}
          </p>
          <div className="table-wrap">
            <table>
              <caption className="sr-only">{t("Atividades do espaço")}</caption>
              <thead>
                <tr>
                  <th>{t("Quando")}</th>
                  <th>{t("Atividade")}</th>
                  <th>{t("Integridade do registro")}</th>
                </tr>
              </thead>
              <tbody>
                {events.map(e => (
                  <tr key={e.id}>
                    <td>{date(e.createdAt)}</td>
                    <td>{t(actions[e.action] ?? t("Ação no espaço"))}</td>
                    <td>
                      {e.integrityVerified
                        ? "Verificada"
                        : t("Requer verificação")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cursor && (
            <button
              className="secondary"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  const r = await api<"AuditList">(
                    base + "/audit?before=" + encodeURIComponent(cursor)
                  );
                  setEvents(old => [...old, ...r.items]);
                  setCursor(r.nextCursor);
                })
              }
            >
              {t("Carregar atividades anteriores")}
            </button>
          )}
        </article>
      )}
      {invite && (
        <Modal title={t("Convite criado")} onClose={() => setInvite(undefined)}>
          <p>
            {t("Envie este código para ")}
            {invite.email}{" "}
            {t(
              " por um canal seguro. O GAIA não envia e-mails automaticamente."
            )}
          </p>
          <Field label={t("Código do convite")}>
            <input
              readOnly
              value={invite.inviteCode}
              onFocus={e => e.currentTarget.select()}
            />
          </Field>
          <p>
            {t("Válido até ")}
            {date(invite.expiresAt)}
            {t(
              ". A pessoa deve criar uma conta ou aceitar o convite nesta mesma instalação."
            )}
          </p>
          <button onClick={() => setInvite(undefined)}>{t("Concluir")}</button>
        </Modal>
      )}
      {confirm && (
        <Modal title={confirm.title} onClose={() => setConfirm(undefined)}>
          <Feedback action={action} />
          <div className="actions">
            <button
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await confirm.perform();
                  setConfirm(undefined);
                })
              }
            >
              {t("Confirmar")}
            </button>
            <button className="secondary" onClick={() => setConfirm(undefined)}>
              {t("Cancelar")}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
