import { t, getLanguage } from "../i18n";
import LiveVoice from "./LiveVoice";
import Voice from "./Voice";
import { isAiProvider, aiProviderNames } from "../api/ai";
import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { data, value, Field, Feedback, useAction, Empty } from "./ui";
export default function Assistant({
  workspace,
  onConnections,
  onOpenAi,
}: {
  workspace: Schemas["Workspace"];
  onConnections: () => void;
  onOpenAi: () => void;
}) {
  const [connections, setConnections] = useState<Schemas["Integration"][]>([]),
    [loaded, setLoaded] = useState(false),
    [answer, setAnswer] = useState<Schemas["AssistantResponse"]>(),
    [question, setQuestion] = useState(""),
    [askedQuestion, setAskedQuestion] = useState("");
  const action = useAction(),
    base = "/workspaces/" + workspace.id;
  useEffect(() => {
    void action.run(async () => {
      setConnections(
        (await api<"IntegrationList">(base + "/integrations")).items.filter(
          c =>
            isAiProvider(c.provider) && c.status === "connected" && c.configured
        )
      );
      setLoaded(true);
    });
  }, [workspace.id]);
  const textConnections = connections.filter(c => c.settings.model);
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("IDEIAS COM CONTEXTO")}</p>
          <h1>{t("Assistente de IA")}</h1>
          <p>
            {t(
              "Converse com a IA selecionada usando os rascunhos do espaço atual."
            )}
          </p>
        </div>
      </div>
      <Feedback action={action} />
      {loaded && (
        <LiveVoice
          workspace={workspace}
          connections={connections}
          onSetup={onOpenAi}
        />
      )}
      {workspace.role === "analyst" ? (
        <Empty title={t("Acesso de leitura")}>
          {t(
            "Um administrador pode usar o assistente, pois as solicitações podem gerar custos no provedor."
          )}
        </Empty>
      ) : loaded && textConnections.length === 0 ? (
        <Empty title={t("Configure uma IA para começar")}>
          <span>
            {t(
              "Adicione uma conexão Gemini, OpenAI ou Anthropic, verifique a conexão e selecione um modelo."
            )}{" "}
          </span>
          <button onClick={onConnections}>{t("Configurar IA")}</button>
        </Empty>
      ) : (
        loaded && (
          <>
            <div className="notice">
              <p>
                {t(
                  "Ao enviar, sua pergunta e dados de até 20 campanhas deste espaço serão enviados ao provedor de IA selecionado: nome, objetivo, canal, orçamento planejado e público. Não inclua segredos ou dados pessoais sensíveis."
                )}
              </p>
              <p>
                {t(
                  "O assistente fornece orientações; ele não altera campanhas nem publica anúncios. Cada envio pode ser cobrado pelo provedor."
                )}
              </p>
            </div>
            <form
              className="card"
              onSubmit={e => {
                const f = data(e),
                  message = value(f, "message");
                void action.run(async () => {
                  setAskedQuestion(message);
                  setAnswer(undefined);
                  setAnswer(
                    await api<"AssistantResponse">(
                      base + "/assistant",
                      "POST",
                      {
                        integrationId: value(f, "integrationId"),
                        message,
                        maxRequests: Number(value(f, "maxRequests")),
                        language: getLanguage(),
                      }
                    )
                  );
                });
              }}
            >
              <fieldset disabled={action.busy}>
                <div className="two">
                  <Field label={t("Conexão e modelo")}>
                    <select name="integrationId">
                      {textConnections.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.label} ·{" "}
                          {isAiProvider(c.provider)
                            ? aiProviderNames[c.provider]
                            : c.provider}{" "}
                          · {c.settings.model?.replace("models/", "")}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label={t("Limite de solicitações por dia, por usuário")}
                    hint={t(
                      "Limite local de 1 a 50. Não representa um limite financeiro na conta Google."
                    )}
                  >
                    <input
                      name="maxRequests"
                      type="number"
                      min={1}
                      max={50}
                      defaultValue={5}
                      required
                    />
                  </Field>
                </div>
                <Field
                  label={t("Sua pergunta")}
                  hint={t(
                    "Exemplo: Como posso melhorar o público e a mensagem dos meus rascunhos?"
                  )}
                >
                  <textarea
                    name="message"
                    rows={5}
                    maxLength={6000}
                    required
                    value={question}
                    onChange={e => setQuestion(e.target.value)}
                  />
                </Field>
                <label className="check">
                  <input type="checkbox" required />
                  {t(
                    "Autorizo este envio ao provedor de IA e entendo que pode gerar custo no provedor."
                  )}
                </label>
                <button disabled={action.busy}>{t("Enviar pergunta")}</button>
              </fieldset>
            </form>
            <Voice
              base={base}
              integrationId={connections[0]?.id ?? ""}
              connections={connections}
              onText={setQuestion}
              readText={answer?.answer}
            />
            {answer && (
              <article className="card response" aria-live="polite">
                <p className="eyebrow">{t("RESPOSTA DA IA")}</p>
                <h2>{askedQuestion}</h2>
                <p className="pre-wrap">{answer.answer}</p>
                <p className="muted">
                  {t("Modelo: ")}
                  {answer.model} {t(" · Entrada:")}{" "}
                  {answer.usage.inputTokens ?? t("não informada")}{" "}
                  {t(" tokens · Saída:")}{" "}
                  {answer.usage.outputTokens ?? t("não informada")}{" "}
                  {t(" tokens")}
                </p>
                <p className="pill">{t("Nenhuma ação foi executada")}</p>
              </article>
            )}
          </>
        )
      )}
    </section>
  );
}
