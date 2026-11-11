import {
  adConnectionNames,
  adConnectionHelp,
  isAdConnection,
} from "../api/ad-connections";
import AdPlatforms from "./AdPlatforms";
import { isAiProvider, aiProviderNames } from "../api/ai";
import { useEffect, useState } from "react";
import { api, ApiError, type Schemas } from "../api/product";
import {
  data,
  value,
  Field,
  Secret,
  Modal,
  Feedback,
  useAction,
  Empty,
  date,
} from "./ui";
export const providerNames = {
  ...adConnectionNames,
  meta: "Meta Ads",
  google_ads: "Google Ads",
  gemini: "Gemini (IA)",
  openai: "OpenAI (IA)",
  anthropic: "Anthropic (IA)",
  whatsapp: "WhatsApp Business",
};
const statusNames: Record<string, string> = {
  not_verified: "Ainda não verificada",
  disconnected: "Desconectada",
  connected: "Conectada",
  attention: "Verificada, sem recursos disponíveis",
  error: "Precisa de atenção",
};
export default function Connections({
  workspace,
}: {
  workspace: Schemas["Workspace"];
}) {
  const [items, setItems] = useState<Schemas["Integration"][]>([]),
    [loaded, setLoaded] = useState(false),
    [editing, setEditing] = useState<Schemas["Integration"] | "new">(),
    [provider, setProvider] = useState<keyof typeof providerNames>("meta"),
    [disconnect, setDisconnect] = useState<Schemas["Integration"]>();
  const action = useAction(),
    formAction = useAction(),
    base = "/workspaces/" + workspace.id + "/integrations",
    canEdit = workspace.role !== "analyst";
  async function load() {
    setItems((await api<"IntegrationList">(base)).items);
    setLoaded(true);
  }
  useEffect(() => {
    void action.run(load);
  }, [workspace.id]);
  const selected = typeof editing === "object" ? editing : undefined;
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SEUS SERVIÇOS</p>
          <h1>Conexões</h1>
          <p>
            Guarde as credenciais com proteção local e consulte os recursos
            disponíveis.
          </p>
        </div>
        {canEdit && (
          <button
            onClick={() => {
              formAction.clear();
              setProvider("meta");
              setEditing("new");
            }}
          >
            Adicionar conexão
          </button>
        )}
      </div>
      <Feedback action={action} />
      <AdPlatforms
        key={workspace.id}
        workspaceId={workspace.id}
        revision={items}
        onConnect={
          canEdit
            ? p => {
                formAction.clear();
                setProvider(p);
                setEditing("new");
              }
            : undefined
        }
      />
      {loaded && items.length === 0 ? (
        <Empty title="Nenhuma conexão configurada">
          Comece pela plataforma que você já usa. Para o assistente, adicione
          uma conexão de IA.
        </Empty>
      ) : (
        <div className="campaign-grid">
          {items.map(c => (
            <article key={c.id} className="card">
              <span className="eyebrow">{providerNames[c.provider]}</span>
              <h2>{c.label}</h2>
              <p
                className={
                  "pill " + (c.status === "connected" ? "success" : "")
                }
              >
                {statusNames[c.status]}
              </p>
              <p className="muted">Última verificação: {date(c.checkedAt)}</p>
              {c.checkCode && (
                <p role="status">
                  {c.checkCode === "PROVIDER_CREDENTIAL_INVALID"
                    ? "A credencial foi recusada. Confira ou substitua os dados."
                    : c.checkCode === "PROVIDER_PERMISSION_MISSING"
                      ? "O provedor recusou o acesso. Confira as permissões da conta."
                      : c.checkCode === "PROVIDER_QUOTA_EXCEEDED"
                        ? "A OpenAI informou cota ou saldo insuficiente para a API. Confira faturamento e limites do projeto na plataforma OpenAI."
                        : c.checkCode === "PROVIDER_USAGE_LIMIT"
                          ? "A OpenAI informou um limite de uso. Confira saldo, cota e limites do projeto."
                          : ["RATE_LIMITED", "PROVIDER_RATE_LIMITED"].includes(
                                c.checkCode
                              )
                            ? "O provedor limitou as consultas. Aguarde antes de tentar novamente."
                            : "A consulta não foi concluída. Confira a internet e tente novamente."}
                </p>
              )}
              {c.accounts.length > 0 && (
                <div>
                  <h3>Contas acessíveis</h3>
                  <ul>
                    {c.accounts.map(a => (
                      <li key={a.id}>
                        {a.name}{" "}
                        <small>
                          ({a.id}) {a.currency ?? "Moeda não consultada"}
                        </small>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {c.settings.hasMore && (
                <p className="muted">
                  O provedor possui mais recursos; esta consulta mostra a
                  primeira página.
                </p>
              )}
              {isAiProvider(c.provider) &&
                c.settings.models &&
                c.settings.models.length > 0 &&
                canEdit && (
                  <Field
                    label={"Modelo para " + c.label}
                    hint="A lista vem da sua chave. Consultar o modelo pode ter custo no provedor."
                  >
                    <select
                      value={c.settings.model ?? ""}
                      disabled={action.busy}
                      onChange={e =>
                        void action.run(async () => {
                          await api<"Integration">(
                            base + "/" + c.id + "/model",
                            "POST",
                            { model: e.target.value, version: c.version }
                          );
                          await load();
                        }, "Modelo selecionado.")
                      }
                    >
                      <option value="" disabled>
                        Selecione um modelo disponível
                      </option>
                      {c.settings.models.map(m => (
                        <option key={m} value={m}>
                          {m.replace("models/", "")}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              {canEdit && (
                <div className="actions">
                  <button
                    className="secondary"
                    disabled={action.busy || !c.configured}
                    onClick={() =>
                      void action.run(async () => {
                        const r = await api<"Integration">(
                          base + "/" + c.id + "/verify",
                          "POST",
                          { version: c.version }
                        );
                        await load();
                        if (r.status === "error")
                          throw new ApiError(
                            "O provedor não confirmou a conexão. Confira as orientações no cartão.",
                            "PROVIDER_UNAVAILABLE"
                          );
                      }, "Verificação concluída. Confira os recursos retornados.")
                    }
                  >
                    Verificar conexão
                  </button>
                  <button
                    className="quiet"
                    onClick={() => {
                      formAction.clear();
                      setProvider(c.provider);
                      setEditing(c);
                    }}
                  >
                    Substituir credenciais
                  </button>
                  {c.configured && (
                    <button
                      className="quiet"
                      onClick={() => {
                        formAction.clear();
                        setDisconnect(c);
                      }}
                    >
                      Desconectar
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="notice muted">
        Credenciais salvas não são exibidas novamente. O GAIA protege os valores
        no banco com criptografia e mantém a chave no armazenamento protegido do
        Windows. Conectar uma conta não publica anúncios.
      </p>
      {editing && (
        <Modal
          title={selected ? "Substituir credenciais" : "Adicionar conexão"}
          onClose={() => setEditing(undefined)}
        >
          <form
            onSubmit={e => {
              const f = data(e),
                form = e.currentTarget;
              void formAction.run(async () => {
                const body = {
                  provider,
                  label: value(f, "label"),
                  ...(isAdConnection(provider)
                    ? {
                        accessToken: value(f, "accessToken"),
                        ...([
                          "tiktok_ads",
                          "spotify_ads",
                          "snapchat_ads",
                        ].includes(provider)
                          ? { accountId: value(f, "accountId") }
                          : {}),
                        ...(provider === "amazon_ads"
                          ? {
                              clientId: value(f, "clientId"),
                              region: value(f, "region"),
                            }
                          : {}),
                        ...(provider === "microsoft_ads"
                          ? { developerToken: value(f, "developerToken") }
                          : {}),
                      }
                    : provider === "meta"
                      ? { accessToken: value(f, "accessToken") }
                      : provider === "whatsapp"
                        ? {
                            accessToken: value(f, "accessToken"),
                            phoneNumberId: value(f, "phoneNumberId"),
                            businessAccountId: value(f, "businessAccountId"),
                            appSecret: value(f, "appSecret"),
                            webhookVerifyToken: value(f, "webhookVerifyToken"),
                          }
                        : provider === "google_ads"
                          ? {
                              clientId: value(f, "clientId"),
                              clientSecret: value(f, "clientSecret"),
                              refreshToken: value(f, "refreshToken"),
                              developerToken: value(f, "developerToken"),
                              ...(value(f, "loginCustomerId")
                                ? {
                                    loginCustomerId: value(
                                      f,
                                      "loginCustomerId"
                                    ),
                                  }
                                : {}),
                            }
                          : { apiKey: value(f, "apiKey") }),
                  ...(selected ? { version: selected.version } : {}),
                };
                await api<"Integration">(
                  base + (selected ? "/" + selected.id : ""),
                  selected ? "PUT" : "POST",
                  body
                );
                form.reset();
                setEditing(undefined);
                await load();
              }, "Credenciais salvas. Agora verifique a conexão.");
            }}
          >
            <Feedback action={formAction} />
            <fieldset disabled={formAction.busy}>
              <Field label="Serviço">
                <select
                  value={provider}
                  disabled={Boolean(selected)}
                  onChange={e =>
                    setProvider(e.target.value as keyof typeof providerNames)
                  }
                >
                  {Object.entries(providerNames).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Nome para identificar a conexão"
                hint="Exemplo: Conta da minha loja."
              >
                <input
                  name="label"
                  required
                  maxLength={100}
                  defaultValue={selected?.label}
                />
              </Field>
              <div key={provider}>
                {isAdConnection(provider) && (
                  <>
                    <p className="notice">{adConnectionHelp[provider].text}</p>
                    <Secret
                      name="accessToken"
                      label={"Token de acesso — " + adConnectionNames[provider]}
                      hint="Informe o token completo, sem o prefixo Bearer. Quando expirar, substitua-o pelas credenciais renovadas no serviço."
                    />
                    {"account" in adConnectionHelp[provider] && (
                      <Field
                        label={
                          (adConnectionHelp[provider] as { account: string })
                            .account
                        }
                        hint="Disponível no gerenciador de anúncios do serviço."
                      >
                        <input
                          name="accountId"
                          required
                          maxLength={100}
                          defaultValue={selected?.settings.accountId}
                          spellCheck={false}
                        />
                      </Field>
                    )}
                    {provider === "microsoft_ads" && (
                      <Secret
                        name="developerToken"
                        label="Token de desenvolvedor Microsoft Advertising"
                      />
                    )}
                    {provider === "amazon_ads" && (
                      <>
                        <Field label="ID do aplicativo Amazon">
                          <input
                            name="clientId"
                            required
                            maxLength={1000}
                            defaultValue={selected?.settings.clientId}
                            spellCheck={false}
                          />
                        </Field>
                        <Field label="Região da conta">
                          <select
                            name="region"
                            defaultValue={selected?.settings.region ?? "na"}
                          >
                            <option value="na">Américas (inclui Brasil)</option>
                            <option value="eu">
                              Europa, Oriente Médio e África
                            </option>
                            <option value="fe">Ásia e Pacífico</option>
                          </select>
                        </Field>
                      </>
                    )}
                    <p>
                      <a
                        href={adConnectionHelp[provider].url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Como obter acesso no serviço ↗
                      </a>
                    </p>
                    <p className="muted">
                      Esta conexão consulta suas contas autorizadas. A criação e
                      publicação de campanhas deste serviço ainda não estão
                      disponíveis no GAIA.
                    </p>
                  </>
                )}
                {provider === "meta" && (
                  <>
                    <p className="notice">
                      Use um token de acesso de usuário ou usuário do sistema
                      com acesso à conta de anúncios e permissão{" "}
                      <code>ads_read</code>. Para publicar, são necessários{" "}
                      <code>ads_management</code> e acesso aos recursos e
                      páginas selecionados, incluindo permissões de páginas
                      quando aplicáveis. Esta verificação consulta contas; a
                      publicação passa por uma revisão separada.
                    </p>
                    <Secret
                      name="accessToken"
                      label="Token de acesso da Meta"
                      hint="Copie o token completo, sem o prefixo Bearer. Tokens temporários podem expirar."
                    />
                    <p>
                      <a
                        href="https://developers.facebook.com/docs/marketing-api/get-started/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Como obter o token no Meta for Developers ↗
                      </a>
                    </p>
                  </>
                )}
                {provider === "google_ads" && (
                  <>
                    <p className="notice">
                      Você precisa de um aplicativo OAuth do Google, um token de
                      atualização autorizado com o escopo{" "}
                      <code>https://www.googleapis.com/auth/adwords</code> e um
                      token de desenvolvedor do Google Ads.
                    </p>
                    <Field
                      label="ID do cliente OAuth"
                      hint="No Google Cloud Console: APIs e serviços → Credenciais. Geralmente termina com .apps.googleusercontent.com."
                    >
                      <input
                        name="clientId"
                        required
                        maxLength={1000}
                        defaultValue={selected?.settings.clientId}
                        spellCheck={false}
                      />
                    </Field>
                    <Secret
                      name="clientSecret"
                      label="Segredo do cliente OAuth"
                      hint="Pertence ao mesmo aplicativo do ID do cliente."
                    />
                    <Secret
                      name="refreshToken"
                      label="Token de atualização OAuth"
                      hint="Obtido no consentimento OAuth com acesso offline à sua conta Google Ads. Não é o token de acesso temporário."
                    />
                    <Secret
                      name="developerToken"
                      label="Token de desenvolvedor Google Ads"
                      hint="Na conta de administrador do Google Ads: Ferramentas → Central da API. O nível de acesso determina quais contas podem ser consultadas."
                    />
                    <Field
                      label="ID da conta de administrador (opcional)"
                      hint="Somente quando o acesso ocorre por uma conta de administrador. Use dígitos, com ou sem hífens."
                    >
                      <input
                        name="loginCustomerId"
                        maxLength={20}
                        pattern="[0-9]{3}-?[0-9]{3}-?[0-9]{4}"
                        defaultValue={selected?.settings.loginCustomerId}
                        inputMode="numeric"
                      />
                    </Field>
                    <p>
                      <a
                        href="https://developers.google.com/google-ads/api/docs/oauth/overview"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Guia oficial de OAuth ↗
                      </a>{" "}
                      ·{" "}
                      <a
                        href="https://developers.google.com/google-ads/api/docs/get-started/dev-token"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Token de desenvolvedor ↗
                      </a>
                    </p>
                  </>
                )}
                {provider === "whatsapp" && (
                  <>
                    <p className="notice">
                      Use uma conta WhatsApp Business Cloud API e um número
                      registrado na Meta, com permissões
                      whatsapp_business_management e
                      whatsapp_business_messaging. O envio de templates pode ser
                      cobrado pela Meta. Atualizações de entrega e respostas
                      dependem de um webhook público HTTPS, configurado na etapa
                      de hospedagem.
                    </p>
                    <Field label="ID da conta WhatsApp Business">
                      <input
                        name="businessAccountId"
                        required
                        pattern="[0-9]{1,30}"
                        maxLength={30}
                        defaultValue={selected?.settings.businessAccountId}
                      />
                    </Field>
                    <Field label="ID do número de telefone na Meta">
                      <input
                        name="phoneNumberId"
                        required
                        pattern="[0-9]{1,30}"
                        maxLength={30}
                        defaultValue={selected?.settings.phoneNumberId}
                      />
                    </Field>
                    <Secret
                      name="accessToken"
                      label="Token de acesso do WhatsApp Business"
                    />
                    <Secret
                      name="appSecret"
                      label="Segredo do aplicativo Meta"
                      hint="Usado para validar a assinatura dos webhooks. Disponível no painel do aplicativo Meta."
                    />
                    <Secret
                      name="webhookVerifyToken"
                      label="Token para verificar o webhook"
                      hint="Escolha pelo menos 16 caracteres e use o mesmo valor na configuração do webhook na Meta."
                      minLength={16}
                    />
                  </>
                )}
                {provider === "gemini" && (
                  <>
                    <p className="notice">
                      Crie uma chave no Google AI Studio. Verifique a cota e o
                      faturamento do projeto antes de usar o assistente. Nenhuma
                      chave deve ser enviada pelo chat.
                    </p>
                    <Secret
                      name="apiKey"
                      label="Chave de API do Gemini"
                      hint="Copie somente o valor da chave. Depois de salvar, verifique a conexão e escolha um modelo retornado pelo provedor."
                    />
                    <p>
                      <a
                        href="https://aistudio.google.com/api-keys"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir chaves no Google AI Studio ↗
                      </a>{" "}
                      ·{" "}
                      <a
                        href="https://ai.google.dev/gemini-api/docs/api-key"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ajuda oficial ↗
                      </a>
                    </p>
                  </>
                )}
                {(provider === "openai" || provider === "anthropic") && (
                  <>
                    <p className="notice">
                      Use uma chave de API de {aiProviderNames[provider]}. O
                      acesso à API e sua cobrança são configurados no provedor.
                      Cada pedido pode gerar custo. Após salvar, verifique a
                      conexão e selecione um modelo de texto.
                    </p>
                    <Secret
                      name="apiKey"
                      label={"Chave de API da " + aiProviderNames[provider]}
                      hint="A chave será protegida no cofre. Não use senhas nem cole a chave nos comandos."
                    />
                    <p>
                      <a
                        href={
                          provider === "openai"
                            ? "https://platform.openai.com/api-keys"
                            : "https://console.anthropic.com/settings/keys"
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Obter chave no painel oficial ↗
                      </a>
                    </p>
                  </>
                )}
              </div>
            </fieldset>
            <div className="actions">
              <button disabled={formAction.busy}>Salvar credenciais</button>
              <button
                type="button"
                className="secondary"
                onClick={() => setEditing(undefined)}
              >
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      )}
      {disconnect && (
        <Modal
          title="Desconectar serviço?"
          onClose={() => setDisconnect(undefined)}
        >
          <p>
            As credenciais de {disconnect.label} serão removidas do cofre local.
            Para revogar o acesso definitivamente, revogue o token também no
            provedor.
          </p>
          <Feedback action={formAction} />
          <div className="actions">
            <button
              disabled={formAction.busy}
              onClick={() =>
                void formAction.run(async () => {
                  await api<"Integration">(
                    base + "/" + disconnect.id,
                    "DELETE",
                    { version: disconnect.version }
                  );
                  setDisconnect(undefined);
                  await load();
                }, "Conexão removida.")
              }
            >
              Desconectar
            </button>
            <button
              className="secondary"
              onClick={() => setDisconnect(undefined)}
            >
              Cancelar
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
