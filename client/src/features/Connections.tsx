import { t } from "../i18n";
import { HELP_URLS } from "../../../shared/external-help.mjs";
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
const officialHelp: Record<keyof typeof providerNames, string> = {
  tiktok_ads: HELP_URLS.tiktok_ads,
  spotify_ads: HELP_URLS.spotify_ads,
  pinterest_ads: HELP_URLS.pinterest_ads,
  microsoft_ads: HELP_URLS.microsoft_ads,
  linkedin_ads: HELP_URLS.linkedin_ads,
  snapchat_ads: HELP_URLS.snapchat_ads,
  amazon_ads: HELP_URLS.amazon_ads,
  meta: HELP_URLS.meta,
  google_ads: HELP_URLS.google_oauth,
  gemini: HELP_URLS.gemini,
  openai: HELP_URLS.openai,
  anthropic: HELP_URLS.anthropic,
  whatsapp: HELP_URLS.whatsapp,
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
  initialProvider,
}: {
  workspace: Schemas["Workspace"];
  initialProvider?: keyof typeof providerNames;
}) {
  const [items, setItems] = useState<Schemas["Integration"][]>([]),
    [loaded, setLoaded] = useState(false),
    [editing, setEditing] = useState<
      Schemas["Integration"] | "new" | undefined
    >(initialProvider ? "new" : undefined),
    [provider, setProvider] = useState<keyof typeof providerNames>(
      initialProvider ?? "meta"
    ),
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
          <p className="eyebrow">{t("SEUS SERVIÇOS")}</p>
          <h1>{t("Conexões")}</h1>
          <p>
            {t(
              "Guarde as credenciais com proteção local e consulte os recursos disponíveis."
            )}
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
            {t("Adicionar conexão")}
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
        <Empty title={t("Nenhuma conexão configurada")}>
          {t(
            "Comece pela plataforma que você já usa. Para o assistente, adicione uma conexão de IA."
          )}
        </Empty>
      ) : (
        <div className="campaign-grid">
          {items.map(c => (
            <article key={c.id} className="card">
              <span className="eyebrow">{t(providerNames[c.provider])}</span>
              <h2>{c.label}</h2>
              <p
                className={
                  "pill " + (c.status === "connected" ? "success" : "")
                }
              >
                {t(statusNames[c.status])}
              </p>
              <p className="muted">
                {t("Última verificação: ")}
                {date(c.checkedAt)}
              </p>
              {c.checkCode && (
                <p role="status">
                  {c.checkCode === "PROVIDER_CREDENTIAL_INVALID"
                    ? t(
                        "A credencial foi recusada. Confira ou substitua os dados."
                      )
                    : c.checkCode === "PROVIDER_PERMISSION_MISSING"
                      ? t(
                          "O provedor recusou o acesso. Confira as permissões da conta."
                        )
                      : c.checkCode === "PROVIDER_QUOTA_EXCEEDED"
                        ? t(
                            "A OpenAI informou cota ou saldo insuficiente para a API. Confira faturamento e limites do projeto na plataforma OpenAI."
                          )
                        : c.checkCode === "PROVIDER_USAGE_LIMIT"
                          ? t(
                              "A OpenAI informou um limite de uso. Confira saldo, cota e limites do projeto."
                            )
                          : ["RATE_LIMITED", "PROVIDER_RATE_LIMITED"].includes(
                                c.checkCode
                              )
                            ? t(
                                "O provedor limitou as consultas. Aguarde antes de tentar novamente."
                              )
                            : t(
                                "A consulta não foi concluída. Confira a internet e tente novamente."
                              )}
                </p>
              )}
              {c.accounts.length > 0 && (
                <div>
                  <h3>{t("Contas acessíveis")}</h3>
                  <ul>
                    {c.accounts.map(a => (
                      <li key={a.id}>
                        {a.name}{" "}
                        <small>
                          ({a.id}) {a.currency ?? t("Moeda não consultada")}
                        </small>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {c.settings.hasMore && (
                <p className="muted">
                  {t(
                    "O provedor possui mais recursos; esta consulta mostra a primeira página."
                  )}
                </p>
              )}
              {isAiProvider(c.provider) &&
                c.settings.models &&
                c.settings.models.length > 0 &&
                canEdit && (
                  <Field
                    label={t("Modelo para ") + c.label}
                    hint={t(
                      "A lista vem da sua chave. Consultar o modelo pode ter custo no provedor."
                    )}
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
                        {t("Selecione um modelo disponível")}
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
                    {t("Verificar conexão")}
                  </button>
                  <button
                    className="quiet"
                    onClick={() => {
                      formAction.clear();
                      setProvider(c.provider);
                      setEditing(c);
                    }}
                  >
                    {t("Substituir credenciais")}
                  </button>
                  {c.configured && (
                    <button
                      className="quiet"
                      onClick={() => {
                        formAction.clear();
                        setDisconnect(c);
                      }}
                    >
                      {t("Desconectar")}
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="notice muted">
        {t(
          "Credenciais salvas não são exibidas novamente. O GAIA protege os valores no banco com criptografia e mantém a chave no armazenamento protegido do Windows. Conectar uma conta não publica anúncios."
        )}
      </p>
      {editing && (
        <Modal
          title={
            selected ? t("Substituir credenciais") : t("Adicionar conexão")
          }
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
              <Field label={t("Serviço")}>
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
                label={t("Nome para identificar a conexão")}
                hint={t("Exemplo: Conta da minha loja.")}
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
                    <p className="notice">
                      {t(adConnectionHelp[provider].text)}
                    </p>
                    <Secret
                      name="accessToken"
                      label={
                        t("Token de acesso — ") + adConnectionNames[provider]
                      }
                      hint={t(
                        "Informe o token completo, sem o prefixo Bearer. Quando expirar, substitua-o pelas credenciais renovadas no serviço."
                      )}
                    />
                    {"account" in adConnectionHelp[provider] && (
                      <Field
                        label={
                          (adConnectionHelp[provider] as { account: string })
                            .account
                        }
                        hint={t(
                          "Disponível no gerenciador de anúncios do serviço."
                        )}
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
                        label={t(
                          "Token de desenvolvedor Microsoft Advertising"
                        )}
                      />
                    )}
                    {provider === "amazon_ads" && (
                      <>
                        <Field label={t("ID do aplicativo Amazon")}>
                          <input
                            name="clientId"
                            required
                            maxLength={1000}
                            defaultValue={selected?.settings.clientId}
                            spellCheck={false}
                          />
                        </Field>
                        <Field label={t("Região da conta")}>
                          <select
                            name="region"
                            defaultValue={selected?.settings.region ?? "na"}
                          >
                            <option value="na">
                              {t("Américas (inclui Brasil)")}
                            </option>
                            <option value="eu">
                              {t("Europa, Oriente Médio e África")}
                            </option>
                            <option value="fe">{t("Ásia e Pacífico")}</option>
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
                        {t("Como obter acesso no serviço ↗")}
                      </a>
                    </p>
                    <p className="muted">
                      {t(
                        "Esta conexão consulta suas contas autorizadas. Para criar campanhas nos formatos disponíveis, use Publicadores nativos e revise os recursos, limites e aprovações."
                      )}
                    </p>
                  </>
                )}
                {provider === "meta" && (
                  <>
                    <p className="notice">
                      {t(
                        "Use um token de acesso de usuário ou usuário do sistema com acesso à conta de anúncios e permissão"
                      )}{" "}
                      <code>ads_read</code>
                      {t(". Para publicar, são necessários")}{" "}
                      <code>ads_management</code>{" "}
                      {t(
                        " e acesso aos recursos e páginas selecionados, incluindo permissões de páginas quando aplicáveis. Esta verificação consulta contas; a publicação passa por uma revisão separada."
                      )}
                    </p>
                    <Secret
                      name="accessToken"
                      label={t("Token de acesso da Meta")}
                      hint={t(
                        "Copie o token completo, sem o prefixo Bearer. Tokens temporários podem expirar."
                      )}
                    />
                    <p>
                      <a
                        href="https://developers.facebook.com/docs/marketing-api/get-started/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("Como obter o token no Meta for Developers ↗")}
                      </a>
                    </p>
                  </>
                )}
                {provider === "google_ads" && (
                  <>
                    <p className="notice">
                      {t(
                        "Você precisa de um aplicativo OAuth do Google, um token de atualização autorizado com o escopo"
                      )}{" "}
                      <code>https://www.googleapis.com/auth/adwords</code>{" "}
                      {t(" e um token de desenvolvedor do Google Ads.")}
                    </p>
                    <Field
                      label={t("ID do cliente OAuth")}
                      hint={t(
                        "No Google Cloud Console: APIs e serviços → Credenciais. Geralmente termina com .apps.googleusercontent.com."
                      )}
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
                      label={t("Segredo do cliente OAuth")}
                      hint={t("Pertence ao mesmo aplicativo do ID do cliente.")}
                    />
                    <Secret
                      name="refreshToken"
                      label={t("Token de atualização OAuth")}
                      hint={t(
                        "Obtido no consentimento OAuth com acesso offline à sua conta Google Ads. Não é o token de acesso temporário."
                      )}
                    />
                    <Secret
                      name="developerToken"
                      label={t("Token de desenvolvedor Google Ads")}
                      hint={t(
                        "Na conta de administrador do Google Ads: Ferramentas → Central da API. O nível de acesso determina quais contas podem ser consultadas."
                      )}
                    />
                    <Field
                      label={t("ID da conta de administrador (opcional)")}
                      hint={t(
                        "Somente quando o acesso ocorre por uma conta de administrador. Use dígitos, com ou sem hífens."
                      )}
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
                        {t("Guia oficial de OAuth ↗")}
                      </a>{" "}
                      ·{" "}
                      <a
                        href="https://developers.google.com/google-ads/api/docs/get-started/dev-token"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("Token de desenvolvedor ↗")}
                      </a>
                    </p>
                  </>
                )}
                {provider === "whatsapp" && (
                  <>
                    <p className="notice">
                      {t(
                        "Use uma conta WhatsApp Business Cloud API e um número registrado na Meta, com permissões whatsapp_business_management e whatsapp_business_messaging. O envio de templates pode ser cobrado pela Meta. Atualizações de entrega e respostas dependem de um webhook público HTTPS, configurado na etapa de hospedagem."
                      )}
                    </p>
                    <Field label={t("ID da conta WhatsApp Business")}>
                      <input
                        name="businessAccountId"
                        required
                        pattern="[0-9]{1,30}"
                        maxLength={30}
                        defaultValue={selected?.settings.businessAccountId}
                      />
                    </Field>
                    <Field label={t("ID do número de telefone na Meta")}>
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
                      label={t("Token de acesso do WhatsApp Business")}
                    />
                    <Secret
                      name="appSecret"
                      label={t("Segredo do aplicativo Meta")}
                      hint={t(
                        "Usado para validar a assinatura dos webhooks. Disponível no painel do aplicativo Meta."
                      )}
                    />
                    <Secret
                      name="webhookVerifyToken"
                      label={t("Token para verificar o webhook")}
                      hint={t(
                        "Escolha pelo menos 16 caracteres e use o mesmo valor na configuração do webhook na Meta."
                      )}
                      minLength={16}
                    />
                  </>
                )}
                {provider === "gemini" && (
                  <>
                    <p className="notice">
                      {t(
                        "Crie uma chave no Google AI Studio. Verifique a cota e o faturamento do projeto antes de usar o assistente. Nenhuma chave deve ser enviada pelo chat."
                      )}
                    </p>
                    <Secret
                      name="apiKey"
                      label={t("Chave de API do Gemini")}
                      hint={t(
                        "Copie somente o valor da chave. Depois de salvar, verifique a conexão e escolha um modelo retornado pelo provedor."
                      )}
                    />
                    <p>
                      <a
                        href="https://aistudio.google.com/api-keys"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("Abrir chaves no Google AI Studio ↗")}
                      </a>{" "}
                      ·{" "}
                      <a
                        href="https://ai.google.dev/gemini-api/docs/api-key"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t("Ajuda oficial ↗")}
                      </a>
                    </p>
                  </>
                )}
                {(provider === "openai" || provider === "anthropic") && (
                  <>
                    <p className="notice">
                      {t("Use uma chave de API de ")}
                      {aiProviderNames[provider]}
                      {t(
                        ". O acesso à API e sua cobrança são configurados no provedor. Cada pedido pode gerar custo. Após salvar, verifique a conexão e selecione um modelo de texto."
                      )}
                    </p>
                    <Secret
                      name="apiKey"
                      label={t("Chave de API da ") + aiProviderNames[provider]}
                      hint={t(
                        "A chave será protegida no cofre. Não use senhas nem cole a chave nos comandos."
                      )}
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
                        {t("Obter chave no painel oficial ↗")}
                      </a>
                    </p>
                  </>
                )}
                <div className="notice">
                  <strong>{t("Como obter token ou chave de acesso")}</strong>
                  <p>
                    <a
                      href={officialHelp[provider]}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t("Abrir documentação oficial em nova aba ↗")}
                    </a>
                  </p>
                  <Field label={t("Endereço oficial para copiar")}>
                    <input
                      type="text"
                      readOnly
                      value={officialHelp[provider]}
                      onFocus={event => event.currentTarget.select()}
                      onClick={event => event.currentTarget.select()}
                    />
                  </Field>
                  <p className="muted">
                    {t(
                      "Se a janela não abrir, selecione e copie o endereço acima no seu navegador."
                    )}
                  </p>
                </div>
              </div>
            </fieldset>
            <div className="actions">
              <button disabled={formAction.busy}>
                {t("Salvar credenciais")}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setEditing(undefined)}
              >
                {t("Cancelar")}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {disconnect && (
        <Modal
          title={t("Desconectar serviço?")}
          onClose={() => setDisconnect(undefined)}
        >
          <p>
            {t("As credenciais de ")}
            {disconnect.label}{" "}
            {t(
              " serão removidas do cofre local. Para revogar o acesso definitivamente, revogue o token também no provedor."
            )}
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
              {t("Desconectar")}
            </button>
            <button
              className="secondary"
              onClick={() => setDisconnect(undefined)}
            >
              {t("Cancelar")}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
