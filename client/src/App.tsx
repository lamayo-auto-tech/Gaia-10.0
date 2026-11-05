import { useEffect, useState } from "react";
import {
  api,
  raw,
  restoreSession,
  setSession,
  ApiError,
  type Schemas,
} from "./api/product";
import { data, value, Field, Secret, Feedback, useAction } from "./features/ui";
import Campaigns from "./features/Campaigns";
import Connections from "./features/Connections";
import Assistant from "./features/Assistant";
import Settings, { roles } from "./features/Settings";
import Diagnostics from "./features/Diagnostics";
type Page =
  | "home"
  | "campaigns"
  | "connections"
  | "assistant"
  | "settings"
  | "help"
  | "diagnostics";
const navigation: Record<Page, string> = {
  home: "Início",
  campaigns: "Campanhas",
  connections: "Conexões",
  assistant: "Assistente de IA",
  settings: "Configurações",
  help: "Ajuda",
  diagnostics: "Diagnóstico avançado",
};
export default function App() {
  const [session, setCurrent] = useState<Schemas["Session"]>(),
    [bootstrap, setBootstrap] = useState<Schemas["AuthBootstrap"]>(),
    [starting, setStarting] = useState(true),
    [register, setRegister] = useState(false),
    [spaces, setSpaces] = useState<Schemas["Workspace"][]>([]),
    [workspaceId, setWorkspaceId] = useState(""),
    [page, setPage] = useState<Page>("home");
  const action = useAction();
  const updateSession = (s: Schemas["Session"] | undefined) => {
    setSession(s);
    setCurrent(s);
    if (!s) {
      setRegister(false);
      setSpaces([]);
      void raw<"AuthBootstrap">("/auth/bootstrap")
        .then(setBootstrap)
        .catch(() => setBootstrap(undefined));
    }
  };
  async function loadSpaces() {
    const r = await api<"WorkspaceList">("/workspaces");
    setSpaces(r.items);
    setWorkspaceId(old =>
      r.items.some(w => w.id === old) ? old : (r.items[0]?.id ?? "")
    );
  }
  async function start() {
    setStarting(true);
    await action.run(async () => {
      try {
        updateSession(await restoreSession());
        await loadSpaces();
      } catch (e) {
        if (
          !(e instanceof ApiError) ||
          !["SESSION_EXPIRED", "UNAUTHENTICATED", "INVALID_INPUT"].includes(
            e.code
          )
        )
          throw e;
        const b = await raw<"AuthBootstrap">("/auth/bootstrap");
        setBootstrap(b);
        setRegister(b.registrationOpen);
      }
    });
    setStarting(false);
  }
  useEffect(() => {
    void start();
    const expired = () => updateSession(undefined);
    window.addEventListener("gaia-session-expired", expired);
    return () => window.removeEventListener("gaia-session-expired", expired);
  }, []);
  const workspace = spaces.find(w => w.id === workspaceId);
  if (starting)
    return (
      <main className="welcome">
        <div className="brand">
          GAIA<span>LOCAL</span>
        </div>
        <h1>Abrindo seu espaço</h1>
        <p role="status">Verificando sua sessão…</p>
      </main>
    );
  if (!session)
    return (
      <main className="welcome">
        <div className="brand">
          GAIA<span>LOCAL</span>
        </div>
        <div className="auth-layout">
          <div>
            <p className="eyebrow">DO PLANEJAMENTO À PRÓXIMA IDEIA</p>
            <h1>
              {bootstrap?.registrationOpen
                ? "Vamos começar."
                : register
                  ? "Entre para a equipe."
                  : "Seu trabalho, em um só lugar."}
            </h1>
            <p>
              Organize campanhas, conecte seus serviços e converse com a IA
              sobre seu planejamento.
            </p>
            <ul className="benefits">
              <li>Campanhas salvas neste computador</li>
              <li>Credenciais protegidas pelo Windows</li>
              <li>Conexões verificadas com os provedores</li>
            </ul>
            <p className="muted">
              GAIA para Windows · Seus dados permanecem nesta instalação.
            </p>
          </div>
          <section className="card">
            <h2>{register ? "Criar minha conta" : "Entrar no GAIA"}</h2>
            <Feedback action={action} />
            {bootstrap ? (
              <form
                onSubmit={e => {
                  const f = data(e),
                    password = String(f.get("password") ?? "");
                  void action.run(async () => {
                    if (register) {
                      if (
                        password !== String(f.get("passwordConfirmation") ?? "")
                      )
                        throw new ApiError(
                          "As senhas precisam ser iguais.",
                          "INVALID_INPUT"
                        );
                      await raw<"RegisterResult">(
                        "/auth/register",
                        "POST",
                        {
                          name: value(f, "name"),
                          email: value(f, "email"),
                          password,
                          ...(bootstrap.registrationOpen
                            ? { workspaceName: value(f, "workspaceName") }
                            : { invitationCode: value(f, "invitationCode") }),
                        },
                        {
                          "X-CSRF-Token": bootstrap.csrfToken,
                          "Idempotency-Key": crypto.randomUUID(),
                        }
                      );
                      setBootstrap(previous =>
                        previous
                          ? { ...previous, registrationOpen: false }
                          : previous
                      );
                      setRegister(false);
                    }
                    const s = await raw<"Session">(
                      "/auth/login",
                      "POST",
                      { email: value(f, "email"), password },
                      { "X-CSRF-Token": bootstrap.csrfToken }
                    );
                    updateSession(s);
                    await loadSpaces();
                    setPage("home");
                  });
                }}
              >
                <fieldset disabled={action.busy}>
                  {register && (
                    <Field label="Seu nome">
                      <input
                        name="name"
                        required
                        maxLength={100}
                        autoComplete="name"
                      />
                    </Field>
                  )}
                  <Field label="E-mail">
                    <input
                      name="email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="username"
                    />
                  </Field>
                  <Secret
                    name="password"
                    label="Senha"
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    minLength={register ? 12 : 1}
                    hint={
                      register
                        ? "Use pelo menos 12 caracteres. Guarde sua senha; não há recuperação por e-mail nesta versão."
                        : undefined
                    }
                  />
                  {register && (
                    <>
                      <Secret
                        name="passwordConfirmation"
                        label="Repita a senha"
                        autoComplete="new-password"
                        minLength={12}
                      />
                      {bootstrap.registrationOpen ? (
                        <Field
                          label="Nome do seu espaço de trabalho"
                          hint="Exemplo: Minha empresa. Você pode criar outros espaços depois."
                        >
                          <input
                            name="workspaceName"
                            required
                            maxLength={100}
                          />
                        </Field>
                      ) : (
                        <Field
                          label="Código do convite"
                          hint="Peça ao proprietário desta instalação. O convite deve usar o mesmo e-mail informado acima."
                        >
                          <input
                            name="invitationCode"
                            required
                            minLength={43}
                            maxLength={43}
                            autoComplete="off"
                          />
                        </Field>
                      )}
                    </>
                  )}
                  <button className="wide" disabled={action.busy}>
                    {register ? "Criar conta e começar" : "Entrar"}
                  </button>
                </fieldset>
              </form>
            ) : (
              <button onClick={() => void start()}>Tentar novamente</button>
            )}
            {bootstrap && !bootstrap.registrationOpen && (
              <button
                className="quiet wide"
                disabled={action.busy}
                onClick={() => {
                  action.clear();
                  setRegister(!register);
                }}
              >
                {register ? "Já tenho conta" : "Tenho um convite"}
              </button>
            )}
          </section>
        </div>
      </main>
    );
  return (
    <div className="application">
      <a className="skip-link" href="#main-content">
        Pular para o conteúdo
      </a>
      <header className="app-header">
        <div className="brand">
          GAIA<span>LOCAL</span>
        </div>
        <Field label="Espaço de trabalho">
          <select
            value={workspaceId}
            onChange={e => {
              setWorkspaceId(e.target.value);
              setPage("home");
            }}
          >
            {spaces.map(w => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="account">
          <span>{session.user.name}</span>
          <button
            className="quiet"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                const proof = await raw<"SessionProof">("/auth/session");
                await raw<"Empty">(
                  "/auth/logout",
                  "POST",
                  {},
                  { "X-CSRF-Token": proof.csrfToken }
                );
                updateSession(undefined);
              })
            }
          >
            Sair
          </button>
        </div>
      </header>
      <div className="app-body">
        <aside className="sidebar">
          <nav aria-label="Navegação principal">
            {(Object.keys(navigation) as Page[])
              .filter(k => k !== "diagnostics")
              .map(k => (
                <button
                  className={page === k ? "nav-item active" : "nav-item"}
                  aria-current={page === k ? "page" : undefined}
                  key={k}
                  onClick={() => {
                    setPage(k);
                    document.getElementById("main-content")?.focus();
                  }}
                >
                  {navigation[k]}
                </button>
              ))}
          </nav>
          <p className="sidebar-foot">
            Dados locais
            <br />
            Sem publicação automática
          </p>
        </aside>
        <main id="main-content" tabIndex={-1} className="content">
          <Feedback action={action} />
          {!workspace ? (
            <section>
              <h1>Seu espaço não foi carregado</h1>
              <button onClick={() => void action.run(loadSpaces)}>
                Tentar novamente
              </button>
            </section>
          ) : (
            <div key={workspace.id + page}>
              {page === "home" && (
                <section>
                  <div className="page-heading">
                    <div>
                      <p className="eyebrow">BEM-VINDO AO SEU ESPAÇO</p>
                      <h1>O próximo passo é seu.</h1>
                      <p>
                        {workspace.name} · {roles[workspace.role]}
                      </p>
                    </div>
                  </div>
                  <div className="hero card">
                    <p className="eyebrow">COMECE PELO PLANEJAMENTO</p>
                    <h2>Transforme uma ideia em campanha.</h2>
                    <p>
                      Defina o objetivo, descreva o público e organize o
                      orçamento em um rascunho. Você pode começar agora, sem
                      conectar serviços.
                    </p>
                    <button onClick={() => setPage("campaigns")}>
                      Abrir campanhas
                    </button>
                  </div>
                  <div className="three">
                    <article className="card">
                      <span className="step">01</span>
                      <h2>Organize campanhas</h2>
                      <p>
                        Crie, edite e arquive rascunhos com objetivos e datas.
                      </p>
                      <button
                        className="secondary"
                        onClick={() => setPage("campaigns")}
                      >
                        Gerenciar campanhas
                      </button>
                    </article>
                    <article className="card">
                      <span className="step">02</span>
                      <h2>Conecte seus serviços</h2>
                      <p>
                        Verifique suas contas Meta Ads, Google Ads e sua chave
                        Gemini.
                      </p>
                      <button
                        className="secondary"
                        onClick={() => setPage("connections")}
                      >
                        Ver conexões
                      </button>
                    </article>
                    <article className="card">
                      <span className="step">03</span>
                      <h2>Explore ideias com IA</h2>
                      <p>
                        Peça orientações com base nos rascunhos do seu espaço.
                      </p>
                      <button
                        className="secondary"
                        onClick={() => setPage("assistant")}
                      >
                        Abrir assistente
                      </button>
                    </article>
                  </div>
                  <p className="notice">
                    Esta versão organiza rascunhos, verifica conexões e consulta
                    o Gemini configurado por você. Publicação de anúncios,
                    métricas sincronizadas, WhatsApp, voz, biometria e automação
                    de campanhas ainda não estão disponíveis.
                  </p>
                </section>
              )}
              {page === "campaigns" && <Campaigns workspace={workspace} />}
              {page === "connections" && <Connections workspace={workspace} />}
              {page === "assistant" && (
                <Assistant
                  workspace={workspace}
                  onConnections={() => setPage("connections")}
                />
              )}
              {page === "settings" && (
                <Settings
                  workspace={workspace}
                  session={session}
                  onSession={updateSession}
                  onWorkspace={loadSpaces}
                />
              )}
              {page === "help" && (
                <section>
                  <p className="eyebrow">QUANDO PRECISAR</p>
                  <h1>Ajuda</h1>
                  <article className="card">
                    <h2>Primeiros passos</h2>
                    <ol>
                      <li>Abra Campanhas e salve seu primeiro rascunho.</li>
                      <li>
                        Em Conexões, escolha o serviço. Cada formulário explica
                        os dados necessários e onde obtê-los.
                      </li>
                      <li>
                        Salve as credenciais e clique em Verificar conexão. A
                        confirmação depende do provedor.
                      </li>
                      <li>
                        Para IA, verifique o Gemini e selecione um modelo. No
                        Assistente, revise e autorize cada envio.
                      </li>
                    </ol>
                  </article>
                  <article className="card">
                    <h2>Onde ficam meus dados?</h2>
                    <p>
                      O PostgreSQL incluído salva seus dados em{" "}
                      <code>%APPDATA%\GAIA\postgres</code>. As chaves locais
                      usam o armazenamento protegido do Windows, vinculado ao
                      seu usuário. Não compartilhe essa pasta ou arquivos de
                      credenciais.
                    </p>
                    <h3>Atualizar e preservar dados</h3>
                    <p>
                      Feche o GAIA antes de instalar outra versão. O instalador
                      mantém os dados. Antes de uma atualização do banco, o
                      aplicativo cria um backup criptografado e verifica a
                      restauração em uma base separada.
                    </p>
                    <p>
                      O backup fica em <code>%APPDATA%\GAIA\backups</code>. Ele
                      depende das chaves protegidas desta instalação. Não
                      constitui uma cópia recuperável em outro computador nem
                      protege contra perda do disco. Exportação e recuperação
                      assistida ainda não possuem interface.
                    </p>
                    <h3>Falha ao abrir ou conectar</h3>
                    <p>
                      Feche o aplicativo e tente novamente. Confira a internet,
                      as permissões e a validade das credenciais no provedor. Se
                      aparecer uma referência de erro, guarde-a para suporte.
                      Nunca envie senhas, tokens ou arquivos de chaves.
                    </p>
                    <button
                      className="secondary"
                      onClick={() => setPage("diagnostics")}
                    >
                      Abrir diagnóstico avançado
                    </button>
                  </article>
                </section>
              )}
              {page === "diagnostics" && <Diagnostics />}
            </div>
          )}
        </main>
      </div>
      <footer className="app-footer">
        GAIA 0.2.1 · Aplicativo local para Windows
      </footer>
    </div>
  );
}
