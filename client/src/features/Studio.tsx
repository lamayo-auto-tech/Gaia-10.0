import { t, getLocale, decimalSeparator } from "../i18n";
import { adConnectionNames } from "../api/ad-connections";
import { userMessage } from "../api/messages";
import DestinationStatus from "./DestinationStatus";
import { isAiProvider, aiProviderNames } from "../api/ai";
import Voice from "./Voice";
import { useEffect, useState, useRef } from "react";
import {
  api,
  currentAccess,
  ApiError,
  money,
  minorUnits,
  type Schemas,
} from "../api/product";
import { Field, Feedback, Modal, useAction, data, value, Empty } from "./ui";
type Blueprint = Schemas["CampaignBlueprint"];
type Plan = Schemas["Plan"];
type Target = Schemas["DeliveryTarget"];
const providerName = (v: string) =>
  v === "meta" ? t("Meta Ads") : t("Google Ads");
const stateName: Record<Plan["state"], string> = {
  draft: "Rascunho",
  review: "Em revisão",
  publishing: "Publicando",
  paused: "Pausada",
  active: "Ativa",
  completed: "Encerrada",
  failed: "Falhou",
  attention: "Requer atenção",
  archived: "Arquivada",
};
const jobState: Record<Schemas["MarketingJob"]["state"], string> = {
  queued: "Na fila",
  running: "Em execução",
  complete: "Concluída",
  failed: "Falhou",
  uncertain: "Resultado não confirmado",
  cancelled: "Cancelada",
};
function initialBlueprint(): Blueprint {
  const today = new Date().toISOString().slice(0, 10);
  return {
    name: "",
    goal: "traffic",
    currency: "BRL",
    startsOn: today,
    endsOn: today,
    landingUrl: "",
    summary: "",
    specialCategory: "NONE",
    platforms: [
      {
        provider: "google_ads",
        dailyBudgetMinor: "5000",
        groups: [
          {
            name: t("Grupo principal"),
            audience: "",
            audienceMode: "broad",
            ageMin: 18,
            ageMax: 65,
            countryCodes: ["BR"],
            locationQueries: [],
            maxCpcMinor: "100",
            keywords: [],
            negativeKeywords: [],
            ads: [
              {
                name: t("Anúncio principal"),
                headlines: ["", "", ""],
                descriptions: ["", ""],
                primaryText: "",
                callToAction: "LEARN_MORE",
                imageAssetId: null,
              },
            ],
          },
        ],
      },
    ],
  };
}
export default function Studio({
  initialPlanId,
  workspace,
  onConnections,
}: {
  initialPlanId?: string;
  workspace: Schemas["Workspace"];
  onConnections: () => void;
}) {
  const base = "/workspaces/" + workspace.id,
    action = useAction(),
    commandAction = useAction();
  const [retryAt, setRetryAt] = useState(0),
    [clock, setClock] = useState(Date.now());
  useEffect(() => {
    if (
      commandAction.error instanceof ApiError &&
      commandAction.error.retryAfterSeconds
    )
      setRetryAt(Date.now() + commandAction.error.retryAfterSeconds * 1000);
  }, [commandAction.error]);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => {
      setClock(Date.now());
      if (Date.now() >= retryAt) setRetryAt(0);
    }, 250);
    return () => clearInterval(timer);
  }, [retryAt]);
  const commandFeedback = useRef<HTMLDivElement>(null),
    commandReply = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (commandAction.error) {
      commandFeedback.current?.scrollIntoView({ block: "nearest" });
      commandFeedback.current?.focus({ preventScroll: true });
    }
  }, [commandAction.error]);
  const [loaded, setLoaded] = useState(false),
    [plans, setPlans] = useState<Plan[]>([]),
    [integrations, setIntegrations] = useState<Schemas["Integration"][]>([]),
    [jobs, setJobs] = useState<Schemas["MarketingJob"][]>([]),
    [selected, setSelected] = useState<string | undefined>(initialPlanId),
    [destinationChoices, setDestinationChoices] = useState<
      Schemas["CampaignDestination"][]
    >([]),
    [selectedDestinations, setSelectedDestinations] = useState<string[]>([]),
    [editing, setEditing] = useState<Plan | "new">(),
    [command, setCommand] = useState(""),
    [ai, setAi] = useState(""),
    [maxAiRequests, setMaxAiRequests] = useState(20),
    [result, setResult] = useState<Schemas["CommandResult"]>(),
    [approval, setApproval] = useState<{
      plan: Plan;
      review: Schemas["ActionReview"];
    }>(),
    [showPolicy, setShowPolicy] = useState(false),
    [archive, setArchive] = useState<Plan>(),
    [showArchived, setShowArchived] = useState(false);
  const editable = workspace.role !== "analyst",
    plan = plans.find(p => p.id === selected),
    models = integrations.filter(
      i =>
        isAiProvider(i.provider) &&
        i.status === "connected" &&
        typeof i.settings.model === "string"
    );
  const selectedAi =
    models.find(m => m.id === ai) ?? (!ai ? models[0] : undefined);
  useEffect(() => {
    if (result) commandReply.current?.scrollIntoView({ block: "nearest" });
  }, [result]);
  async function load() {
    const [p, i, j] = await Promise.all([
      api<"PlanList">(base + "/plans"),
      api<"IntegrationList">(base + "/integrations"),
      api<"JobList">(base + "/jobs"),
    ]);
    setPlans(p.items);
    setIntegrations(i.items);
    setJobs(j.items);
    setLoaded(true);
  }
  useEffect(() => {
    void action.run(load);
  }, [workspace.id]);
  useEffect(() => {
    if (!jobs.some(j => ["queued", "running"].includes(j.state))) return;
    const timer = setTimeout(() => {
      void action.run(load);
    }, 1800);
    return () => clearTimeout(timer);
  }, [jobs]);
  useEffect(() => {
    setDestinationChoices([]);
    setSelectedDestinations([]);
    if (!selected) return;
    let current = true;
    void api<"CampaignDestinationList">(
      base + "/plans/" + selected + "/destinations"
    )
      .then(result => {
        if (current) setDestinationChoices(result.items);
      })
      .catch(error => {
        if (current)
          void action.run(async () => {
            throw error;
          });
      });
    return () => {
      current = false;
    };
  }, [selected, plan?.version]);
  async function reviewAction(
    target: Plan,
    operation: Schemas["ActionRequest"]["action"],
    amount: string | null = null,
    from: string | null = null,
    to: string | null = null
  ) {
    if (!selectedDestinations.length)
      throw new ApiError(
        "Selecione os destinos antes de revisar esta ação.",
        "DESTINATION_SELECTION_REQUIRED"
      );
    const review = await api<"ActionReview">(
      base + "/plans/" + target.id + "/action-review",
      "POST",
      {
        action: operation,
        destinationIds: selectedDestinations,
        dailyBudgetMinor: amount,
        version: target.version,
        from,
        to,
      }
    );
    setApproval({ plan: target, review });
  }
  return (
    <section className={editable ? "studio" : "studio studio-readonly"}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("SEU CENTRO DE CAMPANHAS")}</p>
          <h1>{t("Da ideia à campanha.")}</h1>
          <p>
            {t("Descreva o objetivo. Revise o plano. Acompanhe cada ação.")}
          </p>
        </div>
        <div className="actions">
          <button className="secondary" onClick={() => setShowPolicy(true)}>
            {t("Limites e segurança")}
          </button>
          {editable && (
            <button onClick={() => setEditing("new")}>
              {t("Criar campanha")}
            </button>
          )}
        </div>
      </div>
      {loaded && (
        <div className="studio-overview" aria-label={t("Resumo do espaço")}>
          <div className="overview-stat">
            <span>{t("Planos salvos")}</span>
            <strong>{plans.filter(p => p.state !== "archived").length}</strong>
            <small>{t("Neste espaço")}</small>
          </div>
          <div className="overview-stat">
            <span>{t("Rascunhos e revisão")}</span>
            <strong>
              {plans.filter(p => ["draft", "review"].includes(p.state)).length}
            </strong>
            <small>{t("Preparação de campanhas")}</small>
          </div>
          <div className="overview-stat">
            <span>{t("Estado ativo registrado")}</span>
            <strong>{plans.filter(p => p.state === "active").length}</strong>
            <small>{t("Confira a coleta na campanha")}</small>
          </div>
          <div className="overview-stat">
            <span>{t("IAs configuradas")}</span>
            <strong>{models.length}</strong>
            <small>{t("Geração depende da cota")}</small>
          </div>
        </div>
      )}
      {editable && (
        <div className="command-card">
          <span className="eyebrow">{t("GAIA · COMANDOS SIMPLES")}</span>
          <h2>{t("O que vamos criar hoje?")}</h2>
          <form
            noValidate
            aria-busy={commandAction.busy}
            onSubmit={e => {
              e.preventDefault();
              if (Date.now() < retryAt) return;
              void commandAction.run(async () => {
                if (!selectedAi)
                  throw new ApiError(
                    "Em Conexões, salve a chave de IA, verifique a conexão e selecione um modelo antes de preparar a proposta.",
                    "INTEGRATION_NOT_CONFIGURED"
                  );
                if (!command.trim())
                  throw new ApiError(
                    "Escreva ou dite seu pedido no campo Seu pedido.",
                    "INVALID_INPUT"
                  );
                if (command.length > 6000)
                  throw new ApiError(
                    "Use até 6.000 caracteres no pedido.",
                    "INVALID_INPUT"
                  );
                if (
                  !Number.isInteger(maxAiRequests) ||
                  maxAiRequests < 1 ||
                  maxAiRequests > 50
                )
                  throw new ApiError(
                    "Escolha um limite diário por usuário entre 1 e 50 solicitações.",
                    "INVALID_INPUT"
                  );
                setResult(undefined);
                const output = await api<"CommandResult">(
                  base + "/command",
                  "POST",
                  {
                    integrationId: selectedAi.id,
                    message: command,
                    maxRequests: maxAiRequests,
                  }
                );
                setResult(output);
                await load();
                if (output.planId) setSelected(output.planId);
                else if (output.intent.campaignId)
                  setSelected(output.intent.campaignId);
              });
            }}
          >
            <Field
              label={t("Seu pedido")}
              hint={t(
                "Inclua objetivo, site, orçamento diário, plataformas e datas. O texto será enviado ao provedor de IA selecionado."
              )}
            >
              <textarea
                required
                maxLength={6000}
                rows={3}
                value={command}
                onChange={e => setCommand(e.target.value)}
                placeholder={t(
                  "Exemplo: planeje uma campanha de pesquisa com dois grupos e três variações de anúncio por grupo…"
                )}
              />
            </Field>
            <div className="command-bottom">
              <Field label={t("Modelo de IA conectado")}>
                <select
                  value={selectedAi?.id || ""}
                  onChange={e => setAi(e.target.value)}
                  required
                >
                  <option value="">{t("Selecione uma conexão de IA")}</option>
                  {models.map(i => (
                    <option value={i.id} key={i.id}>
                      {i.label} ·{" "}
                      {isAiProvider(i.provider)
                        ? aiProviderNames[i.provider]
                        : i.provider}{" "}
                      · {String(i.settings.model)}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                type="submit"
                disabled={commandAction.busy || !loaded || retryAt > clock}
              >
                {commandAction.busy
                  ? t("Preparando proposta…")
                  : t("Preparar proposta →")}
              </button>
            </div>
            <details>
              <summary>{t("Limite de uso da IA")}</summary>
              <Field
                label={t("Máximo de solicitações de IA por dia, por usuário")}
                hint={t(
                  "De 1 a 50. O limite do espaço também se aplica, somando as conexões de IA. Tentativas com falha também contam. Não é um limite financeiro no provedor."
                )}
              >
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={maxAiRequests}
                  onChange={e => setMaxAiRequests(Number(e.target.value))}
                />
              </Field>
            </details>
          </form>
          <Voice
            connections={integrations}
            base={base}
            integrationId={selectedAi?.id || ""}
            onText={setCommand}
            readText={result?.intent.reply}
          />
          {!models.length && (
            <p className="muted">
              {t(
                "Para usar comandos, salve a chave de IA em Conexões, clique em Verificar conexão e selecione um modelo. Você também pode criar pelo formulário."
              )}{" "}
              <button className="quiet" onClick={onConnections}>
                {t("Abrir conexões")}
              </button>
            </p>
          )}
          <div ref={commandFeedback} tabIndex={-1}>
            <Feedback action={commandAction} />
            {retryAt > clock && (
              <p role="status">
                {t("Nova tentativa disponível em")}{" "}
                {Math.ceil((retryAt - clock) / 1000)}{" "}
                {t(" segundos. Seu pedido foi preservado.")}
              </p>
            )}
            {commandAction.error instanceof ApiError &&
              [
                "PROVIDER_QUOTA_EXCEEDED",
                "PROVIDER_RATE_LIMITED",
                "PROVIDER_USAGE_LIMIT",
              ].includes(commandAction.error.code) && (
                <div className="notice">
                  <p>
                    {t(
                      "A conta de API da OpenAI possui cobrança e limites próprios. A assinatura do ChatGPT não inclui créditos de API. Verificar a conexão consulta os modelos; preparar a proposta depende da cota de geração disponível."
                    )}
                  </p>
                  <p>
                    <a
                      href="https://platform.openai.com/settings/organization/billing/overview"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("Ver saldo e faturamento da API OpenAI ↗")}
                    </a>
                    {" · "}
                    <a
                      href="https://platform.openai.com/settings/organization/limits"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("Ver limites da OpenAI ↗")}
                    </a>
                  </p>
                </div>
              )}
            {commandAction.error instanceof ApiError &&
              ["AI_WORKSPACE_DAILY_LIMIT", "AI_USER_DAILY_LIMIT"].includes(
                commandAction.error.code
              ) && (
                <div className="notice">
                  <p>
                    {t(
                      "O limite diário local é contado no fuso do espaço, incluindo as tentativas com falha. O limite por usuário está em Limite de uso da IA, acima; o proprietário configura o limite total em Limites e segurança."
                    )}
                  </p>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setShowPolicy(true)}
                  >
                    {t("Ver limites do GAIA")}
                  </button>
                </div>
              )}
          </div>
          {result && (
            <div className="command-reply" role="status" ref={commandReply}>
              <p>{result.intent.reply}</p>
              {result.report && (
                <div className="metric-strip">
                  <div>
                    <small>{t("Período consultado")}</small>
                    <strong>
                      {result.report.from} → {result.report.to}
                    </strong>
                  </div>
                  <div>
                    <small>{t("Impressões coletadas")}</small>
                    <strong>
                      {result.report.lastCollectedAt
                        ? result.report.totalImpressions
                        : t("Sem coleta")}
                    </strong>
                  </div>
                  <div>
                    <small>{t("Cliques coletados")}</small>
                    <strong>
                      {result.report.lastCollectedAt
                        ? result.report.totalClicks
                        : t("Sem coleta")}
                    </strong>
                  </div>
                </div>
              )}
              {result.intent.questions.map(q => (
                <p key={q}>{q}</p>
              ))}
              {result.intent.campaignId && (
                <button
                  className="secondary"
                  onClick={() => setSelected(result.intent.campaignId!)}
                >
                  {t("Abrir campanha citada")}
                </button>
              )}
              {result.intent.intent === "control_campaign" &&
                plan &&
                plan.id === result.intent.campaignId &&
                result.intent.action && (
                  <button
                    className="secondary"
                    onClick={() =>
                      void action.run(() =>
                        reviewAction(
                          plan,
                          result.intent.action!,
                          result.intent.dailyBudgetMinor,
                          result.intent.from,
                          result.intent.to
                        )
                      )
                    }
                  >
                    {t("Revisar ação proposta")}
                  </button>
                )}
            </div>
          )}
        </div>
      )}
      <Feedback action={action} />
      <div className="studio-layout">
        <aside className="campaign-list" aria-label={t("Suas campanhas")}>
          <div className="section-line">
            <h2>{t("Campanhas")}</h2>
            <span className="count">
              {
                plans.filter(p =>
                  showArchived ? p.state === "archived" : p.state !== "archived"
                ).length
              }
            </span>
          </div>
          <button
            className="quiet"
            onClick={() => {
              setShowArchived(!showArchived);
              setSelected(undefined);
            }}
          >
            {showArchived
              ? t("Ver campanhas de trabalho")
              : t("Ver arquivadas")}
          </button>
          {!plans.length ? (
            <p className="muted">
              {t("As campanhas criadas aparecerão aqui.")}
            </p>
          ) : (
            plans
              .filter(p =>
                showArchived ? p.state === "archived" : p.state !== "archived"
              )
              .map(p => (
                <button
                  className={
                    "campaign-item " + (p.id === selected ? "selected" : "")
                  }
                  key={p.id}
                  onClick={() => setSelected(p.id)}
                >
                  <span className={"status-dot " + p.state} />
                  <span>
                    <strong>{p.blueprint.name}</strong>
                    <small>
                      {t(stateName[p.state])} ·{" "}
                      {p.blueprint.platforms
                        .map(x => providerName(x.provider))
                        .join(" + ")}
                    </small>
                  </span>
                </button>
              ))
          )}
        </aside>
        <div className="campaign-detail">
          {plan ? (
            <>
              <div className="section-line">
                <div>
                  <span className={"badge " + plan.state}>
                    {t(stateName[plan.state])}
                  </span>
                  <h2>{plan.blueprint.name}</h2>
                </div>
                {editable &&
                  ["draft", "review", "failed"].includes(plan.state) && (
                    <button
                      className="secondary"
                      onClick={() => setEditing(plan)}
                    >
                      {t("Editar plano")}
                    </button>
                  )}
              </div>
              <DestinationStatus
                key={plan.id}
                base={base}
                planId={plan.id}
                version={plan.version}
                revision={jobs}
              />
              {editable && (
                <fieldset>
                  <legend>
                    {t(
                      "Destinos para ativar, pausar, alterar orçamento ou coletar métricas"
                    )}
                  </legend>
                  <p>
                    {t(
                      "Marque o escopo de cada ação. O valor informado para alteração será distribuído somente entre os destinos marcados."
                    )}
                  </p>
                  {destinationChoices.map(d => (
                    <label className="check" key={d.id}>
                      <input
                        type="checkbox"
                        checked={selectedDestinations.includes(d.id)}
                        onChange={e =>
                          setSelectedDestinations(old =>
                            e.target.checked
                              ? [...old, d.id]
                              : old.filter(id => id !== d.id)
                          )
                        }
                      />
                      {providerName(d.provider)} ·{" "}
                      {d.accountId ?? t("Conta ainda não vinculada")}
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="metric-strip">
                <div>
                  <small>{t("Orçamento diário total")}</small>
                  <strong>
                    {money(
                      plan.blueprint.platforms
                        .reduce(
                          (sum, p) => sum + BigInt(p.dailyBudgetMinor),
                          0n
                        )
                        .toString(),
                      plan.blueprint.currency
                    )}
                  </strong>
                </div>
                <div>
                  <small>{t("Período")}</small>
                  <strong>
                    {plan.blueprint.startsOn.split("-").reverse().join("/")} →{" "}
                    {plan.blueprint.endsOn.split("-").reverse().join("/")}
                  </strong>
                </div>
                <div>
                  <small>{t("Grupos / anúncios")}</small>
                  <strong>
                    {plan.blueprint.platforms.reduce(
                      (n, p) => n + p.groups.length,
                      0
                    )}{" "}
                    /{" "}
                    {plan.blueprint.platforms.reduce(
                      (n, p) =>
                        n + p.groups.reduce((m, g) => m + g.ads.length, 0),
                      0
                    )}
                  </strong>
                </div>
              </div>
              <p>{plan.blueprint.summary}</p>
              <p className="muted">
                {t("Destino: ")}
                {plan.blueprint.landingUrl}
              </p>
              {plan.blueprint.platforms.map(platform => (
                <details key={platform.provider}>
                  <summary>
                    {providerName(platform.provider)} ·{" "}
                    {money(platform.dailyBudgetMinor, plan.blueprint.currency)}{" "}
                    {t("/ dia")}
                  </summary>
                  {platform.groups.map((g, i) => (
                    <article className="group-preview" key={i}>
                      <h3>{g.name}</h3>
                      <p>{g.audience}</p>
                      <p className="muted">
                        {g.countryCodes.join(", ")} ·{" "}
                        {g.locationQueries.join(", ") ||
                          t("Selecione os locais antes de publicar")}
                      </p>
                      {g.keywords.length > 0 && (
                        <p>
                          {t("Palavras-chave:")}{" "}
                          {g.keywords.map(k => k.text).join(", ")}
                        </p>
                      )}
                      {g.ads.map((ad, k) => (
                        <div className="ad-preview" key={k}>
                          <strong>{ad.headlines.join(" · ")}</strong>
                          <p>{ad.descriptions.join(" ")}</p>
                          {platform.provider === "meta" && (
                            <p>{ad.primaryText}</p>
                          )}
                        </div>
                      ))}
                    </article>
                  ))}
                </details>
              ))}
              {editable &&
                ["draft", "review", "failed", "attention"].includes(
                  plan.state
                ) && (
                  <Delivery
                    key={plan.id + plan.version}
                    plan={plan}
                    base={base}
                    integrations={integrations}
                    onQueued={load}
                  />
                )}
              {["paused", "active", "completed", "attention"].includes(
                plan.state
              ) && (
                <>
                  <div className="actions">
                    {editable &&
                      ["active", "paused", "attention"].includes(
                        plan.state
                      ) && (
                        <button
                          className="secondary"
                          onClick={() =>
                            void action.run(() => reviewAction(plan, "pause"))
                          }
                        >
                          {t("Pausar campanha")}
                        </button>
                      )}
                    {editable &&
                      selectedDestinations.length > 0 &&
                      destinationChoices
                        .filter(d => selectedDestinations.includes(d.id))
                        .every(d => d.configuration === "paused") && (
                        <button
                          onClick={() =>
                            void action.run(() => reviewAction(plan, "resume"))
                          }
                        >
                          {t("Revisar ativação")}
                        </button>
                      )}
                  </div>
                  {editable &&
                    ["paused", "active", "attention"].includes(plan.state) && (
                      <form
                        className="inline-form"
                        onSubmit={e => {
                          const f = data(e);
                          void action.run(() =>
                            reviewAction(
                              plan,
                              "change_budget",
                              minorUnits(value(f, "amount"))
                            )
                          );
                        }}
                      >
                        <Field
                          label={t(
                            "Novo orçamento diário dos destinos selecionados"
                          )}
                          hint={t(
                            "A alteração respeita os limites e o intervalo configurados."
                          )}
                        >
                          <input
                            name="amount"
                            required
                            inputMode="decimal"
                            placeholder="60,00"
                          />
                        </Field>
                        <button className="secondary">
                          {t("Revisar orçamento")}
                        </button>
                      </form>
                    )}
                  <button
                    className="quiet"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(async () => {
                        await api<"RemoteCampaignList">(
                          base + "/plans/" + plan.id + "/refresh",
                          "POST",
                          {}
                        );
                        await load();
                      })
                    }
                  >
                    {t("Atualizar estado na plataforma")}
                  </button>
                  <DecisionPanel
                    plan={plan}
                    base={base}
                    integrations={models}
                    editable={editable}
                    onChange={load}
                  />
                  <Reports
                    plan={plan}
                    base={base}
                    editable={editable}
                    onSync={(from, to) =>
                      reviewAction(plan, "sync_metrics", null, from, to)
                    }
                  />
                </>
              )}
              {editable &&
                ["draft", "review", "failed", "paused", "completed"].includes(
                  plan.state
                ) && (
                  <button className="quiet" onClick={() => setArchive(plan)}>
                    {t("Arquivar campanha")}
                  </button>
                )}
              {editable && (
                <button
                  className="quiet"
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(async () => {
                      const copy = await api<"Plan">(
                        base + "/plans/" + plan.id + "/duplicate",
                        "POST",
                        {
                          name:
                            plan.blueprint.name.slice(0, 90) + t(" (cópia)"),
                        }
                      );
                      await load();
                      setSelected(copy.id);
                      setEditing(copy);
                    })
                  }
                >
                  {t("Duplicar como rascunho")}
                </button>
              )}
              <h3>{t("Execuções desta campanha")}</h3>
              {jobs
                .filter(j => j.planId === plan.id)
                .map(j => (
                  <details key={j.id} className="job">
                    <summary>
                      {t(jobState[j.state])} ·{" "}
                      {
                        {
                          publish: t("Publicar pausada"),
                          pause: t("Pausar"),
                          resume: "Ativar",
                          change_budget: t("Alterar orçamento"),
                          sync_metrics: t("Sincronizar métricas"),
                          decision: "Analisar",
                        }[j.operation]
                      }
                    </summary>
                    {j.code && (
                      <p className="notice danger">
                        {j.code === "REMOTE_OUTCOME_UNKNOWN"
                          ? t(
                              "A plataforma não confirmou o resultado. Evite repetir a publicação; confira a conta do provedor."
                            )
                          : userMessage(j.code)}
                      </p>
                    )}
                    {editable && j.state === "queued" && j.attempts === 0 && (
                      <button
                        className="secondary"
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            await api<"MarketingJob">(
                              base + "/jobs/" + j.id + "/cancel",
                              "POST"
                            );
                            await load();
                          })
                        }
                      >
                        {t("Cancelar antes do envio")}
                      </button>
                    )}
                    {j.state === "uncertain" && (
                      <p>
                        {t(
                          "Cancelar não desfaz uma ação enviada. A reserva é mantida até confirmação suficiente."
                        )}
                      </p>
                    )}
                    <ol>
                      {j.steps.map(step => (
                        <li key={step.key}>
                          {step.label} ·{" "}
                          {
                            {
                              pending: t("Pendente"),
                              sending: "Enviada",
                              complete: t("Confirmada"),
                              failed: t("Falhou"),
                              uncertain: t("Sem confirmação"),
                            }[step.state]
                          }
                        </li>
                      ))}
                    </ol>
                    <small>
                      {t("Referência: ")}
                      {j.id}
                    </small>
                  </details>
                ))}
            </>
          ) : (
            <Empty title={t("Seu próximo resultado começa aqui")}>
              {t(
                "Crie uma campanha ou selecione um plano para revisar os grupos, anúncios e aprovações."
              )}
            </Empty>
          )}
        </div>
      </div>
      {editing && (
        <PlanEditor
          plan={editing === "new" ? undefined : editing}
          base={base}
          onClose={() => setEditing(undefined)}
          onSaved={async p => {
            setEditing(undefined);
            await load();
            setSelected(p.id);
          }}
        />
      )}
      {approval && (
        <Modal
          title={t("Confirmar ação na plataforma")}
          onClose={() => setApproval(undefined)}
        >
          <p>{approval.review.summary}</p>
          <p className="muted">
            {t("Esta aprovação vale para a versão ")}
            {approval.plan.version} {t(" da campanha e expira em")}{" "}
            {new Date(approval.review.expiresAt).toLocaleTimeString(
              getLocale()
            )}
            .
          </p>
          <form
            onSubmit={e => {
              e.preventDefault();
              void action.run(async () => {
                await api<"MarketingJob">(
                  base + "/plans/" + approval.plan.id + "/actions",
                  "POST",
                  {
                    approvalId: approval.review.approvalId,
                    confirmation: approval.review.confirmation,
                    version: approval.plan.version,
                  }
                );
                setApproval(undefined);
                await load();
              });
            }}
          >
            <label className="check">
              <input type="checkbox" required />{" "}
              {t(" Revisei a ação e autorizo sua execução na minha conta.")}
            </label>
            <Feedback action={action} />
            <button disabled={action.busy}>{t("Confirmar e executar")}</button>
          </form>
        </Modal>
      )}
      {archive && (
        <Modal
          title={t("Arquivar campanha neste computador")}
          onClose={() => setArchive(undefined)}
        >
          <p>
            {t(
              "A campanha sairá da lista de trabalho. Arquivar no GAIA mantém os recursos da plataforma e não cancela gastos fora do aplicativo. Para campanhas publicadas, pause e atualize o estado antes de arquivar."
            )}
          </p>
          <button
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api<"Plan">(
                  base + "/plans/" + archive.id + "/archive",
                  "POST",
                  { version: archive.version }
                );
                setArchive(undefined);
                setSelected(undefined);
                await load();
              })
            }
          >
            {t("Confirmar arquivamento")}
          </button>
          <Feedback action={action} />
        </Modal>
      )}
      {showPolicy && (
        <Modal
          title={t("Limites e segurança")}
          onClose={() => setShowPolicy(false)}
        >
          <PolicyPanel workspace={workspace} />
        </Modal>
      )}
    </section>
  );
}
function PlanEditor({
  plan,
  base,
  onClose,
  onSaved,
}: {
  plan?: Plan;
  base: string;
  onClose: () => void;
  onSaved: (p: Plan) => Promise<void>;
}) {
  const [blueprint, setBlueprint] = useState<Blueprint>(() =>
      structuredClone(plan?.blueprint ?? initialBlueprint())
    ),
    [assets, setAssets] = useState<Schemas["MediaAsset"][]>([]);
  const action = useAction();
  useEffect(() => {
    void action.run(async () =>
      setAssets((await api<"MediaList">(base + "/media")).items)
    );
  }, [base]);
  function patch(update: (b: Blueprint) => void) {
    setBlueprint(old => {
      const next = structuredClone(old);
      update(next);
      return next;
    });
  }
  const groupTemplate = (provider: "meta" | "google_ads" = "google_ads") => {
    const group = structuredClone(initialBlueprint().platforms[0]!.groups[0]!);
    if (provider === "meta") {
      group.ads[0]!.headlines = [""];
      group.ads[0]!.descriptions = [""];
    }
    return group;
  };
  return (
    <Modal
      title={plan ? t("Editar campanha") : t("Nova campanha")}
      onClose={onClose}
    >
      <form
        onSubmit={e => {
          e.preventDefault();
          void action.run(async () => {
            const p = await api<"Plan">(
              base + "/plans" + (plan ? "/" + plan.id : ""),
              plan ? "PUT" : "POST",
              { blueprint, ...(plan ? { version: plan.version } : {}) }
            );
            await onSaved(p);
          });
        }}
      >
        <fieldset disabled={action.busy}>
          <div className="two">
            <Field label={t("Nome da campanha")}>
              <input
                required
                maxLength={100}
                value={blueprint.name}
                onChange={e =>
                  patch(b => {
                    b.name = e.target.value;
                  })
                }
              />
            </Field>
            <Field label={t("Objetivo")}>
              <select
                value={blueprint.goal}
                onChange={e =>
                  patch(b => {
                    b.goal = e.target.value as Blueprint["goal"];
                  })
                }
              >
                <option value="traffic">{t("Visitas ao site")}</option>
                <option value="sales">{t("Vendas no site")}</option>
                <option value="leads">{t("Cadastros no site")}</option>
                <option value="awareness">{t("Reconhecimento")}</option>
              </select>
            </Field>
          </div>
          <Field
            label={t("Página de destino")}
            hint={t(
              "Endereço público HTTPS da página que receberá os visitantes."
            )}
          >
            <input
              type="url"
              required
              value={blueprint.landingUrl}
              onChange={e =>
                patch(b => {
                  b.landingUrl = e.target.value;
                })
              }
            />
          </Field>
          <div className="three">
            <Field label={t("Moeda")}>
              <select
                value={blueprint.currency}
                onChange={e =>
                  patch(b => {
                    b.currency = e.target.value as Blueprint["currency"];
                  })
                }
              >
                <option>{t("BRL")}</option>
                <option>{t("USD")}</option>
                <option>{t("EUR")}</option>
              </select>
            </Field>
            <Field label={t("Início")}>
              <input
                type="date"
                required
                value={blueprint.startsOn}
                onChange={e =>
                  patch(b => {
                    b.startsOn = e.target.value;
                  })
                }
              />
            </Field>
            <Field label="Fim">
              <input
                type="date"
                required
                min={blueprint.startsOn}
                value={blueprint.endsOn}
                onChange={e =>
                  patch(b => {
                    b.endsOn = e.target.value;
                  })
                }
              />
            </Field>
          </div>
          <Field label={t("Resumo do plano")}>
            <textarea
              required
              maxLength={4000}
              value={blueprint.summary}
              onChange={e =>
                patch(b => {
                  b.summary = e.target.value;
                })
              }
            />
          </Field>
          <Field
            label={t("Categoria do anúncio")}
            hint={t(
              "Campanhas reguladas precisam de revisão específica antes da publicação."
            )}
          >
            <select
              value={blueprint.specialCategory}
              onChange={e =>
                patch(b => {
                  b.specialCategory = e.target
                    .value as Blueprint["specialCategory"];
                })
              }
            >
              <option value="NONE">{t("Produtos ou serviços em geral")}</option>
              <option value="SPECIAL">
                {t("Categoria regulada / especial")}
              </option>
            </select>
          </Field>
          <div className="actions">
            {(["meta", "google_ads"] as const).map(provider => (
              <label className="check" key={provider}>
                <input
                  type="checkbox"
                  checked={blueprint.platforms.some(
                    p => p.provider === provider
                  )}
                  onChange={e =>
                    patch(b => {
                      if (e.target.checked)
                        b.platforms.push({
                          provider,
                          dailyBudgetMinor: "5000",
                          groups: [groupTemplate(provider)],
                        });
                      else
                        b.platforms = b.platforms.filter(
                          p => p.provider !== provider
                        );
                    })
                  }
                />
                {providerName(provider)}
              </label>
            ))}
          </div>
          {blueprint.platforms.map((p, pi) => (
            <section className="editor-platform" key={p.provider}>
              <h3>{providerName(p.provider)}</h3>
              <BudgetField
                label={t("Orçamento diário em ") + blueprint.currency}
                hint={t("Compartilhado entre os grupos desta plataforma.")}
                amount={p.dailyBudgetMinor}
                onChange={v =>
                  patch(b => {
                    b.platforms[pi]!.dailyBudgetMinor = v;
                  })
                }
              />
              {p.groups.map((g, gi) => (
                <article className="editor-group" key={gi}>
                  <div className="section-line">
                    <h3>
                      {t("Grupo ")}
                      {gi + 1}
                    </h3>
                    {p.groups.length > 1 && (
                      <button
                        className="quiet"
                        type="button"
                        onClick={() =>
                          patch(b => {
                            b.platforms[pi]!.groups.splice(gi, 1);
                          })
                        }
                      >
                        {t("Remover grupo")}
                      </button>
                    )}
                  </div>
                  <Field label={t("Nome do grupo")}>
                    <input
                      required
                      maxLength={100}
                      value={g.name}
                      onChange={e =>
                        patch(b => {
                          b.platforms[pi]!.groups[gi]!.name = e.target.value;
                        })
                      }
                    />
                  </Field>
                  <Field
                    label={t("Descrição do público")}
                    hint={t(
                      "Contexto para o planejamento. A segmentação efetiva usa os locais e públicos verificados na publicação."
                    )}
                  >
                    <textarea
                      required
                      maxLength={2000}
                      value={g.audience}
                      onChange={e =>
                        patch(b => {
                          b.platforms[pi]!.groups[gi]!.audience =
                            e.target.value;
                        })
                      }
                    />
                  </Field>
                  <Field label={t("Países (códigos separados por vírgula)")}>
                    <input
                      required
                      value={g.countryCodes.join(",")}
                      onChange={e =>
                        patch(b => {
                          b.platforms[pi]!.groups[gi]!.countryCodes =
                            e.target.value
                              .toUpperCase()
                              .split(",")
                              .map(x => x.trim());
                        })
                      }
                    />
                  </Field>
                  {p.provider === "meta" && (
                    <Field
                      label={t("Tipo de público Meta")}
                      hint={t(
                        "Para remarketing, selecione um público personalizado real antes de publicar."
                      )}
                    >
                      <select
                        value={g.audienceMode}
                        onChange={e =>
                          patch(b => {
                            b.platforms[pi]!.groups[gi]!.audienceMode = e.target
                              .value as typeof g.audienceMode;
                          })
                        }
                      >
                        <option value="broad">
                          {t("Localização e idade")}
                        </option>
                        <option value="custom">
                          {t("Público personalizado / remarketing")}
                        </option>
                      </select>
                    </Field>
                  )}
                  {p.provider === "meta" ? (
                    <div className="two">
                      <Field label={t("Idade mínima")}>
                        <input
                          type="number"
                          min={18}
                          max={65}
                          required
                          value={g.ageMin}
                          onChange={e =>
                            patch(b => {
                              b.platforms[pi]!.groups[gi]!.ageMin = Number(
                                e.target.value
                              );
                            })
                          }
                        />
                      </Field>
                      <Field label={t("Idade máxima")}>
                        <input
                          type="number"
                          min={g.ageMin}
                          max={65}
                          required
                          value={g.ageMax}
                          onChange={e =>
                            patch(b => {
                              b.platforms[pi]!.groups[gi]!.ageMax = Number(
                                e.target.value
                              );
                            })
                          }
                        />
                      </Field>
                    </div>
                  ) : (
                    <>
                      <BudgetField
                        label={t("CPC máximo em ") + blueprint.currency}
                        amount={g.maxCpcMinor}
                        onChange={v =>
                          patch(b => {
                            b.platforms[pi]!.groups[gi]!.maxCpcMinor = v;
                          })
                        }
                      />
                      <Field
                        label={t("Palavras-chave (uma por linha)")}
                        hint={t(
                          "Correspondência de frase. Detalhes de correspondência de planos gerados pela IA são preservados até você editar esta lista."
                        )}
                      >
                        <textarea
                          required
                          rows={4}
                          value={g.keywords.map(k => k.text).join("\n")}
                          onChange={e =>
                            patch(b => {
                              b.platforms[pi]!.groups[gi]!.keywords =
                                e.target.value
                                  .split("\n")
                                  .map(text => ({ text, match: "PHRASE" }));
                            })
                          }
                        />
                      </Field>
                      <Field label={t("Palavras negativas (uma por linha)")}>
                        <textarea
                          value={g.negativeKeywords.join("\n")}
                          onChange={e =>
                            patch(b => {
                              b.platforms[pi]!.groups[gi]!.negativeKeywords = e
                                .target.value
                                ? e.target.value.split("\n")
                                : [];
                            })
                          }
                        />
                      </Field>
                    </>
                  )}
                  {g.ads.map((ad, ai) => (
                    <div className="editor-ad" key={ai}>
                      <div className="section-line">
                        <h3>
                          {t("Anúncio ")}
                          {ai + 1}
                        </h3>
                        {g.ads.length > 1 && (
                          <button
                            className="quiet"
                            type="button"
                            onClick={() =>
                              patch(b => {
                                b.platforms[pi]!.groups[gi]!.ads.splice(ai, 1);
                              })
                            }
                          >
                            {t("Remover anúncio")}
                          </button>
                        )}
                      </div>
                      <Field label={t("Nome do anúncio")}>
                        <input
                          required
                          maxLength={100}
                          value={ad.name}
                          onChange={e =>
                            patch(b => {
                              b.platforms[pi]!.groups[gi]!.ads[ai]!.name =
                                e.target.value;
                            })
                          }
                        />
                      </Field>
                      <Field
                        label={t("Títulos (um por linha)")}
                        hint={
                          p.provider === "google_ads"
                            ? t("De 3 a 15 títulos, até 30 caracteres cada.")
                            : t(
                                "Até 30 caracteres. O primeiro título será usado no anúncio."
                              )
                        }
                      >
                        <textarea
                          required
                          rows={3}
                          value={ad.headlines.join("\n")}
                          onChange={e =>
                            patch(b => {
                              b.platforms[pi]!.groups[gi]!.ads[ai]!.headlines =
                                e.target.value.split("\n");
                            })
                          }
                        />
                      </Field>
                      <Field
                        label={t("Descrições (uma por linha)")}
                        hint={
                          p.provider === "google_ads"
                            ? t("De 2 a 4 descrições, até 90 caracteres cada.")
                            : t(
                                "Até 90 caracteres. A primeira descrição será usada no anúncio."
                              )
                        }
                      >
                        <textarea
                          required
                          rows={2}
                          value={ad.descriptions.join("\n")}
                          onChange={e =>
                            patch(b => {
                              b.platforms[pi]!.groups[gi]!.ads[
                                ai
                              ]!.descriptions = e.target.value.split("\n");
                            })
                          }
                        />
                      </Field>
                      {p.provider === "meta" && (
                        <>
                          <Field label={t("Texto principal")}>
                            <textarea
                              required
                              maxLength={2000}
                              value={ad.primaryText}
                              onChange={e =>
                                patch(b => {
                                  b.platforms[pi]!.groups[gi]!.ads[
                                    ai
                                  ]!.primaryText = e.target.value;
                                })
                              }
                            />
                          </Field>
                          <Field
                            label={t("Imagem")}
                            hint={t(
                              "Necessária para publicar. Você pode anexar depois de salvar o rascunho."
                            )}
                          >
                            <select
                              value={ad.imageAssetId ?? ""}
                              onChange={e =>
                                patch(b => {
                                  b.platforms[pi]!.groups[gi]!.ads[
                                    ai
                                  ]!.imageAssetId = e.target.value || null;
                                })
                              }
                            >
                              <option value="">
                                {t("Selecione uma imagem enviada")}
                              </option>
                              {assets.map(a => (
                                <option key={a.id} value={a.id}>
                                  {a.name} · {a.width} × {a.height}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <Field label={t("Chamada para ação")}>
                            <select
                              value={ad.callToAction}
                              onChange={e =>
                                patch(b => {
                                  b.platforms[pi]!.groups[gi]!.ads[
                                    ai
                                  ]!.callToAction = e.target
                                    .value as typeof ad.callToAction;
                                })
                              }
                            >
                              <option value="LEARN_MORE">
                                {t("Saiba mais")}
                              </option>
                              <option value="SHOP_NOW">
                                {t("Comprar agora")}
                              </option>
                              <option value="SIGN_UP">
                                {t("Cadastre-se")}
                              </option>
                              <option value="GET_OFFER">
                                {t("Receba a oferta")}
                              </option>
                            </select>
                          </Field>
                        </>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="secondary"
                    disabled={g.ads.length >= 5}
                    onClick={() =>
                      patch(b => {
                        const ad = groupTemplate(p.provider).ads[0]!;
                        ad.name = t("Anúncio ") + (g.ads.length + 1);
                        b.platforms[pi]!.groups[gi]!.ads.push(ad);
                      })
                    }
                  >
                    {t("+ Variação de anúncio")}
                  </button>
                </article>
              ))}
              <button
                className="secondary"
                type="button"
                disabled={p.groups.length >= 5}
                onClick={() =>
                  patch(b => {
                    const group = groupTemplate(p.provider);
                    group.name = t("Grupo ") + (p.groups.length + 1);
                    b.platforms[pi]!.groups.push(group);
                  })
                }
              >
                {t("+ Grupo de anúncios")}
              </button>
            </section>
          ))}
          {blueprint.platforms.some(p => p.provider === "meta") && (
            <Field
              label={t("Enviar imagem PNG ou JPEG")}
              hint={t(
                "Até 5 MB. Use uma imagem autorizada e adequada ao anúncio."
              )}
            >
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void action.run(async () => {
                    if (file.size > 5242880)
                      throw new ApiError(
                        "A imagem precisa ter até 5 MB.",
                        "MEDIA_INVALID"
                      );
                    const r = await fetch("/api/v1" + base + "/media", {
                      method: "POST",
                      headers: {
                        Authorization: "Bearer " + (await currentAccess()),
                        "Content-Type": file.type,
                        "X-File-Name": encodeURIComponent(file.name),
                        "Idempotency-Key": crypto.randomUUID(),
                      },
                      body: file,
                    });
                    const body = await r.json();
                    if (!r.ok)
                      throw new ApiError(userMessage(body.code), body.code);
                    setAssets((await api<"MediaList">(base + "/media")).items);
                  });
                }}
              />
            </Field>
          )}
          <Feedback action={action} />
          <div className="actions">
            <button disabled={action.busy || !blueprint.platforms.length}>
              {t("Salvar plano")}
            </button>
            <button type="button" className="quiet" onClick={onClose}>
              {t("Cancelar")}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
function Delivery({
  plan,
  base,
  integrations,
  onQueued,
}: {
  plan: Plan;
  base: string;
  integrations: Schemas["Integration"][];
  onQueued: () => Promise<void>;
}) {
  const [targets, setTargets] = useState<Target[]>(
      plan.blueprint.platforms.map(p => ({
        provider: p.provider,
        integrationId: "",
        accountId: "",
        pageId: null,
        pixelId: null,
        groups: p.groups.map((_, i) => ({
          groupIndex: i,
          locationIds: [],
          customAudienceIds: [],
        })),
      }))
    ),
    [review, setReview] = useState<Schemas["PublicationReview"]>();
  const action = useAction();
  function update(index: number, target: Target) {
    setReview(undefined);
    setTargets(old => old.map((t, i) => (i === index ? target : t)));
  }
  return (
    <section className="delivery">
      <h3>{t("Prepare a publicação")}</h3>
      <p>
        {t(
          "Selecione recursos consultados na plataforma. O GAIA criará tudo pausado para sua conferência."
        )}
      </p>
      {targets.map((t, i) => (
        <TargetPicker
          key={t.provider}
          target={t}
          platform={plan.blueprint.platforms[i]!}
          base={base}
          integrations={integrations}
          onChange={v => update(i, v)}
        />
      ))}
      <button
        className="secondary"
        disabled={action.busy}
        onClick={() =>
          void action.run(async () =>
            setReview(
              await api<"PublicationReview">(
                base + "/plans/" + plan.id + "/review",
                "POST",
                { version: plan.version, targets }
              )
            )
          )
        }
      >
        {t("Validar e revisar publicação")}
      </button>
      <Feedback action={action} />
      {review && (
        <div className="review">
          <h3>
            {review.ready
              ? t("Plano pronto para aprovação")
              : t("Ajustes necessários")}
          </h3>
          {review.issues.map((issue, i) => (
            <p role="alert" key={i}>
              {issue.message}
            </p>
          ))}
          {review.warnings.map(w => (
            <p key={w}>{w}</p>
          ))}
          {review.ready && (
            <form
              onSubmit={e => {
                e.preventDefault();
                void action.run(async () => {
                  await api<"MarketingJob">(
                    base + "/plans/" + plan.id + "/publish",
                    "POST",
                    {
                      approvalId: review.approvalId,
                      confirmation: review.confirmation,
                      version: plan.version,
                    }
                  );
                  setReview(undefined);
                  await onQueued();
                });
              }}
            >
              <p>
                <strong>
                  {money(review.totalDailyBudgetMinor, review.currency)}{" "}
                  {t(" / dia")}
                </strong>{" "}
                {t("quando as campanhas forem ativadas.")}
              </p>
              <label className="check">
                <input type="checkbox" required />{" "}
                {t(
                  " Revisei anúncios, segmentação, orçamento e contas. Autorizo criar as campanhas pausadas."
                )}
              </label>
              <button disabled={action.busy}>
                {t("Aprovar e criar na plataforma")}
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
function TargetPicker({
  target,
  platform,
  base,
  integrations,
  onChange,
}: {
  target: Target;
  platform: Blueprint["platforms"][number];
  base: string;
  integrations: Schemas["Integration"][];
  onChange: (t: Target) => void;
}) {
  const choices = integrations.filter(
      i => i.provider === target.provider && i.status === "connected"
    ),
    connection = choices.find(i => i.id === target.integrationId),
    action = useAction();
  const [pages, setPages] = useState<Schemas["PlatformResource"][]>([]),
    [pixels, setPixels] = useState<Schemas["PlatformResource"][]>([]),
    [verifiedAccount, setVerifiedAccount] =
      useState<Schemas["PlatformResource"]>();
  async function query(
    kind: Schemas["ResourceQuery"]["kind"],
    text = "",
    countryCode = "BR"
  ) {
    return (
      await api<"ResourceList">(
        base + "/integrations/" + target.integrationId + "/resources",
        "POST",
        { kind, accountId: target.accountId, query: text, countryCode }
      )
    ).items;
  }
  return (
    <fieldset className="target">
      <legend>{providerName(target.provider)}</legend>
      <div className="two">
        <Field label={t("Conexão")}>
          <select
            required
            value={target.integrationId}
            onChange={e =>
              onChange({
                ...target,
                integrationId: e.target.value,
                accountId: "",
                pageId: null,
                pixelId: null,
                groups: target.groups.map(g => ({
                  ...g,
                  locationIds: [],
                  customAudienceIds: [],
                })),
              })
            }
          >
            <option value="">{t("Selecione")}</option>
            {choices.map(c => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("Conta de anúncios")}>
          <select
            required
            value={target.accountId}
            onChange={e => {
              setPages([]);
              setPixels([]);
              onChange({
                ...target,
                accountId: e.target.value,
                pageId: null,
                pixelId: null,
                groups: target.groups.map(g => ({
                  ...g,
                  locationIds: [],
                  customAudienceIds: [],
                })),
              });
            }}
          >
            <option value="">{t("Selecione")}</option>
            {connection?.accounts.map(a => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.id}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <button
        className="quiet"
        type="button"
        disabled={!target.accountId || action.busy}
        onClick={() =>
          void action.run(async () => {
            setVerifiedAccount((await query("account"))[0]);
            if (target.provider === "meta") {
              setPages(await query("page"));
              setPixels(await query("pixel"));
            }
          }, "Conta consultada na plataforma.")
        }
      >
        {t("Consultar conta e recursos")}
      </button>
      <Feedback action={action} />
      {verifiedAccount && (
        <p className="notice">
          {verifiedAccount.usable
            ? t("Conta disponível para verificação de publicação.")
            : t(
                "A plataforma informou que esta conta não está disponível para publicar."
              )}{" "}
          {t("Moeda: ")}
          {verifiedAccount.currency ?? t("não informada")}{" "}
          {t(" · Fuso das datas:")}{" "}
          {verifiedAccount.timeZone ?? t("não informado")}.
        </p>
      )}
      {target.provider === "meta" && (
        <div className="two">
          <Field label={t("Página do Facebook")}>
            <select
              required
              value={target.pageId ?? ""}
              onChange={e =>
                onChange({ ...target, pageId: e.target.value || null })
              }
            >
              <option value="">
                {t("Selecione após consultar os recursos")}
              </option>
              {pages.map(p => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("Pixel (vendas e cadastros)")}>
            <select
              value={target.pixelId ?? ""}
              onChange={e =>
                onChange({ ...target, pixelId: e.target.value || null })
              }
            >
              <option value="">{t("Selecione quando necessário")}</option>
              {pixels.map(p => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      {target.groups.map((g, index) => (
        <GeoPicker
          key={target.integrationId + target.accountId + index}
          name={platform.groups[index]!.name}
          countries={platform.groups[index]!.countryCodes}
          google={target.provider === "google_ads"}
          selected={g.locationIds}
          query={query}
          disabled={!target.accountId}
          onChange={ids =>
            onChange({
              ...target,
              groups: target.groups.map((old, i) =>
                i === index ? { ...old, locationIds: ids } : old
              ),
            })
          }
        />
      ))}
      {target.provider === "meta" &&
        target.groups.map((g, index) => (
          <AudiencePicker
            key={target.integrationId + target.accountId + index}
            name={platform.groups[index]!.name}
            required={platform.groups[index]!.audienceMode === "custom"}
            selected={g.customAudienceIds}
            disabled={!target.accountId}
            query={() => query("audience")}
            onChange={ids =>
              onChange({
                ...target,
                groups: target.groups.map((old, i) =>
                  i === index ? { ...old, customAudienceIds: ids } : old
                ),
              })
            }
          />
        ))}
      {target.provider === "google_ads" && (
        <p className="muted">
          {t(
            "A localização no Google Ads pertence à campanha: selecione os mesmos locais em todos os grupos."
          )}
        </p>
      )}
    </fieldset>
  );
}
function GeoPicker({
  name,
  countries,
  google,
  selected,
  query,
  disabled,
  onChange,
}: {
  name: string;
  countries: string[];
  google: boolean;
  selected: string[];
  query: (
    kind: Schemas["ResourceQuery"]["kind"],
    text?: string,
    country?: string
  ) => Promise<Schemas["PlatformResource"][]>;
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const [text, setText] = useState(""),
    [country, setCountry] = useState(countries[0] ?? "BR"),
    [items, setItems] = useState<Schemas["PlatformResource"][]>([]);
  const action = useAction();
  return (
    <div className="geo-picker">
      <h4>
        {t("Locais de ")}
        {name}
      </h4>
      <div className="inline-form">
        <Field label={t("País da busca")}>
          <select value={country} onChange={e => setCountry(e.target.value)}>
            {countries.map(c => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label={t("Buscar país, estado ou cidade")}>
          <input
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={t("Ex.: Brasil, São Paulo")}
          />
        </Field>
        <button
          type="button"
          className="secondary"
          disabled={disabled || action.busy || !text.trim()}
          onClick={() =>
            void action.run(async () => {
              const found = await query("location", text, country);
              setItems(old => [
                ...old.filter(
                  i =>
                    selected.includes(i.id) && !found.some(f => f.id === i.id)
                ),
                ...found,
              ]);
            })
          }
        >
          {t("Buscar")}
        </button>
      </div>
      <Feedback action={action} />
      {items.map(item => (
        <label className="check" key={item.id}>
          <input
            type="checkbox"
            checked={selected.includes(item.id)}
            onChange={e =>
              onChange(
                e.target.checked
                  ? [...selected, item.id]
                  : selected.filter(id => id !== item.id)
              )
            }
          />
          {item.label} · {item.resourceType}
        </label>
      ))}
      <small>
        {selected.length} {t(" local(is) selecionado(s).")}{" "}
        {!google && t("Sem seleção, os países do plano serão usados.")}
      </small>
    </div>
  );
}
function Reports({
  plan,
  base,
  editable,
  onSync,
}: {
  plan: Plan;
  base: string;
  editable: boolean;
  onSync: (from: string, to: string) => Promise<void>;
}) {
  const [from, setFrom] = useState(plan.blueprint.startsOn),
    [to, setTo] = useState(new Date().toISOString().slice(0, 10)),
    [provider, setProvider] = useState(""),
    [report, setReport] = useState<Schemas["MetricsReport"]>(),
    [comparison, setComparison] = useState<Schemas["MetricsComparison"]>();
  const action = useAction();
  async function load() {
    setReport(
      await api<"MetricsReport">(
        base +
          "/plans/" +
          plan.id +
          "/metrics?" +
          new URLSearchParams({ from, to, ...(provider ? { provider } : {}) })
      )
    );
  }
  useEffect(() => {
    setReport(undefined);
    setComparison(undefined);
  }, [plan.id, from, to, provider]);
  const microMoney = (v: string | null) =>
    v === null
      ? t("Não informado")
      : new Intl.NumberFormat(getLocale(), {
          style: "currency",
          currency: plan.blueprint.currency,
        }).format(Number(v) / 1e6);
  return (
    <section className="reports">
      <h3>{t("Resultados da plataforma")}</h3>
      <div className="inline-form">
        <Field label={t("Plataforma do relatório")}>
          <select value={provider} onChange={e => setProvider(e.target.value)}>
            <option value="">{t("Todas as plataformas")}</option>
            {plan.blueprint.platforms.map(p => (
              <option key={p.provider} value={p.provider}>
                {providerName(p.provider)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("De")}>
          <input
            type="date"
            value={from}
            onChange={e => setFrom(e.target.value)}
          />
        </Field>
        <Field label={t("Até")}>
          <input
            type="date"
            value={to}
            min={from}
            onChange={e => setTo(e.target.value)}
          />
        </Field>
        <button
          className="secondary"
          disabled={action.busy}
          onClick={() => void action.run(load)}
        >
          {t("Consultar relatório local")}
        </button>
        {editable && (
          <button
            className="secondary"
            disabled={action.busy}
            onClick={() => void action.run(() => onSync(from, to))}
          >
            {t("Sincronizar com a plataforma")}
          </button>
        )}
      </div>
      <button
        className="quiet"
        disabled={action.busy}
        onClick={() =>
          void action.run(async () =>
            setComparison(
              await api<"MetricsComparison">(
                base +
                  "/plans/" +
                  plan.id +
                  "/comparison?" +
                  new URLSearchParams({
                    from,
                    to,
                    ...(provider ? { provider } : {}),
                  })
              )
            )
          )
        }
      >
        {t("Comparar com período anterior")}
      </button>
      <Feedback action={action} />
      {comparison && (
        <div className="notice">
          <h3>
            {t("Comparação com ")}
            {comparison.previous.from} → {comparison.previous.to}
          </h3>
          {comparison.complete ? (
            <>
              <p>
                {t("Investimento:")}{" "}
                {comparison.costPercent === null
                  ? t("sem base para variação percentual")
                  : comparison.costPercent.toFixed(1) + "%"}{" "}
                {t("· Cliques:")}{" "}
                {comparison.clicksPercent === null
                  ? t("sem base para variação percentual")
                  : comparison.clicksPercent.toFixed(1) + "%"}{" "}
                {t("· CTR:")}{" "}
                {comparison.ctrPoints === null
                  ? "sem base"
                  : comparison.ctrPoints.toFixed(2) + " pontos percentuais"}
              </p>
              {comparison.observations.map(o => (
                <p key={o}>{o}</p>
              ))}
            </>
          ) : (
            <p>
              {t(
                "Sincronize os dois intervalos completos para comparar os resultados. A comparação usa períodos com o mesmo número de dias."
              )}
            </p>
          )}
        </div>
      )}
      {report?.conversionComparability === "not_comparable" && (
        <p className="notice">
          {t(
            "Conversões, receita, CPA e ROAS entre plataformas não são comparáveis sem definições equivalentes. Consulte cada plataforma separadamente. O contexto histórico de conta, fuso e atribuição não foi registrado."
          )}
        </p>
      )}
      {report && (
        <>
          {!report.complete && (
            <p className="notice">
              {t(
                "Este intervalo ainda não foi sincronizado por completo. Sincronize para consultar os dados atualizados da plataforma."
              )}
            </p>
          )}
          {report.lastCollectedAt ? (
            <>
              <div className="metric-strip">
                <div>
                  <small>{t("Impressões")}</small>
                  <strong>
                    {Number(report.totalImpressions).toLocaleString(
                      getLocale()
                    )}
                  </strong>
                </div>
                <div>
                  <small>{t("Cliques")}</small>
                  <strong>
                    {Number(report.totalClicks).toLocaleString(getLocale())}
                  </strong>
                </div>
                <div>
                  <small>{t("Investimento")}</small>
                  <strong>{microMoney(report.totalCostMicros)}</strong>
                </div>
                <div>
                  <small>{t("CTR")}</small>
                  <strong>
                    {report.ctr === null ? "—" : report.ctr.toFixed(2) + "%"}
                  </strong>
                </div>
              </div>
              <div className="metric-strip">
                <div>
                  <small>{t("CPC")}</small>
                  <strong>{microMoney(report.cpcMicros)}</strong>
                </div>
                <div>
                  <small>{t("Conversões atribuídas")}</small>
                  <strong>
                    {report.totalConversions === null
                      ? t("Não informado")
                      : Number(report.totalConversions).toLocaleString(
                          getLocale()
                        )}
                  </strong>
                </div>
                <div>
                  <small>{t("Valor de conversão")}</small>
                  <strong>{microMoney(report.totalRevenueMicros)}</strong>
                </div>
                <div>
                  <small>{t("ROAS")}</small>
                  <strong>
                    {report.roas === null ? "—" : report.roas.toFixed(2) + "×"}
                  </strong>
                </div>
              </div>
              <p className="muted">
                {t("Última coleta:")}{" "}
                {new Date(report.lastCollectedAt).toLocaleString(getLocale())}
                {t(
                  ". Conversões e valores seguem a atribuição de cada plataforma e podem se sobrepor."
                )}
              </p>
              <div className="table-scroll">
                <table>
                  <caption>{t("Dados diários coletados")}</caption>
                  <thead>
                    <tr>
                      <th>{t("Data")}</th>
                      <th>{t("Plataforma")}</th>
                      <th>{t("Impressões")}</th>
                      <th>{t("Cliques")}</th>
                      <th>{t("Custo")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.days.map(d => (
                      <tr key={d.date + d.provider}>
                        <td>{d.date}</td>
                        <td>{providerName(d.provider)}</td>
                        <td>{d.impressions}</td>
                        <td>{d.clicks}</td>
                        <td>{microMoney(d.costMicros)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="secondary"
                onClick={() =>
                  void action.run(async () => {
                    const r = await fetch(
                      "/api/v1" +
                        base +
                        "/plans/" +
                        plan.id +
                        "/metrics.csv?" +
                        new URLSearchParams({
                          from,
                          to,
                          ...(provider ? { provider } : {}),
                        }),
                      {
                        headers: {
                          Authorization: "Bearer " + (await currentAccess()),
                        },
                      }
                    );
                    if (!r.ok)
                      throw new ApiError(
                        "Não foi possível exportar.",
                        "REQUEST_FAILED"
                      );
                    const url = URL.createObjectURL(await r.blob()),
                      a = document.createElement("a");
                    a.href = url;
                    a.download = "gaia-metricas.csv";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  })
                }
              >
                {t("Exportar CSV")}
              </button>
            </>
          ) : (
            <p className="muted">
              {report.complete
                ? t(
                    "A plataforma retornou uma consulta sem registros para o período."
                  )
                : t("Nenhuma coleta disponível para o período.")}
            </p>
          )}
        </>
      )}
    </section>
  );
}
function PolicyPanel({ workspace }: { workspace: Schemas["Workspace"] }) {
  const [policy, setPolicy] = useState<Schemas["PolicySettings"]>(),
    [integrations, setIntegrations] = useState<Schemas["Integration"][]>([]);
  const action = useAction(),
    base = "/workspaces/" + workspace.id + "/policies",
    owner = workspace.role === "owner";
  useEffect(() => {
    void action.run(async () => {
      setPolicy(await api<"PolicySettings">(base));
      setIntegrations(
        (
          await api<"IntegrationList">(
            "/workspaces/" + workspace.id + "/integrations"
          )
        ).items
      );
    });
  }, [base]);
  if (!policy) return <Feedback action={action} />;
  function patch<K extends keyof Schemas["PolicySettings"]>(
    key: K,
    v: Schemas["PolicySettings"][K]
  ) {
    setPolicy(p => (p ? { ...p, [key]: v } : p));
  }
  return (
    <>
      <p>
        {t(
          "Os limites de orçamento configurado são verificados no servidor em cada etapa. O gasto efetivo segue as regras de cobrança e entrega da plataforma. Pausar continua permitido com a parada de novas ações ativa."
        )}
      </p>
      <Feedback action={action} />
      <p className={"notice " + (policy.globalKillSwitch ? "danger" : "")}>
        {t("Parada global:")}{" "}
        {policy.globalKillSwitch
          ? t("ativa · novas ações bloqueadas")
          : "desativada"}
      </p>
      <form
        onSubmit={e => {
          e.preventDefault();
          void action.run(async () => {
            const { globalKillSwitch, canManageGlobal, ...body } = policy;
            void globalKillSwitch;
            void canManageGlobal;
            setPolicy(await api<"PolicySettings">(base, "PUT", body));
          }, "Limites atualizados. Aprovações anteriores foram invalidadas.");
        }}
      >
        <fieldset disabled={!owner || action.busy}>
          <label className="check">
            <input
              type="checkbox"
              checked={policy.killSwitch}
              onChange={e => patch("killSwitch", e.target.checked)}
            />
            {t(
              "Bloquear novas publicações, ativações e alterações de orçamento neste espaço"
            )}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={policy.metricsSyncEnabled || policy.autonomy === "L2"}
              disabled={policy.autonomy === "L2"}
              onChange={e => patch("metricsSyncEnabled", e.target.checked)}
            />
            {t(
              "Sincronizar métricas periodicamente enquanto o GAIA estiver aberto. A coleta não ativa anúncios nem consulta a IA em L0/L1."
            )}
          </label>
          <Field label={t("Intervalo de coleta de métricas (minutos)")}>
            <input
              type="number"
              min={15}
              max={1440}
              value={policy.syncIntervalMinutes}
              onChange={e =>
                patch("syncIntervalMinutes", Number(e.target.value))
              }
            />
          </Field>
          <Field label="Autonomia">
            <select
              value={policy.autonomy}
              onChange={e =>
                patch("autonomy", e.target.value as typeof policy.autonomy)
              }
            >
              <option value="L0">{t("L0 · Somente recomendações")}</option>
              <option value="L1">
                {t("L1 · Execução mediante aprovação")}
              </option>
              <option value="L2">
                {t("L2 · Ações automáticas dentro dos limites")}
              </option>
            </select>
          </Field>
          {policy.autonomy === "L2" && (
            <>
              <p className="notice">
                {t(
                  "Ao salvar L2, você autoriza sincronizar métricas e consultar a IA no intervalo abaixo, enquanto o aplicativo estiver aberto. Chamadas podem ser cobradas pelo provedor. Somente ações selecionadas e aprovadas pelas regras poderão executar sem nova confirmação."
                )}
              </p>
              <Field label={t("Gemini para análises automáticas")}>
                <select
                  required
                  value={policy.automaticAiIntegrationId ?? ""}
                  onChange={e =>
                    patch("automaticAiIntegrationId", e.target.value || null)
                  }
                >
                  <option value="">
                    {t("Selecione uma conexão verificada")}
                  </option>
                  {integrations
                    .filter(
                      i =>
                        isAiProvider(i.provider) &&
                        i.status === "connected" &&
                        i.settings.model
                    )
                    .map(i => (
                      <option key={i.id} value={i.id}>
                        {i.label}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={t("Intervalo de sincronização (minutos)")}>
                <input
                  type="number"
                  min={15}
                  max={1440}
                  value={policy.syncIntervalMinutes}
                  onChange={e =>
                    patch("syncIntervalMinutes", Number(e.target.value))
                  }
                />
              </Field>
              {(["pause", "resume", "change_budget"] as const).map(action => (
                <label key={action} className="check">
                  <input
                    type="checkbox"
                    checked={policy.automaticActions.includes(action)}
                    onChange={e =>
                      patch(
                        "automaticActions",
                        e.target.checked
                          ? [...policy.automaticActions, action]
                          : policy.automaticActions.filter(a => a !== action)
                      )
                    }
                  />
                  {
                    {
                      pause: t("Permitir pausa automática"),
                      resume: t(
                        "Permitir ativação automática (pode iniciar cobrança)"
                      ),
                      change_budget: t(
                        "Permitir ajuste automático de orçamento"
                      ),
                    }[action]
                  }
                </label>
              ))}
            </>
          )}
          <h3>{t("Limites por conta de anúncios")}</h3>
          <p>
            {t(
              "Sem limite explícito para plataforma, conta e moeda, novas publicações, ativações e alterações de orçamento são bloqueadas. Reservas pendentes e resultados incertos continuam consumindo o limite."
            )}
          </p>
          {(policy.accountDailyCaps ?? []).map((cap, index) => {
            const updateCap = (values: Partial<Schemas["AccountDailyCap"]>) =>
              patch(
                "accountDailyCaps",
                (policy.accountDailyCaps ?? []).map((c, i) =>
                  i === index ? { ...c, ...values } : c
                )
              );
            return (
              <div className="panel" key={index}>
                <Field label={t("Plataforma do limite ") + (index + 1)}>
                  <select
                    value={cap.provider}
                    onChange={e =>
                      updateCap({
                        provider: e.target
                          .value as Schemas["AccountDailyCap"]["provider"],
                      })
                    }
                  >
                    <option value="google_ads">{t("Google Ads")}</option>
                    <option value="meta">{t("Meta Ads")}</option>
                    {Object.entries(adConnectionNames).map(([id, label]) => (
                      <option value={id} key={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label={t("Conta do limite ") + (index + 1)}
                  hint={t(
                    "Use o ID exato da conta verificada em Conexões. Google: somente dígitos; Meta: act_ seguido de dígitos. Nas demais plataformas, preserve o identificador retornado."
                  )}
                >
                  <input
                    value={cap.accountId}
                    onChange={e => updateCap({ accountId: e.target.value })}
                  />
                </Field>
                <Field label={t("Moeda do limite ") + (index + 1)}>
                  <select
                    value={cap.currency}
                    onChange={e =>
                      updateCap({
                        currency: e.target
                          .value as Schemas["AccountDailyCap"]["currency"],
                      })
                    }
                  >
                    {[t("BRL"), t("USD"), t("EUR")].map(c => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <BudgetField
                  label={t("Limite diário da conta em ") + cap.currency}
                  amount={cap.dailyCapMinor}
                  onChange={v => updateCap({ dailyCapMinor: v })}
                />
                <button
                  type="button"
                  className="quiet"
                  onClick={() =>
                    patch(
                      "accountDailyCaps",
                      (policy.accountDailyCaps ?? []).filter(
                        (_, i) => i !== index
                      )
                    )
                  }
                >
                  {t("Remover limite da conta")}
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="secondary"
            onClick={() =>
              patch("accountDailyCaps", [
                ...(policy.accountDailyCaps ?? []),
                {
                  provider: "google_ads",
                  accountId: "",
                  currency: policy.currency,
                  dailyCapMinor: "0",
                },
              ])
            }
          >
            {t("Adicionar limite por conta")}
          </button>
          <div className="two">
            <BudgetField
              label={t("Limite diário do espaço em ") + policy.currency}
              amount={policy.workspaceDailyCapMinor}
              onChange={v => patch("workspaceDailyCapMinor", v)}
            />
            <BudgetField
              label={t("Limite diário por campanha em ") + policy.currency}
              amount={policy.campaignDailyCapMinor}
              onChange={v => patch("campaignDailyCapMinor", v)}
            />
          </div>
          <div className="two">
            <Field label={t("Moeda dos limites")}>
              <select
                value={policy.currency}
                onChange={e =>
                  patch("currency", e.target.value as typeof policy.currency)
                }
              >
                <option>{t("BRL")}</option>
                <option>{t("USD")}</option>
                <option>{t("EUR")}</option>
              </select>
            </Field>
            <Field label={t("Fuso horário")}>
              <input
                required
                value={policy.timeZone}
                onChange={e => patch("timeZone", e.target.value)}
              />
            </Field>
          </div>
          <div className="two">
            <Field label={t("Variação máxima de orçamento (%)")}>
              <input
                type="number"
                min={0}
                max={20}
                required
                value={policy.maxBudgetChangePercent}
                onChange={e =>
                  patch("maxBudgetChangePercent", Number(e.target.value))
                }
              />
            </Field>
            <Field label={t("Intervalo entre alterações (horas)")}>
              <input
                type="number"
                min={24}
                max={168}
                required
                value={policy.cooldownHours}
                onChange={e => patch("cooldownHours", Number(e.target.value))}
              />
            </Field>
          </div>
          <Field label={t("Máximo de chamadas de IA por dia (todo o espaço)")}>
            <input
              type="number"
              min={1}
              max={50}
              value={policy.aiDailyLimit}
              onChange={e => patch("aiDailyLimit", Number(e.target.value))}
            />
          </Field>
          {owner && <button>{t("Salvar limites")}</button>}
        </fieldset>
      </form>
      {owner && policy.canManageGlobal && (
        <form
          onSubmit={e => {
            const f = data(e);
            void action.run(async () =>
              setPolicy(
                await api<"PolicySettings">(base + "/global-switch", "POST", {
                  enabled: !policy.globalKillSwitch,
                  password: value(f, "password"),
                })
              )
            );
          }}
        >
          <h3>{t("Parada global desta instalação")}</h3>
          <Field label={t("Confirme sua senha")}>
            <input
              type="password"
              autoComplete="current-password"
              name="password"
              required
            />
          </Field>
          <button className="secondary" disabled={action.busy}>
            {policy.globalKillSwitch
              ? t("Desativar parada global")
              : t("Ativar parada global")}
          </button>
        </form>
      )}
    </>
  );
}
function DecisionPanel({
  plan,
  base,
  integrations,
  editable,
  onChange,
}: {
  plan: Plan;
  base: string;
  integrations: Schemas["Integration"][];
  editable: boolean;
  onChange: () => Promise<void>;
}) {
  const [items, setItems] = useState<Schemas["Decision"][]>([]),
    [connection, setConnection] = useState(""),
    [review, setReview] = useState<Schemas["Decision"]>();
  const action = useAction();
  async function load() {
    setItems(
      (await api<"DecisionList">(base + "/decisions")).items.filter(
        d => d.campaignId === plan.id
      )
    );
  }
  useEffect(() => {
    void action.run(load);
  }, [plan.id]);
  return (
    <section className="decisions">
      <h3>{t("Análise e recomendações")}</h3>
      <p className="muted">
        {t(
          "O Gemini avalia os últimos sete dias coletados. As regras exigem amostra mínima, métricas completas e recentes e confiança de pelo menos 85%."
        )}
      </p>
      {editable && (
        <form
          className="inline-form"
          onSubmit={e => {
            e.preventDefault();
            void action.run(async () => {
              await api<"Decision">(
                base + "/plans/" + plan.id + "/decisions",
                "POST",
                {
                  integrationId: connection || integrations[0]?.id,
                  version: plan.version,
                }
              );
              await load();
            });
          }}
        >
          <Field label={t("Gemini para análise")}>
            <select
              required
              value={connection || integrations[0]?.id || ""}
              onChange={e => setConnection(e.target.value)}
            >
              <option value="">{t("Selecione uma conexão")}</option>
              {integrations.map(i => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </Field>
          <button
            className="secondary"
            disabled={action.busy || !integrations.length}
          >
            {t("Solicitar recomendação")}
          </button>
        </form>
      )}
      <Feedback action={action} />
      {items.map(d => (
        <article className="ad-preview" key={d.id}>
          <span className="badge">
            {
              {
                proposed: t("Aguardando aprovação"),
                blocked: t("Bloqueada pelas regras"),
                approved: t("Aprovada / na fila"),
                rejected: t("Sem ação"),
                executed: "Executada",
                expired: "Expirada",
              }[d.state]
            }
          </span>
          <strong>
            {
              {
                pause: t("Pausar campanha"),
                resume: t("Ativar campanha"),
                change_budget: t("Alterar orçamento"),
                no_action: t("Manter como está"),
              }[d.action]
            }
          </strong>
          <p>{d.reason}</p>
          {d.dailyBudgetMinor && (
            <p>
              {t("Novo total diário:")}{" "}
              {money(d.dailyBudgetMinor, plan.blueprint.currency)}
            </p>
          )}
          <small>
            {t("Confiança: ")}
            {(d.confidence * 100).toFixed(0)}% · {d.model}
          </small>
          {d.policyReasons.map(reason => (
            <p className="notice" key={reason}>
              {reason}
            </p>
          ))}
          {editable && d.state === "proposed" && (
            <button className="secondary" onClick={() => setReview(d)}>
              {t("Revisar recomendação")}
            </button>
          )}
        </article>
      ))}
      {review && (
        <Modal
          title={t("Aprovar recomendação")}
          onClose={() => setReview(undefined)}
        >
          <p>{review.reason}</p>
          {review.dailyBudgetMinor && (
            <p>
              {t("Novo orçamento diário:")}{" "}
              {money(review.dailyBudgetMinor, plan.blueprint.currency)}
            </p>
          )}
          <form
            onSubmit={e => {
              e.preventDefault();
              void action.run(async () => {
                await api<"Decision">(
                  base + "/decisions/" + review.id,
                  "POST",
                  { version: review.version, approve: true }
                );
                setReview(undefined);
                await load();
                await onChange();
              });
            }}
          >
            <label className="check">
              <input type="checkbox" required />{" "}
              {t(
                " Autorizo esta ação na plataforma, incluindo eventual gasto ao ativar ou alterar orçamento."
              )}
            </label>
            <Feedback action={action} />
            <button disabled={action.busy}>{t("Aprovar e executar")}</button>
            <button
              type="button"
              className="quiet"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await api<"Decision">(
                    base + "/decisions/" + review.id,
                    "POST",
                    { version: review.version, approve: false }
                  );
                  setReview(undefined);
                  await load();
                })
              }
            >
              {t("Recusar")}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}

function BudgetField({
  label,
  hint,
  amount,
  onChange,
}: {
  label: string;
  hint?: string;
  amount: string;
  onChange: (minor: string) => void;
}) {
  const decimal = (n: string) =>
    (BigInt(n) / 100n).toString() +
    decimalSeparator() +
    (BigInt(n) % 100n).toString().padStart(2, "0");
  const [display, setDisplay] = useState(() => decimal(amount)),
    local = useRef(amount);
  useEffect(() => {
    if (amount !== local.current) {
      local.current = amount;
      setDisplay(decimal(amount));
    }
  }, [amount]);
  return (
    <Field
      label={label}
      hint={hint ?? t("Informe o valor, por exemplo 50,00.")}
    >
      <input
        required
        inputMode="decimal"
        pattern="[0-9]{1,10}([.,][0-9]{1,2})?"
        value={display}
        onChange={e => {
          const text = e.target.value;
          setDisplay(text);
          if (/^\d{1,10}([.,]\d{1,2})?$/.test(text)) {
            local.current = minorUnits(text);
            onChange(local.current);
          }
        }}
      />
    </Field>
  );
}

function AudiencePicker({
  name,
  required,
  selected,
  disabled,
  query,
  onChange,
}: {
  name: string;
  required: boolean;
  selected: string[];
  disabled: boolean;
  query: () => Promise<Schemas["PlatformResource"][]>;
  onChange: (ids: string[]) => void;
}) {
  const [items, setItems] = useState<Schemas["PlatformResource"][]>([]);
  const action = useAction();
  return (
    <div className="geo-picker">
      <h4>
        {t("Público personalizado de ")}
        {name}
      </h4>
      <p className="muted">
        {required
          ? t("Obrigatório para o remarketing deste grupo.")
          : t("Opcional. Sem seleção, a segmentação usa localização e idade.")}
      </p>
      <button
        type="button"
        className="secondary"
        disabled={disabled || action.busy}
        onClick={() => void action.run(async () => setItems(await query()))}
      >
        {t("Consultar públicos da conta")}
      </button>
      <Feedback action={action} />
      {items.map(item => (
        <label className="check" key={item.id}>
          <input
            type="checkbox"
            checked={selected.includes(item.id)}
            onChange={e =>
              onChange(
                e.target.checked
                  ? [...selected, item.id]
                  : selected.filter(id => id !== item.id)
              )
            }
          />
          {item.label}
        </label>
      ))}
      <small>
        {selected.length} {t(" público(s) selecionado(s).")}
      </small>
    </div>
  );
}
