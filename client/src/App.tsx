import { t } from "./i18n";
import Operations from "./features/Operations";
import Inventory from "./features/Inventory";
import NativeCampaigns from "./features/NativeCampaigns";
import Dashboard from "./features/Dashboard";
import CampaignCenter from "./features/CampaignCenter";
import NavIcon from "./features/NavIcon";
import Appearance, {
  applyAppearance,
  readAppearance,
  loadNativeAppearance,
} from "./features/Appearance";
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
import Messages from "./features/Messages";
import Recovery from "./features/Recovery";
import Studio from "./features/Studio";
import Campaigns from "./features/Campaigns";
import Connections from "./features/Connections";
import Assistant from "./features/Assistant";
import Settings from "./features/Settings";
import Diagnostics from "./features/Diagnostics";
import Billing from "./features/Billing";
import PlanBenefits from "./features/PlanBenefits";
import PicPayPixInfo from "./features/PicPayPixInfo";
import LanguageSelector from "./features/LanguageSelector";
import {gaiaUpdatePage} from "./features/Updates";
import {activeCommerceTier,commerceAllowed,pageRequirements,commerceStatus} from "./features/commerceAccess";
import {guestWalletInit} from "./features/guestWalletSession";
type Page =
  | "home"
  | "campaign_center"
  | "inventory"
  | "operations"
  | "messages"
  | "campaigns"
  | "native_campaigns"
  | "drafts"
  | "connections"
  | "assistant"
  | "settings"
  | "billing"
  | "help"
  | "diagnostics";
const navigation: Record<Page, string> = {
  home: "Início",
  campaign_center: "Central de campanhas",
  inventory: "Inventário externo",
  operations: "Operações unificadas",
  campaigns: "Campanhas",
  native_campaigns: "Publicadores nativos",
  messages: "Mensagens",
  drafts: "Rascunhos anteriores",
  connections: "Conexões",
  assistant: "Assistente de IA",
  settings: "Configurações",
  billing: "Assinatura e cobrança",
  help: "Ajuda",
  diagnostics: "Estado do aplicativo",
};
export default function App() {
  // Rehydrate the Windows-protected guest identity at startup and renew
  // its short-lived access token while the application stays open.
  useEffect(()=>{
    const refresh=()=>{void guestWalletInit().catch(()=>{});};
    refresh();
    const timer=window.setInterval(refresh,40*60_000);
    const onVisible=()=>{if(document.visibilityState==="visible")refresh();};
    document.addEventListener("visibilitychange",onVisible);
    return ()=>{
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",onVisible);
    };
  },[]);
  useEffect(() => {
    applyAppearance(readAppearance());
    void loadNativeAppearance();
    const query = matchMedia("(prefers-color-scheme: light)");
    const update = () => applyAppearance(readAppearance());
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const [session, setCurrent] = useState<Schemas["Session"]>(),
    [bootstrap, setBootstrap] = useState<Schemas["AuthBootstrap"]>(),
    [starting, setStarting] = useState(true),
    [register, setRegister] = useState(false),
    [forgotLocalPassword, setForgotLocalPassword] = useState(false),
    [spaces, setSpaces] = useState<Schemas["Workspace"][]>([]),
    [workspaceId, setWorkspaceId] = useState(""),
    [page, setPage] = useState<Page>(
      new URLSearchParams(window.location.search).has("billing")
        ? "billing"
        : "home"
    ),
    [openPlanId, setOpenPlanId] = useState<string>(),
    [requestedConnection, setRequestedConnection] = useState<"openai">();
  const action = useAction();
  const [updateVersion,setUpdateVersion] = useState<string>();
  useEffect(()=>{
    const remove=window.gaiaUpdates?.onAvailable(result=>setUpdateVersion(result.version));
    return ()=>{remove?.();};
  },[]);
  const [tier,setTier]=useState(()=>activeCommerceTier());
  useEffect(()=>{
    const changed=()=>setTier(activeCommerceTier());
    window.addEventListener("gaia-commerce-entitlement-changed",changed);
    const timer=setInterval(changed,60_000);
    return ()=>{clearInterval(timer);
      window.removeEventListener("gaia-commerce-entitlement-changed",changed);};
  },[]);
  const web = bootstrap?.deployment === "web";
  const minimum=pageRequirements[page as keyof typeof pageRequirements];
  const restricted=!web&&minimum!==undefined&&!commerceAllowed(minimum);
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
      const b = await raw<"AuthBootstrap">("/auth/bootstrap");
      setBootstrap(b);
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
          <svg className="brand-mark" viewBox="0 0 256 256" aria-hidden="true">
            <rect width="256" height="256" rx="55" fill="#20395c" />
            <path
              d="M183 80a75 75 0 1 0 12 88v-41h-66v25h38v9a47 47 0 1 1-4-61z"
              fill="#8ce1d0"
            />
            <path
              d="M45 181c45 27 126-1 171-58"
              fill="none"
              stroke="#a5c1ff"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
          {t("GAIA")}
          <span>{web ? "WEB" : "LOCAL"}</span>
        </div>
        <h1>{t("Abrindo seu espaço")}</h1>
        <p role="status">{t("Verificando sua sessão…")}</p>
      </main>
    );
  if (!session)
    return (
      <main className="welcome">
        <LanguageSelector />
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 256 256" aria-hidden="true">
            <rect width="256" height="256" rx="55" fill="#20395c" />
            <path
              d="M183 80a75 75 0 1 0 12 88v-41h-66v25h38v9a47 47 0 1 1-4-61z"
              fill="#8ce1d0"
            />
            <path
              d="M45 181c45 27 126-1 171-58"
              fill="none"
              stroke="#a5c1ff"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
          {t("GAIA")}
          <span>{web ? "WEB" : "LOCAL"}</span>
        </div>
        <div className="auth-layout">
          <div>
            <p className="eyebrow">{t("DO PLANEJAMENTO À PRÓXIMA IDEIA")}</p>
            <h1>
              {bootstrap?.registrationOpen
                ? t("Vamos começar.")
                : register
                  ? t("Entre para a equipe.")
                  : t("Seu trabalho, em um só lugar.")}
            </h1>
            <p>
              {t(
                "Organize campanhas, conecte seus serviços e converse com a IA sobre seu planejamento."
              )}
            </p>
            <ul className="benefits">
              <li>
                {web
                  ? t("Campanhas disponíveis no navegador")
                  : t("Campanhas salvas neste computador")}
              </li>
              <li>
                {web
                  ? t("Credenciais criptografadas no servidor")
                  : t("Credenciais protegidas pelo Windows")}
              </li>
              <li>{t("Conexões verificadas com os provedores")}</li>
            </ul>
            <p className="muted">
              {web
                ? t("GAIA na web · Acesse sua instalação com segurança.")
                : t(
                    "GAIA para Windows · Seus dados permanecem nesta instalação."
                  )}
            </p>
          </div>
          <section className="card">
            <h2>{register ? t("Criar minha conta") : t("Entrar no GAIA")}</h2>
            <Feedback action={action} />
            {bootstrap ? (
              <form
                onSubmit={e => {
                  const f = data(e),
                    password = String(f.get("password") ?? ""),
                    invitation = String(f.get("invitationCode") ?? "").trim();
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
                            : invitation
                              ? { invitationCode: invitation }
                              : { workspaceName: value(f, "name") }),
                        },
                        {
                          "X-CSRF-Token": bootstrap.csrfToken,
                          "Idempotency-Key": crypto.randomUUID(),
                          ...(bootstrap.registrationOpen &&
                          bootstrap.setupTokenRequired
                            ? {
                                "X-Gaia-Bootstrap-Token": value(
                                  f,
                                  "setupToken"
                                ),
                              }
                            : {}),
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
                    setPage(
                      web &&
                        new URLSearchParams(window.location.search).has(
                          "billing"
                        )
                        ? "billing"
                        : "home"
                    );
                  });
                }}
              >
                <fieldset disabled={action.busy}>
                  {register && (
                    <>
                      {bootstrap.registrationOpen &&
                        bootstrap.setupTokenRequired && (
                          <Secret
                            name="setupToken"
                            label={t("Código de configuração da instalação")}
                            autoComplete="off"
                            minLength={43}
                            hint={t(
                              "Use o código disponibilizado ao responsável pela instalação na AWS. Ele é necessário somente para criar o primeiro proprietário."
                            )}
                          />
                        )}
                      <Field label={t("Seu nome")}>
                        <input
                          name="name"
                          required
                          maxLength={100}
                          autoComplete="name"
                        />
                      </Field>
                    </>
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
                    label={t("Senha")}
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    minLength={register ? 12 : 1}
                    hint={
                      register
                        ? t(
                            "Use pelo menos 12 caracteres. Guarde sua senha; não há recuperação por e-mail nesta versão."
                          )
                        : undefined
                    }
                  />
                  {register && (
                    <>
                      <Secret
                        name="passwordConfirmation"
                        label={t("Repita a senha")}
                        autoComplete="new-password"
                        minLength={12}
                      />
                      {bootstrap.registrationOpen ? (
                        <Field
                          label={t("Nome do seu espaço de trabalho")}
                          hint={t(
                            "Exemplo: Minha empresa. Você pode criar outros espaços depois."
                          )}
                        >
                          <input
                            name="workspaceName"
                            required
                            maxLength={100}
                          />
                        </Field>
                      ) : (
                        <Field
                          label={t("Código do convite (opcional)")}
                          hint={t(
                            "Deixe em branco para criar sua conta Free com espaço privado. Se recebeu um convite, informe o código e utilize o e-mail indicado."
                          )}
                        >
                          <input
                            name="invitationCode"
                            minLength={43}
                            maxLength={43}
                            autoComplete="off"
                          />
                        </Field>
                      )}
                    </>
                  )}
                  <button className="wide" disabled={action.busy}>
                    {register ? t("Criar conta e começar") : t("Entrar")}
                  </button>
                </fieldset>
              </form>
            ) : (
              <button onClick={() => void start()}>
                {t("Tentar novamente")}
              </button>
            )}
            {!register && !web && bootstrap && (
              <div className="gaia-recovery-entry">
                <button
                  type="button"
                  className="quiet wide"
                  aria-expanded={forgotLocalPassword}
                  aria-controls="gaia-local-access-help"
                  onClick={() => setForgotLocalPassword(previous => !previous)}
                >
                  {forgotLocalPassword ? "Voltar ao acesso" : "Esqueci minha senha"}
                </button>
                {forgotLocalPassword && (
                  <div id="gaia-local-access-help" className="notice" role="region" aria-label="Recuperar acesso ao GAIA">
                    <h3>Recuperar acesso ao GAIA</h3>
                    <p>
                      Se você gerou uma chave de recuperação em Configurações,
                      pode definir uma senha nova sem perder seus dados locais.
                      A chave é pessoal, vale uma única vez e não é enviada por e-mail.
                    </p>
                    <form
                      onSubmit={e => {
                        const f = data(e);
                        void action.run(async () => {
                          const nextPassword = String(f.get("recoveredPassword") ?? "");
                          if (nextPassword !== String(f.get("recoveredConfirmation") ?? ""))
                            throw new ApiError("As senhas precisam ser iguais.", "INVALID_INPUT");
                          await raw<"PasswordRecoveryResetResult">(
                            "/auth/recovery/reset",
                            "POST",
                            {
                              email: value(f, "recoveryEmail"),
                              recoveryCode: value(f, "recoveryCode"),
                              newPassword: nextPassword,
                            },
                            { "X-CSRF-Token": bootstrap.csrfToken }
                          );
                          setForgotLocalPassword(false);
                        }, "Senha redefinida. Entre usando sua nova senha. Todas as sessões anteriores foram encerradas.");
                      }}
                    >
                      <Field label="E-mail da sua conta">
                        <input name="recoveryEmail" type="email" autoComplete="email" required maxLength={254}/>
                      </Field>
                      <Field label="Chave de recuperação guardada anteriormente">
                        <input name="recoveryCode" required minLength={43} maxLength={43} autoComplete="off" spellCheck={false}/>
                      </Field>
                      <Secret label="Nova senha" name="recoveredPassword" autoComplete="new-password" minLength={12}/>
                      <Secret label="Repita a nova senha" name="recoveredConfirmation" autoComplete="new-password" minLength={12}/>
                      <button type="submit" className="wide" disabled={action.busy}>Redefinir minha senha</button>
                    </form>
                    <p>
                      Não cadastrou uma chave antes de perder o acesso?
                      O suporte poderá orientar o próximo passo, mas não consegue
                      recuperar senhas antigas nem abrir o banco sem comprovar a titularidade.
                    </p>
                    <p>
                      Não desinstale o GAIA, não apague o banco de dados e
                      nunca envie sua senha ou arquivos de credenciais.
                    </p>
                    <a href="https://wa.me/5521975867586" target="_blank" rel="noopener noreferrer">
                      Solicitar ajuda pelo WhatsApp
                    </a>
                  </div>
                )}
              </div>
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
                {register ? t("Já tenho conta") : t("Criar conta gratuita")}
              </button>
            )}
          </section>
        </div>
      </main>
    );
  return (
    <div className="application">
      {updateVersion && (
        <div className="notice" role="status">
          <strong>Nova versão do GAIA disponível: {updateVersion}</strong>
          {" "}
          <a href={gaiaUpdatePage} target="_blank" rel="noopener noreferrer">
            Consultar atualização
          </a>
          {" "}
          <button className="quiet" type="button" onClick={()=>setUpdateVersion(undefined)}>
            Dispensar aviso
          </button>
        </div>
      )}
      <a className="skip-link" href="#main-content">
        {t("Pular para o conteúdo")}
      </a>
      <header className="app-header">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 256 256" aria-hidden="true">
            <rect width="256" height="256" rx="55" fill="#20395c" />
            <path
              d="M183 80a75 75 0 1 0 12 88v-41h-66v25h38v9a47 47 0 1 1-4-61z"
              fill="#8ce1d0"
            />
            <path
              d="M45 181c45 27 126-1 171-58"
              fill="none"
              stroke="#a5c1ff"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
          {t("GAIA")}
          <span>{web ? "WEB" : "LOCAL"}</span>
        </div>
        <Field label={t("Espaço de trabalho")}>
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
          <LanguageSelector />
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
            {t("Sair")}
          </button>
        </div>
      </header>
      <div className="app-body">
        <aside className="sidebar">
          <nav aria-label={t("Navegação principal")}>
            {(Object.keys(navigation) as Page[])
              .filter(k => k !== "diagnostics")
              .map(k => (
                <button
                  className={page === k ? "nav-item active" : "nav-item"}
                  aria-current={page === k ? "page" : undefined}
                  aria-label={t(navigation[k])}
                  title={t(navigation[k])}
                  key={k}
                  onClick={() => {
                    setRequestedConnection(undefined);
                    setPage(k);
                    document.getElementById("main-content")?.focus();
                  }}
                >
                  <NavIcon kind={k} />
                  <span className="nav-label">{t(navigation[k])}</span>
                </button>
              ))}
          </nav>
          <p className="sidebar-foot">
            {!web && <>Plano atual: <strong>{tier.toUpperCase()}</strong><br/></>}
            {web ? t("Dados na nuvem") : t("Dados locais")}
            <br />
            {t("Aprovações e limites ativos")}
          </p>
        </aside>
        <main id="main-content" tabIndex={-1} className="content">
          <Feedback action={action} />
          {!workspace ? (
            <section>
              <h1>{t("Seu espaço não foi carregado")}</h1>
              <button onClick={() => void action.run(loadSpaces)}>
                {t("Tentar novamente")}
              </button>
            </section>
          ) : (
            <div key={workspace.id + page}>
              {restricted ? (
                <section className="card" role="region" aria-label="Recurso premium GAIA">
                  <p className="eyebrow">GAIA PREMIUM</p>
                  <h1>Este recurso requer o plano {minimum?.toUpperCase()} ou superior.</h1>
                  <p>Você continua com acesso gratuito ao painel, campanhas e rascunhos, conexões e configurações. As funções premium são liberadas após o PicPay confirmar o pagamento e o servidor validar seu período de acesso.</p>
                  <p>Plano atual: <strong>{tier.toUpperCase()}</strong>.
                    {commerceStatus().expiresAt?" Confira a validade do plano em Assinatura e cobrança.":""}
                  </p>
                  {page==="inventory" && (
                    <div aria-label="Especificações do Inventário externo">
                      <h2>Inventário externo: o que oferece?</h2>
                      <p>O Inventário externo é uma ferramenta de <strong>consulta</strong> de campanhas já existentes em contas autorizadas. Está disponível no GAIA Pro e Studio.</p>
                      <ul>
                        <li>Consultar campanhas em Meta Ads, Google Ads e Pinterest Ads, inclusive as criadas fora do GAIA.</li>
                        <li>Solicitar sincronização e visualizar consultas anteriores, cobertura e data da última observação.</li>
                        <li>Identificar campanhas externas e abrir planos já vinculados ao GAIA.</li>
                      </ul>
                      <p className="muted">Não publica, pausa nem altera anúncios. Requer credenciais, permissões da API e conexão verificada; resultados podem estar incompletos ou atrasados.</p>
                    </div>
                  )}
                  {page==="operations" && (
                    <div aria-label="Especificações das Operações unificadas">
                      <h2>Operações unificadas: o que oferece?</h2>
                      <p>Recurso do GAIA Studio para revisar e executar ações em lote sobre campanhas gerenciadas pelo GAIA e vinculadas a contas Meta Ads ou Google Ads.</p>
                      <ul>
                        <li>Revisar até 20 planos por operação, selecionando destinos e contas autorizadas.</li>
                        <li>Solicitar pausa, retomada, ajuste de orçamento diário ou consulta de métricas.</li>
                        <li>Confirmar explicitamente o lote e acompanhar estados concluídos, falhos ou incertos.</li>
                      </ul>
                      <p className="muted">Não executa mudanças sem aprovação. As operações dependem das permissões reais do provedor; campanhas externas sem vínculo exigem adoção antes do controle.</p>
                    </div>
                  )}
                  <button type="button" onClick={()=>setPage("billing")}>
                    Conhecer planos e desbloquear
                  </button>
                  <button type="button" className="secondary" onClick={()=>setPage("home")}>
                    Continuar no modo Free
                  </button>
                </section>
              ) : (
              <>
              {page === "campaign_center" && (
                <CampaignCenter
                  workspace={workspace}
                  onOpenStudio={id=>{
                    setOpenPlanId(id);
                    setPage("campaigns");
                  }}
                />
              )}
              {page === "home" && (
                <Dashboard
                  workspace={workspace}
                  onConnections={() => setPage("connections")}
                  onOpen={id => {
                    setOpenPlanId(id);
                    setPage("campaigns");
                  }}
                />
              )}
              {page === "campaigns" && (
                <Studio
                  initialPlanId={openPlanId}
                  workspace={workspace}
                  onConnections={() => setPage("connections")}
                />
              )}
              {page === "operations" && (
                <Operations
                  workspace={workspace}
                  onOpen={id => {
                    setOpenPlanId(id);
                    setPage("campaigns");
                  }}
                />
              )}
              {page === "inventory" && (
                <Inventory
                  workspace={workspace}
                  onOpen={id => {
                    setOpenPlanId(id);
                    setPage("campaigns");
                  }}
                />
              )}
              {page === "drafts" && <Campaigns workspace={workspace} />}
              {page === "native_campaigns" && (
                <NativeCampaigns workspace={workspace} />
              )}
              {page === "messages" && (
                <Messages
                  workspace={workspace}
                  onConnections={() => setPage("connections")}
                />
              )}
              {page === "connections" && (
                <Connections
                  workspace={workspace}
                  initialProvider={requestedConnection}
                />
              )}
              {page === "billing" &&
                (web ? (
                  <Billing workspace={workspace} />
                ) : (
                  <section
                    className="stack"
                    aria-label={t("Assinatura e cobrança")}
                  >
                    <PlanBenefits deployment="desktop" />
                    <PicPayPixInfo />
                  </section>
                ))}
              {page === "assistant" && (
                <Assistant
                  workspace={workspace}
                  onConnections={() => setPage("connections")}
                  onOpenAi={() => {
                    setRequestedConnection("openai");
                    setPage("connections");
                  }}
                />
              )}
              {page === "settings" && (
                <>
                  <Appearance />
                  {workspace.role === "owner" &&
                    (web ? (
                      <article className="card">
                        <h2>{t("Cópias e recuperação na nuvem")}</h2>
                        <p>
                          {t(
                            "Os dados desta instalação ficam no servidor. O responsável pela infraestrutura administra as cópias do banco e dos arquivos na AWS. A instalação Windows mantém seus próprios dados e cópias."
                          )}
                        </p>
                      </article>
                    ) : (
                      <Recovery workspace={workspace} />
                    ))}
                  <Settings
                    workspace={workspace}
                    session={session}
                    onSession={updateSession}
                    onWorkspace={loadSpaces}
                  />
                </>
              )}
              {page === "help" && (
                <section>
                  <p className="eyebrow">{t("QUANDO PRECISAR")}</p>
                  <h1>{t("Ajuda")}</h1>
                  <p className="muted">{t("GAIA · Criado por David Cruner")}</p>
                  <article className="card">
                    <h2>{t("Primeiros passos")}</h2>
                    <ol>
                      <li>
                        {t("Abra Campanhas e salve seu primeiro rascunho.")}
                      </li>
                      <li>
                        {t(
                          "Em Conexões, escolha o serviço. Cada formulário explica os dados necessários e onde obtê-los."
                        )}
                      </li>
                      <li>
                        {t(
                          "Salve as credenciais e clique em Verificar conexão. A confirmação depende do provedor."
                        )}
                      </li>
                      <li>
                        {t(
                          "Para IA, verifique uma conexão Gemini, OpenAI ou Anthropic e selecione um modelo. No Assistente, revise e autorize cada envio."
                        )}
                      </li>
                    </ol>
                  </article>
                  <article className="card">
                    <h2>{t("Onde ficam meus dados?")}</h2>
                    {web ? (
                      <p>
                        {t(
                          "Esta instalação armazena campanhas, equipe e credenciais criptografadas na AWS. Os arquivos enviados ficam no armazenamento persistente do servidor. A instalação Windows usa um banco separado; os dados não são sincronizados automaticamente."
                        )}
                      </p>
                    ) : (
                      <>
                        <p>
                          {t("O PostgreSQL incluído salva seus dados em")}{" "}
                          <code>%APPDATA%\GAIA\postgres</code>
                          {t(
                            ". As chaves locais usam o armazenamento protegido do Windows, vinculado ao seu usuário. Não compartilhe essa pasta ou arquivos de credenciais."
                          )}
                        </p>
                        <h3>{t("Atualizar e preservar dados")}</h3>
                        <p>
                          {t(
                            "Feche o GAIA antes de instalar outra versão. O instalador mantém os dados. Antes de uma atualização do banco, o aplicativo cria um backup criptografado e verifica a restauração em uma base separada."
                          )}
                        </p>
                        <p>
                          {t("As cópias automáticas de atualização ficam em")}{" "}
                          <code>%APPDATA%\GAIA\backups</code>{" "}
                          {t(
                            " e dependem das chaves desta instalação. Em Configurações, o proprietário da instalação pode exportar uma cópia portátil protegida por senha e restaurá-la nesta versão do GAIA. Guarde a cópia fora do computador."
                          )}
                        </p>
                      </>
                    )}
                    <h3>{t("Falha ao abrir ou conectar")}</h3>
                    <p>
                      {web
                        ? t("Atualize a página e tente novamente.")
                        : t("Feche o aplicativo e tente novamente.")}{" "}
                      {t(
                        "Confira a internet, as permissões e a validade das credenciais no provedor. Se aparecer uma referência de erro, guarde-a para suporte. Nunca envie senhas, tokens ou arquivos de chaves."
                      )}
                    </p>
                    <button
                      className="secondary"
                      onClick={() => setPage("diagnostics")}
                    >
                      {t("Abrir diagnóstico avançado")}
                    </button>
                  </article>
                </section>
              )}
              {page === "diagnostics" && <Diagnostics />}
              </>
              )}
            </div>
          )}
        </main>
      </div>
      <footer className="app-footer">
        {t("GAIA · Criado por David Cruner ·")}{" "}
        {web ? t("Aplicação web") : t("Aplicativo local para Windows")}
      </footer>
    </div>
  );
}
