import { t, getLocale } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, type Schemas } from "../api/product";
import { adConnectionNames, isAdConnection } from "../api/ad-connections";
import { userMessage } from "../api/messages";
import { Feedback, Field, useAction } from "./ui";
import NativeConfigurationEditor, {
  nativeFormatNames,
} from "./NativeConfigurationEditor";
import NativeMetricsSummary from "./NativeMetricsSummary";

type NativeAction =
  "publish" | "pause" | "resume" | "change_budget" | "sync_metrics";
type Selection = { destinationId: string; action: NativeAction };
type Review = Selection & {
  version: number;
  result: Schemas["NativeReview"];
};
type PendingJob = {
  destinationId: string;
  key: string;
  body: { approvalId: string; confirmation: string };
};
const actions: Record<NativeAction, string> = {
  publish: "Publicar na plataforma",
  pause: "Pausar",
  resume: "Retomar",
  change_budget: "Alterar orçamento",
  sync_metrics: "Coletar métricas",
};
const states: Record<string, string> = {
  queued: "Na fila",
  running: "Em andamento",
  complete: "Concluída",
  failed: "Falha registrada",
  uncertain: "Resultado incerto",
  cancelled: "Cancelada antes do envio",
  pending: "Pendente",
  sent: "Enviada",
  sending: "Enviando",
  confirmed: "Confirmada",
  unknown: "Não confirmado",
};
const configurations: Record<string, string> = {
  draft: "Rascunho local",
  not_observed: "Ainda não observada na plataforma",
  paused: "Pausada",
  active: "Ativa",
  completed: "Encerrada",
  unknown: "Não confirmada",
};
function providerName(provider: string) {
  return isAdConnection(provider) ? adConnectionNames[provider] : provider;
}
function observationFields(value: unknown, fields: string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    fields.flatMap(field => {
      const item = record[field];
      return typeof item === "string" ||
        typeof item === "number" ||
        typeof item === "boolean" ||
        item === null
        ? [[field, item]]
        : [];
    })
  );
}
function configurationGuide(provider: string, format: string) {
  if (provider === "pinterest_ads" && format === "CONSIDERATION")
    return (
      <ul>
        <li>
          {t(
            "Inclua somente groupName, adName, pinId, locationCodes, dailyBudgetMicros, bidMicros, startTime e endTime."
          )}
        </li>
        <li>
          {t(
            "pinId deve ser o ID real de um Pin padrão REGULAR da sua conta. locationCodes é uma lista de códigos de localização selecionados nos recursos da conta. Nomes e IDs são textos."
          )}
        </li>
        <li>
          {t(
            "dailyBudgetMicros e bidMicros são inteiros positivos em texto: 1 unidade de moeda equivale a 1.000.000 micros. O orçamento diário deve ser múltiplo de 10.000 micros. Não use valores decimais nem notação científica."
          )}
        </li>
        <li>
          {t(
            "startTime e endTime são números inteiros em segundos Unix; o fim deve ser posterior ao início. A publicação cria campanha, grupo e anúncio pausados."
          )}
        </li>
      </ul>
    );
  if (provider === "microsoft_ads" && format === "search_rsa")
    return (
      <ul>
        <li>
          {t(
            "Inclua somente customerId, timeZone, dailyBudgetMinor, adGroupName, bidMinor, language, network, startDate, endDate, headlines, descriptions, finalUrl, keywords e locationIds."
          )}
        </li>
        <li>
          {t(
            "customerId é o cliente real proprietário da conta; timeZone é o identificador nativo do Microsoft Advertising. dailyBudgetMinor e bidMinor são inteiros positivos em texto, em unidades mínimas da moeda. startDate e endDate usam AAAA-MM-DD."
          )}
        </li>
        <li>
          {t(
            "network deve ser OwnedAndOperatedOnly. Informe language com o nome nativo aceito; locationIds é uma lista de IDs reais de localização. keywords contém objetos com text e matchType (Exact, Phrase ou Broad)."
          )}
        </li>
        <li>
          {t(
            "headlines deve ter de 3 a 15 textos de até 30 caracteres; descriptions, de 2 a 4 textos de até 90. finalUrl é a página real de destino. Use textos estáticos, sem substituições dinâmicas."
          )}
        </li>
      </ul>
    );
  if (provider === "amazon_ads" && format === "sponsored_products_manual")
    return (
      <ul>
        <li>
          {t(
            "Inclua region, startDate, dailyBudget, adGroupName, defaultBid, product e keywords. endDate é opcional. Datas usam AAAA-MM-DD."
          )}
        </li>
        <li>
          {t(
            "region deve corresponder à conexão (na, eu ou fe). dailyBudget, defaultBid e cada bid são valores positivos em texto, com ponto decimal e a precisão da moeda da conta; JPY usa inteiros."
          )}
        </li>
        <li>
          {t(
            "product contém sourceAdId e asin reais de um anúncio de produto existente no perfil selecionado; sku é opcional. A verificação usa esse recurso existente, sem presumir elegibilidade pelo nome."
          )}
        </li>
        <li>
          {t(
            "keywords contém de 1 a 20 objetos com text, matchType (EXACT, PHRASE ou BROAD) e bid. Informe os recursos e textos que deseja publicar."
          )}
        </li>
      </ul>
    );
  return (
    <p>
      {t(
        "Consulte as limitações do formato antes de informar sua configuração nativa."
      )}
    </p>
  );
}
export default function NativeCampaigns({
  workspace,
}: {
  workspace: Schemas["Workspace"];
}) {
  const base = "/workspaces/" + workspace.id,
    endpoint = base + "/native-campaigns",
    action = useAction(),
    editable = workspace.role !== "analyst";
  const [snapshot, setSnapshot] = useState<Schemas["NativeCampaignList"]>(),
    [integrations, setIntegrations] = useState<Schemas["Integration"][]>([]),
    [integrationId, setIntegrationId] = useState(""),
    [accountId, setAccountId] = useState(""),
    [format, setFormat] = useState(""),
    [name, setName] = useState(""),
    [configuration, setConfiguration] = useState(""),
    [selection, setSelection] = useState<Selection>(),
    [budgetMinor, setBudgetMinor] = useState(""),
    [budgetAmount, setBudgetAmount] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [review, setReview] = useState<Review>(),
    [confirmation, setConfirmation] = useState(""),
    [pendingJobs, setPendingJobs] = useState<PendingJob[]>([]),
    [revision, setRevision] = useState(0),
    [loadError, setLoadError] = useState(false),
    [connectionError, setConnectionError] = useState(false),
    [now, setNow] = useState(Date.now());
  const createRequest = useRef<{ fingerprint: string; key: string }>(undefined);
  const [resourceKind, setResourceKind] = useState<
      Schemas["NativeResourceRequest"]["kind"] | ""
    >(""),
    [resourceQuery, setResourceQuery] = useState(""),
    [resources, setResources] = useState<Schemas["NativeResourceList"]>();
  const resourceScope = useRef("");
  resourceScope.current =
    base + ":" + integrationId + ":" + accountId + ":" + format;
  useEffect(() => {
    setResources(undefined);
    setResourceKind("");
    setResourceQuery("");
  }, [workspace.id, integrationId, accountId, format]);
  const resourceKinds: Record<
    string,
    [Schemas["NativeResourceRequest"]["kind"], string][]
  > = {
    spotify_ads: [
      ["assets", t("Áudios, imagens e logos prontos")],
      ["locations", t("Localidades por país")],
    ],
    snapchat_ads: [
      ["creatives", t("Criativos WEB_VIEW da conta")],
      ["locations", t("Países disponíveis")],
    ],
    linkedin_ads: [
      ["posts", t("Posts públicos da organização")],
      ["locations", t("Consultar localidade pelo identificador")],
    ],
    tiktok_ads: [
      ["videos", t("Vídeos da conta")],
      ["images", t("Imagens da conta")],
      ["identities", t("Identidades da conta")],
      ["locations", t("Localidades disponíveis")],
    ],
    amazon_ads: [["products", t("Produtos já anunciados no perfil")]],
    pinterest_ads: [["pins", t("Consultar um Pin pelo identificador")]],
  };
  function applyResource(
    resource: Schemas["NativeResourceList"]["items"][number],
    target?: string
  ) {
    let c: Record<string, unknown>;
    try {
      c = JSON.parse(configuration || "{}");
    } catch {
      c = {};
    }
    if (!c || typeof c !== "object" || Array.isArray(c)) c = {};
    const provider = selectedIntegration?.provider;
    if (provider === "spotify_ads") {
      if (resource.type === "LOCATION")
        c.countryCode = resource.attributes.countryCode;
      else c[target ?? "audioAssetId"] = resource.id;
    } else if (provider === "snapchat_ads") c.creativeId = resource.id;
    else if (provider === "linkedin_ads") {
      c[resource.type === "POST" ? "postUrn" : "locationUrn"] = resource.id;
      if (resource.type === "POST")
        c.organizationUrn = resource.attributes.organizationUrn;
    } else if (provider === "tiktok_ads") {
      if (resource.type === "LOCATION")
        c.locationIds = [
          ...new Set([
            ...(Array.isArray(c.locationIds) ? c.locationIds : []),
            resource.id,
          ]),
        ];
      else
        c[
          resource.type === "VIDEO"
            ? "videoId"
            : resource.type === "IMAGE"
              ? "imageId"
              : "identityId"
        ] = resource.id;
      if (!c.timeZone && account?.timeZone) c.timeZone = account.timeZone;
    } else if (provider === "amazon_ads")
      c.product = {
        sourceAdId: resource.id,
        asin: resource.attributes.asin,
        ...(resource.attributes.sku ? { sku: resource.attributes.sku } : {}),
      };
    else c.pinId = resource.id;
    setConfiguration(JSON.stringify(c));
    invalidateReview();
  }

  const selectedIntegration = integrations.find(
      item => item.id === integrationId
    ),
    account = selectedIntegration?.accounts.find(item => item.id === accountId),
    formats =
      snapshot?.catalog.filter(
        item => item.provider === selectedIntegration?.provider
      ) ?? [],
    selectedFormat = formats.find(item => item.format === format),
    destination = snapshot?.items.find(
      item => item.id === selection?.destinationId
    );
  function invalidateReview() {
    setReview(undefined);
    setConfirmation("");
  }
  function choose(destinationId: string, selectedAction: NativeAction) {
    invalidateReview();
    setSelection({ destinationId, action: selectedAction });
    setBudgetMinor("");
    setBudgetAmount("");
    setFrom("");
    setTo("");
    action.clear();
  }
  useEffect(() => {
    let active = true;
    void api<"IntegrationList">(base + "/integrations")
      .then(result => {
        if (!active) return;
        setIntegrations(
          result.items.filter(
            item =>
              item.configured &&
              item.status === "connected" &&
              isAdConnection(item.provider)
          )
        );
        setConnectionError(false);
      })
      .catch(() => {
        if (active) setConnectionError(true);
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
        const result = await api<"NativeCampaignList">(endpoint);
        if (active) {
          setSnapshot(result);
          setLoadError(false);
        }
      } catch {
        if (active) setLoadError(true);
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
  useEffect(() => {
    if (!review || !snapshot) return;
    const current = snapshot.items.find(
      item => item.id === review.destinationId
    );
    const capability =
      current &&
      snapshot.catalog.find(
        item =>
          item.provider === current.draft.provider &&
          item.format === current.draft.format
      );
    if (
      !current ||
      current.version !== review.version ||
      !capability?.operations.includes(review.action)
    )
      invalidateReview();
  }, [snapshot, review]);
  async function submitJob(request: PendingJob) {
    let job: Schemas["NativeJob"];
    try {
      job = await api<"NativeJob">(
        endpoint + "/" + request.destinationId + "/jobs",
        "POST",
        request.body,
        request.key
      );
    } catch (error) {
      // A definite rejection can be reviewed again. A missing/uncertain
      // response must retain the exact request and its idempotency key.
      if (
        error instanceof ApiError &&
        [
          "INVALID_INPUT",
          "APPROVAL_EXPIRED",
          "CONFLICT",
          "ACTION_NOT_ALLOWED",
          "POLICY_BLOCKED",
          "ACCOUNT_LIMIT_REQUIRED",
          "PERMISSION_MISSING",
          "CAPABILITY_NOT_SUPPORTED",
          "INTEGRATION_NOT_CONFIGURED",
          "RESOURCE_NOT_VERIFIED",
          "SESSION_EXPIRED",
          "UNAUTHENTICATED",
        ].includes(error.code)
      ) {
        setPendingJobs(old => old.filter(item => item.key !== request.key));
        invalidateReview();
      }
      throw error;
    }
    setSnapshot(old =>
      old
        ? {
            ...old,
            jobs: [job, ...old.jobs.filter(item => item.id !== job.id)].slice(
              0,
              100
            ),
          }
        : old
    );
    setPendingJobs(old => old.filter(item => item.key !== request.key));
    invalidateReview();
    setSelection(undefined);
    setRevision(value => value + 1);
  }
  const expired = !!review && Date.parse(review.result.expiresAt) <= now;
  const selectedCapability =
    destination &&
    snapshot?.catalog.find(
      item =>
        item.provider === destination.draft.provider &&
        item.format === destination.draft.format
    );
  const canReview =
    editable &&
    !loadError &&
    !!destination &&
    !!selection &&
    !!selectedCapability?.operations.includes(selection.action) &&
    !pendingJobs.some(item => item.destinationId === destination.id) &&
    !snapshot?.jobs.some(
      job =>
        job.destinationId === destination.id &&
        (job.action === "sync_metrics") ===
          (selection.action === "sync_metrics") &&
        ["queued", "running", "uncertain"].includes(job.state)
    );

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("CONTA · FORMATO · REVISÃO")}</p>
          <h1>{t("Publicadores nativos")}</h1>
          <p>
            {t(
              "Prepare uma campanha com os recursos e o formato da plataforma. Salvar o rascunho é local; o envio exige revisão e confirmação."
            )}
          </p>
        </div>
        <button
          className="secondary"
          disabled={action.busy}
          onClick={() => {
            invalidateReview();
            setRevision(value => value + 1);
          }}
        >
          {t("Atualizar registros locais")}
        </button>
      </div>
      <Feedback action={action} />
      {(loadError || connectionError) && (
        <p className="notice danger" role="alert">
          {t(
            "Não foi possível atualizar todos os registros. Os dados anteriores podem estar desatualizados; atualize antes de criar ou revisar."
          )}
        </p>
      )}
      {!editable && (
        <p className="notice">
          {t(
            "Seu acesso permite consultar rascunhos e execuções. Criar, aprovar e cancelar exige permissão de edição."
          )}
        </p>
      )}
      {!snapshot ? (
        <p role="status">
          {loadError
            ? t("Registros indisponíveis.")
            : t("Carregando publicadores nativos…")}
        </p>
      ) : (
        <>
          <details className="card">
            <summary>{t("Formatos disponíveis e limitações")}</summary>
            {snapshot.catalog.map(item => (
              <div key={item.provider + ":" + item.format}>
                <h3>{providerName(item.provider)}</h3>
                <p>
                  {item.operations.length
                    ? item.format
                    : t("Publicação indisponível")}
                  . {t(item.limitation)}
                </p>
                {item.operations.length > 0 && (
                  <p className="muted">
                    {t("Ações:")}{" "}
                    {item.operations
                      .map(operation =>
                        t(actions[operation as NativeAction] ?? operation)
                      )
                      .join(" · ")}
                    .
                  </p>
                )}
              </div>
            ))}
          </details>
          <article className="card">
            <h2>{t("Novo rascunho nativo")}</h2>
            <form
              onSubmit={event => {
                event.preventDefault();
                void action.run(async () => {
                  if (
                    !selectedIntegration ||
                    !isAdConnection(selectedIntegration.provider) ||
                    !account?.currency ||
                    !selectedFormat?.operations.includes("publish") ||
                    loadError ||
                    connectionError
                  )
                    throw new ApiError(
                      "Selecione uma conexão verificada, uma conta com moeda informada e um formato disponível.",
                      "INVALID_INPUT"
                    );
                  let parsed: unknown;
                  try {
                    parsed = JSON.parse(configuration);
                  } catch {
                    throw new ApiError(
                      "Informe um objeto JSON válido na configuração nativa.",
                      "INVALID_INPUT"
                    );
                  }
                  if (
                    !parsed ||
                    typeof parsed !== "object" ||
                    Array.isArray(parsed)
                  )
                    throw new ApiError(
                      "A configuração nativa precisa ser um objeto JSON.",
                      "INVALID_INPUT"
                    );
                  const body: Schemas["NativeCampaignCreate"] = {
                    integrationId: selectedIntegration.id,
                    draft: {
                      provider: selectedIntegration.provider,
                      format,
                      accountId: account.id,
                      name: name.trim(),
                      currency: account.currency,
                      configuration: parsed as Record<string, unknown>,
                    },
                  };
                  const fingerprint = JSON.stringify(body);
                  if (createRequest.current?.fingerprint !== fingerprint)
                    createRequest.current = {
                      fingerprint,
                      key: crypto.randomUUID(),
                    };
                  await api<"NativeDestination">(
                    endpoint,
                    "POST",
                    body,
                    createRequest.current.key
                  );
                  createRequest.current = undefined;
                  setName("");
                  setConfiguration("");
                  invalidateReview();
                  setRevision(value => value + 1);
                }, "Rascunho salvo. Revise a publicação no cartão da campanha.");
              }}
            >
              <fieldset
                disabled={
                  !editable || action.busy || loadError || connectionError
                }
              >
                <Field label={t("Conexão verificada")}>
                  <select
                    required
                    value={integrationId}
                    onChange={event => {
                      invalidateReview();
                      setIntegrationId(event.target.value);
                      setAccountId("");
                      setFormat("");
                      setConfiguration("");
                    }}
                  >
                    <option value="">{t("Selecione uma conexão")}</option>
                    {integrations.map(item => (
                      <option key={item.id} value={item.id}>
                        {providerName(item.provider)} · {item.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("Conta autorizada")}>
                  <select
                    required
                    value={accountId}
                    onChange={event => {
                      invalidateReview();
                      setAccountId(event.target.value);
                    }}
                  >
                    <option value="">{t("Selecione uma conta")}</option>
                    {selectedIntegration?.accounts.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.id}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label={t("Moeda da conta")}
                  hint={t(
                    "A moeda vem da conta verificada. Se estiver ausente, verifique novamente a conexão."
                  )}
                >
                  <input readOnly value={account?.currency ?? ""} />
                </Field>
                <Field label={t("Formato nativo")}>
                  <select
                    required
                    value={format}
                    onChange={event => {
                      invalidateReview();
                      setFormat(event.target.value);
                      setConfiguration("");
                    }}
                  >
                    <option value="">{t("Selecione um formato")}</option>
                    {formats.map(item => (
                      <option
                        key={item.format}
                        value={item.format}
                        disabled={!item.operations.includes("publish")}
                      >
                        {item.operations.includes("publish")
                          ? t(nativeFormatNames[item.format] ?? item.format)
                          : t("Publicação indisponível")}
                      </option>
                    ))}
                  </select>
                </Field>
                {selectedIntegration &&
                  formats.map(item => (
                    <p className="muted" key={item.format}>
                      {t(item.limitation)}
                    </p>
                  ))}
                <Field label={t("Nome da campanha")}>
                  <input
                    required
                    maxLength={128}
                    value={name}
                    onChange={event => setName(event.target.value)}
                  />
                </Field>
                {selectedIntegration &&
                  selectedFormat?.operations.includes("publish") && (
                    <details>
                      <summary>
                        {t("Como preencher a configuração deste formato")}
                      </summary>
                      {configurationGuide(selectedIntegration.provider, format)}
                    </details>
                  )}
                {selectedIntegration &&
                  selectedFormat?.operations.includes("publish") && (
                    <>
                      {(resourceKinds[selectedIntegration.provider]?.length ??
                        0) > 0 && (
                        <details>
                          <summary>
                            {t("Selecionar recursos da plataforma")}
                          </summary>
                          <p>
                            {t(
                              "A consulta usa a conexão e a conta selecionadas. Ela não publica anúncios. Os recursos serão verificados novamente na revisão e no envio."
                            )}
                          </p>
                          <Field label={t("Tipo de recurso")}>
                            <select
                              value={resourceKind}
                              onChange={e => {
                                setResourceKind(
                                  e.target.value as typeof resourceKind
                                );
                                setResources(undefined);
                              }}
                            >
                              <option value="">{t("Selecione")}</option>
                              {resourceKinds[selectedIntegration.provider]?.map(
                                ([value, label]) => (
                                  <option key={value} value={value}>
                                    {t(label)}
                                  </option>
                                )
                              )}
                            </select>
                          </Field>
                          <Field
                            label={t("Filtro da consulta")}
                            hint={
                              selectedIntegration.provider === "linkedin_ads"
                                ? t(
                                    "Para posts, informe o identificador da organização; para localidades, informe o identificador geográfico."
                                  )
                                : selectedIntegration.provider ===
                                      "spotify_ads" &&
                                    resourceKind === "locations"
                                  ? t(
                                      "Informe o país em duas letras maiúsculas, por exemplo BR."
                                    )
                                  : selectedIntegration.provider ===
                                      "pinterest_ads"
                                    ? t(
                                        "Informe o identificador do Pin que deseja consultar."
                                      )
                                    : t(
                                        "Preencha quando desejar filtrar os recursos disponíveis."
                                      )
                            }
                          >
                            <input
                              value={resourceQuery}
                              maxLength={255}
                              onChange={e => setResourceQuery(e.target.value)}
                            />
                          </Field>
                          <button
                            type="button"
                            className="secondary"
                            disabled={
                              !accountId ||
                              !format ||
                              !resourceKind ||
                              action.busy
                            }
                            onClick={() => {
                              void action.run(async () => {
                                const scope = resourceScope.current;
                                const result = await api<"NativeResourceList">(
                                  endpoint + "/resources",
                                  "POST",
                                  {
                                    integrationId,
                                    accountId,
                                    format,
                                    kind: resourceKind,
                                    query: resourceQuery.trim() || null,
                                  }
                                );
                                if (scope !== resourceScope.current)
                                  throw new ApiError(
                                    "A seleção mudou. Consulte os recursos novamente.",
                                    "CONFLICT"
                                  );
                                setResources(result);
                              });
                            }}
                          >
                            {t("Consultar recursos")}
                          </button>
                          {resources && (
                            <>
                              <p role="status">
                                {resources.items.length}{" "}
                                {t(" recursos retornados.")}
                                {resources.truncated
                                  ? t(
                                      " A lista pode estar incompleta; refine a consulta ou informe um ID real conhecido."
                                    )
                                  : ""}
                              </p>
                              <ul className="native-resource-list">
                                {resources.items.map(resource => (
                                  <li key={resource.type + resource.id}>
                                    <strong>{resource.name}</strong> ·{" "}
                                    {resource.type} · {resource.id}
                                    {selectedIntegration.provider ===
                                      "spotify_ads" &&
                                    resource.type === "IMAGE" ? (
                                      <>
                                        <button
                                          type="button"
                                          className="secondary"
                                          onClick={() =>
                                            applyResource(
                                              resource,
                                              "companionAssetId"
                                            )
                                          }
                                        >
                                          {t("Usar como imagem complementar")}
                                        </button>
                                        <button
                                          type="button"
                                          className="secondary"
                                          onClick={() =>
                                            applyResource(
                                              resource,
                                              "logoAssetId"
                                            )
                                          }
                                        >
                                          {t("Usar como logo")}
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        className="secondary"
                                        onClick={() => applyResource(resource)}
                                      >
                                        {t("Usar este recurso")}
                                      </button>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </>
                          )}
                        </details>
                      )}
                      <NativeConfigurationEditor
                        provider={selectedIntegration.provider}
                        currency={account?.currency ?? ""}
                        configuration={configuration}
                        onChange={setConfiguration}
                        resources={resources?.items ?? []}
                      />
                    </>
                  )}
                <details>
                  <summary>{t("Configuração avançada")}</summary>
                  <Field
                    label={t("Configuração nativa (JSON)")}
                    hint={t(
                      "Informe os campos do formato selecionado e IDs reais da conta. Valores monetários em texto preservam a precisão. Não inclua tokens, senhas ou cabeçalhos."
                    )}
                  >
                    <textarea
                      rows={14}
                      maxLength={30000}
                      spellCheck={false}
                      value={configuration}
                      onChange={event => setConfiguration(event.target.value)}
                    />
                  </Field>
                </details>
                <button
                  disabled={
                    !account?.currency ||
                    !selectedFormat?.operations.includes("publish") ||
                    action.busy
                  }
                >
                  {t("Salvar rascunho local")}
                </button>
              </fieldset>
            </form>
            {integrations.length === 0 && !connectionError && (
              <p>
                {t(
                  "Adicione e verifique uma conexão de anúncios em Conexões para selecionar uma conta."
                )}
              </p>
            )}
          </article>
          {pendingJobs.map(request => (
            <article className="card" key={request.key}>
              <h2>{t("Solicitação aguardando confirmação")}</h2>
              <p>
                {t(
                  "A resposta desta solicitação não foi confirmada. Consulte as execuções abaixo. A tentativa usa a mesma aprovação e o mesmo identificador para recuperar o resultado."
                )}
              </p>
              <button
                disabled={!editable || action.busy}
                onClick={() => void action.run(() => submitJob(request))}
              >
                {t("Consultar novamente a mesma solicitação")}
              </button>
            </article>
          ))}
          <h2>{t("Campanhas nativas")}</h2>
          {!snapshot.items.length && (
            <p>{t("Nenhum rascunho nativo foi salvo neste espaço.")}</p>
          )}
          <div className="dashboard-grid">
            {snapshot.items.map(item => {
              const capability = snapshot.catalog.find(
                entry =>
                  entry.provider === item.draft.provider &&
                  entry.format === item.draft.format
              );
              const busy =
                snapshot.jobs.some(
                  job =>
                    job.destinationId === item.id &&
                    job.action !== "sync_metrics" &&
                    ["queued", "running", "uncertain"].includes(job.state)
                ) ||
                pendingJobs.some(request => request.destinationId === item.id);
              return (
                <article className="card" key={item.id}>
                  <h3>{item.draft.name}</h3>
                  <p>
                    {providerName(item.draft.provider)} · {item.draft.format}
                  </p>
                  <p>
                    {t("Conta: ")}
                    {item.draft.accountId} · {item.draft.currency}
                  </p>
                  <p>
                    {t("Orçamento diário: ")}
                    {item.draft.dailyBudgetMinor} {t(" unidades mínimas de ")}
                    {item.draft.currency}.
                  </p>
                  {item.draft.reservedBudgetMinor && (
                    <p>
                      {t("Reserva conservadora: ")}
                      {item.draft.reservedBudgetMinor}{" "}
                      {t("unidades mínimas de ")}
                      {item.draft.currency}.
                    </p>
                  )}
                  <p>
                    {t("Configuração:")}{" "}
                    {t(
                      configurations[item.configuration] ?? t("Não confirmada")
                    )}
                    .
                  </p>
                  <p>
                    {item.publication
                      ? t("Campanha na plataforma: ") +
                        item.publication.campaignId
                      : t("Sem publicação confirmada.")}
                  </p>
                  {capability?.limitation && (
                    <p className="muted">{capability.limitation}</p>
                  )}
                  {busy && (
                    <p>
                      {t(
                        "Há uma execução pendente ou incerta. Confira o resultado antes de uma nova ação."
                      )}
                    </p>
                  )}
                  <div className="actions">
                    {(Object.keys(actions) as NativeAction[])
                      .filter(
                        kind =>
                          capability?.operations.includes(kind) &&
                          (kind === "publish"
                            ? !item.publication
                            : !!item.publication)
                      )
                      .map(kind => (
                        <button
                          key={kind}
                          className="secondary"
                          disabled={
                            !editable ||
                            action.busy ||
                            busy ||
                            loadError ||
                            (kind === "sync_metrics" &&
                              snapshot.jobs.some(
                                job =>
                                  job.destinationId === item.id &&
                                  job.action === "sync_metrics" &&
                                  ["queued", "running", "uncertain"].includes(
                                    job.state
                                  )
                              ))
                          }
                          onClick={() => choose(item.id, kind)}
                        >
                          {t("Revisar: ")}
                          {t(actions[kind])}
                        </button>
                      ))}
                  </div>
                  <details>
                    <summary>
                      {t("Configuração e recursos confirmados")}
                    </summary>
                    <pre className="pre-wrap">
                      {JSON.stringify(item.draft.configuration, null, 2)}
                    </pre>
                    {item.publication?.resources.map(resource => (
                      <p key={resource.kind + ":" + resource.externalId}>
                        {resource.kind}: {resource.externalId}
                        {resource.parentId
                          ? t(" · pai ") + resource.parentId
                          : ""}
                      </p>
                    ))}
                    <small>
                      {t("Versão ")}
                      {item.version} {t(" · Atualização local:")}{" "}
                      {new Date(item.updatedAt).toLocaleString(getLocale())}.
                    </small>
                  </details>
                  {snapshot.observations
                    .filter(
                      observation =>
                        observation.destinationId === item.id &&
                        observation.kind === "metrics"
                    )
                    .map(observation => (
                      <details key={observation.id}>
                        <summary>
                          {t("Métricas coletadas em")}{" "}
                          {new Date(observation.collectedAt).toLocaleString(
                            getLocale()
                          )}
                        </summary>
                        <NativeMetricsSummary
                          metrics={observation.observation}
                          provider={item.draft.provider}
                        />
                        {observation.observation.costMicros === null && (
                          <p>
                            {t(
                              "O custo desta coleta está indisponível. Não é zero."
                            )}
                          </p>
                        )}
                        {observation.observation.timeZone === null && (
                          <p>
                            {t(
                              "O fuso dos períodos do relatório ainda não foi confirmado; esta coleta não pode ser agregada a outras janelas."
                            )}
                          </p>
                        )}
                        <details>
                          <summary>
                            {t("Proveniência e valores exatos")}
                          </summary>
                          <p>
                            {t(
                              "Valores desta coleta, com a janela e o fuso informados na origem. O custo permanece em micros da moeda indicada; 1 unidade equivale a 1.000.000 micros. complete indica a cobertura declarada da coleta."
                            )}
                          </p>
                          <pre className="pre-wrap">
                            {JSON.stringify(
                              {
                                context: {
                                  ...observationFields(observation.context, [
                                    "from",
                                    "to",
                                    "collectionStartedAt",
                                  ]),
                                  account: observationFields(
                                    observation.context.account,
                                    ["id", "currency", "timeZone"]
                                  ),
                                },
                                metrics: observationFields(
                                  observation.observation,
                                  [
                                    "impressions",
                                    "clicks",
                                    "costMicros",
                                    "currency",
                                    "timeZone",
                                    "complete",
                                  ]
                                ),
                              },
                              null,
                              2
                            )}
                          </pre>
                        </details>
                      </details>
                    ))}
                </article>
              );
            })}
          </div>
          {selection && destination && (
            <article className="card" id="native-review">
              <h2>
                {t("Revisar: ")}
                {t(actions[selection.action])}
              </h2>
              <p>
                {destination.draft.name} ·{" "}
                {providerName(destination.draft.provider)} {t(" · conta")}{" "}
                {destination.draft.accountId} · {destination.draft.currency}.
              </p>
              <p>
                {t(
                  "A revisão consulta a conta e os recursos da plataforma e confere os limites configurados."
                )}
              </p>
              <form
                onSubmit={event => {
                  event.preventDefault();
                  void action.run(async () => {
                    if (!canReview) return;
                    invalidateReview();
                    const result = await api<"NativeReview">(
                      endpoint + "/" + destination.id + "/review",
                      "POST",
                      {
                        version: destination.version,
                        action: selection.action,
                        budgetMinor:
                          selection.action === "change_budget"
                            ? budgetMinor
                            : null,
                        from: selection.action === "sync_metrics" ? from : null,
                        to: selection.action === "sync_metrics" ? to : null,
                      } satisfies Schemas["NativeActionRequest"]
                    );
                    setReview({
                      ...selection,
                      version: destination.version,
                      result,
                    });
                    setNow(Date.now());
                  });
                }}
              >
                <fieldset disabled={!canReview || action.busy}>
                  {selection.action === "change_budget" && (
                    <Field
                      label={
                        t("Novo orçamento diário em ") +
                        destination.draft.currency
                      }
                      hint={t(
                        "Informe o valor na moeda da conta. A revisão mostrará o orçamento e a reserva de segurança antes de qualquer envio."
                      )}
                    >
                      <input
                        required
                        inputMode="decimal"
                        value={budgetAmount}
                        onChange={event => {
                          invalidateReview();
                          const raw = event.target.value;
                          setBudgetAmount(raw);
                          const value = raw.trim().replace(",", "."),
                            scale =
                              destination.draft.currency === "JPY" ||
                              destination.draft.currency === "KRW"
                                ? 0
                                : 2;
                          if (
                            new RegExp(
                              "^\\d+(?:\\.\\d{0," + scale + "})?$"
                            ).test(value)
                          ) {
                            const [whole, fraction = ""] = value.split(".");
                            setBudgetMinor(
                              String(
                                BigInt(whole!) * 10n ** BigInt(scale) +
                                  BigInt(fraction.padEnd(scale, "0"))
                              )
                            );
                          } else setBudgetMinor("");
                        }}
                      />
                    </Field>
                  )}
                  {selection.action === "sync_metrics" && (
                    <div className="actions">
                      <Field label={t("Início da janela")}>
                        <input
                          type="date"
                          required
                          value={from}
                          onChange={event => {
                            invalidateReview();
                            setFrom(event.target.value);
                          }}
                        />
                      </Field>
                      <Field label={t("Fim da janela")}>
                        <input
                          type="date"
                          required
                          value={to}
                          min={from || undefined}
                          onChange={event => {
                            invalidateReview();
                            setTo(event.target.value);
                          }}
                        />
                      </Field>
                    </div>
                  )}
                  <button>{t("Consultar conta e revisar ação")}</button>
                </fieldset>
              </form>
              <button
                className="quiet"
                disabled={action.busy}
                onClick={() => {
                  invalidateReview();
                  setSelection(undefined);
                }}
              >
                {t("Fechar revisão")}
              </button>
              {review && review.destinationId === destination.id && (
                <div aria-label={t("Revisão da campanha nativa")}>
                  <h3>{t("Confira antes de confirmar")}</h3>
                  <p>{review.result.summary}</p>
                  <p>
                    {t("Conta confirmada: ")}
                    {review.result.account.id} ·{review.result.account.currency}{" "}
                    {t(" · fuso da conta")} {review.result.account.timeZone}.
                  </p>
                  <p>
                    {t("Validade:")}{" "}
                    {new Date(review.result.expiresAt).toLocaleString(
                      getLocale()
                    )}
                    .{" "}
                    {expired
                      ? t("Revisão expirada. Consulte e revise novamente.")
                      : ""}
                  </p>
                  <p>
                    {t("Confirmação exigida:")}{" "}
                    <strong>{review.result.confirmation}</strong>
                  </p>
                  <form
                    onSubmit={event => {
                      event.preventDefault();
                      void action.run(async () => {
                        if (
                          !editable ||
                          expired ||
                          confirmation !== review.result.confirmation
                        )
                          return;
                        const request: PendingJob = {
                          destinationId: review.destinationId,
                          key: crypto.randomUUID(),
                          body: {
                            approvalId: review.result.approvalId,
                            confirmation,
                          },
                        };
                        setPendingJobs(old => [...old, request]);
                        await submitJob(request);
                      });
                    }}
                  >
                    <Field label={t("Digite a confirmação exibida")}>
                      <input
                        required
                        autoComplete="off"
                        value={confirmation}
                        disabled={!editable || action.busy || expired}
                        onChange={event => setConfirmation(event.target.value)}
                      />
                    </Field>
                    <button
                      disabled={
                        !editable ||
                        action.busy ||
                        expired ||
                        !canReview ||
                        confirmation !== review.result.confirmation
                      }
                    >
                      {t("Confirmar e criar execução")}
                    </button>
                  </form>
                  <p className="muted">
                    {t(
                      "A confirmação cria uma execução. O resultado de cada etapa aparece abaixo; criar a execução não confirma publicação, entrega ou cobrança."
                    )}
                  </p>
                </div>
              )}
            </article>
          )}
          <h2>{t("Execuções recentes")}</h2>
          <p className="muted">
            {t(
              "Registros locais atualizados a cada 15 segundos. Resultados incertos exigem conferência na plataforma antes de qualquer nova publicação. Métricas ausentes não significam zero."
            )}
          </p>
          {!snapshot.jobs.length && (
            <p>{t("Nenhuma execução foi solicitada.")}</p>
          )}
          {snapshot.jobs.map(job => (
            <article className="card" key={job.id}>
              <h3>
                {t(actions[job.action as NativeAction] ?? t("Execução"))} ·{" "}
                {job.action === "sync_metrics" && job.state === "cancelled"
                  ? t("Coleta cancelada")
                  : t(states[job.state] ?? t("Estado não confirmado"))}
              </h3>
              <p>
                {snapshot.items.find(item => item.id === job.destinationId)
                  ?.draft.name ?? t("Campanha registrada")}
              </p>
              <p>
                {t("Solicitada em ")}
                {new Date(job.createdAt).toLocaleString(getLocale())}
                {t("; atualizada em ")}
                {new Date(job.updatedAt).toLocaleString(getLocale())}.
              </p>
              {job.reportRequested && job.state === "queued" && (
                <p role="status">
                  {t(
                    "A plataforma está preparando o relatório. O GAIA acompanhará o pedido existente"
                  )}
                  {job.nextAttemptAt
                    ? t("; próxima consulta: ") +
                      new Date(job.nextAttemptAt).toLocaleString(getLocale())
                    : ""}
                  {t(". Aguardar o relatório não confirma gasto zero.")}
                </p>
              )}
              {job.action === "sync_metrics" && job.steps.length > 0 && (
                <p className="muted">
                  {t(
                    "Cancelar a coleta interrompe o acompanhamento no GAIA. O relatório já solicitado pode continuar sendo preparado na plataforma."
                  )}
                </p>
              )}
              {job.code && (
                <p>
                  {job.code === "REPORT_PENDING"
                    ? t(
                        "Aguardando o processamento ou uma nova consulta do relatório."
                      )
                    : userMessage(job.code)}
                </p>
              )}
              {job.state === "failed" && (
                <p>
                  {t(
                    "Uma falha não desfaz recursos já confirmados nas etapas."
                  )}
                </p>
              )}
              {job.steps.length > 0 && (
                <details>
                  <summary>{t("Etapas e recibos da execução")}</summary>
                  {job.steps.map(step => (
                    <p key={step.key}>
                      {step.key} ·{" "}
                      {t(states[step.state] ?? t("Estado não confirmado"))}
                      {step.receipt
                        ? " · " +
                          step.receipt.kind +
                          ": " +
                          step.receipt.externalId
                        : t(" · sem recibo confirmado")}
                    </p>
                  ))}
                </details>
              )}
              {editable &&
                (job.state === "queued" ||
                  (job.action === "sync_metrics" &&
                    job.state === "uncertain")) && (
                  <button
                    className="secondary"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(async () => {
                        await api<"NativeJob">(
                          endpoint + "/jobs/" + job.id + "/cancel",
                          "POST",
                          {}
                        );
                        invalidateReview();
                        setRevision(value => value + 1);
                      })
                    }
                  >
                    {job.action === "sync_metrics" && job.state === "uncertain"
                      ? t("Encerrar coleta incerta")
                      : job.action === "sync_metrics" && job.reportRequested
                        ? t("Cancelar coleta")
                        : t("Cancelar antes do envio")}
                  </button>
                )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
