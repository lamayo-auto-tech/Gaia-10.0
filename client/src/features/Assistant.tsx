import Voice from "./Voice";
import { isAiProvider, aiProviderNames } from "../api/ai";
import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { data, value, Field, Feedback, useAction, Empty } from "./ui";
export default function Assistant({
  workspace,
  onConnections,
}: {
  workspace: Schemas["Workspace"];
  onConnections: () => void;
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
            isAiProvider(c.provider) &&
            c.status === "connected" &&
            c.settings.model
        )
      );
      setLoaded(true);
    });
  }, [workspace.id]);
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">IDEIAS COM CONTEXTO</p>
          <h1>Assistente de IA</h1>
          <p>
            Converse com a IA selecionada usando os rascunhos do espaço atual.
          </p>
        </div>
      </div>
      <Feedback action={action} />
      {workspace.role === "analyst" ? (
        <Empty title="Acesso de leitura">
          Um administrador pode usar o assistente, pois as solicitações podem
          gerar custos no provedor.
        </Empty>
      ) : loaded && connections.length === 0 ? (
        <Empty title="Configure uma IA para começar">
          <span>
            Adicione uma conexão Gemini, OpenAI ou Anthropic, verifique a
            conexão e selecione um modelo.{" "}
          </span>
          <button onClick={onConnections}>Configurar IA</button>
        </Empty>
      ) : (
        loaded && (
          <>
            <div className="notice">
              <p>
                Ao enviar, sua pergunta e dados de até 20 campanhas deste espaço
                serão enviados ao provedor de IA selecionado: nome, objetivo,
                canal, orçamento planejado e público. Não inclua segredos ou
                dados pessoais sensíveis.
              </p>
              <p>
                O assistente fornece orientações; ele não altera campanhas nem
                publica anúncios. Cada envio pode ser cobrado pelo provedor.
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
                      }
                    )
                  );
                });
              }}
            >
              <fieldset disabled={action.busy}>
                <div className="two">
                  <Field label="Conexão e modelo">
                    <select name="integrationId">
                      {connections.map(c => (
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
                    label="Limite de solicitações por dia, por usuário"
                    hint="Limite local de 1 a 50. Não representa um limite financeiro na conta Google."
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
                  label="Sua pergunta"
                  hint="Exemplo: Como posso melhorar o público e a mensagem dos meus rascunhos?"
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
                  Autorizo este envio ao provedor de IA e entendo que pode gerar
                  custo no provedor.
                </label>
                <button disabled={action.busy}>Enviar pergunta</button>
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
                <p className="eyebrow">RESPOSTA DA IA</p>
                <h2>{askedQuestion}</h2>
                <p className="pre-wrap">{answer.answer}</p>
                <p className="muted">
                  Modelo: {answer.model} · Entrada:{" "}
                  {answer.usage.inputTokens ?? "não informada"} tokens · Saída:{" "}
                  {answer.usage.outputTokens ?? "não informada"} tokens
                </p>
                <p className="pill">Nenhuma ação foi executada</p>
              </article>
            )}
          </>
        )
      )}
    </section>
  );
}
