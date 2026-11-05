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
    [question, setQuestion] = useState("");
  const action = useAction(),
    base = "/workspaces/" + workspace.id;
  useEffect(() => {
    void action.run(async () => {
      setConnections(
        (await api<"IntegrationList">(base + "/integrations")).items.filter(
          c =>
            c.provider === "gemini" &&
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
            Converse com um modelo Gemini usando os rascunhos do espaço atual.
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
        <Empty title="Configure o Gemini para começar">
          <span>
            Adicione uma chave, verifique a conexão e selecione um modelo.{" "}
          </span>
          <button onClick={onConnections}>Configurar Gemini</button>
        </Empty>
      ) : (
        loaded && (
          <>
            <div className="notice">
              <p>
                Ao enviar, sua pergunta e dados de até 20 campanhas deste espaço
                serão enviados ao Google: nome, objetivo, canal, orçamento
                planejado e público. Não inclua segredos ou dados pessoais
                sensíveis.
              </p>
              <p>
                O assistente fornece orientações; ele não altera campanhas nem
                publica anúncios. Cada envio pode ser cobrado pelo Google.
              </p>
            </div>
            <form
              className="card"
              onSubmit={e => {
                const f = data(e),
                  message = value(f, "message");
                void action.run(async () => {
                  setQuestion(message);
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
                          {c.label} · {c.settings.model?.replace("models/", "")}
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
                  <textarea name="message" rows={5} maxLength={6000} required />
                </Field>
                <label className="check">
                  <input type="checkbox" required />
                  Autorizo este envio ao Google e entendo que pode gerar custo
                  no provedor.
                </label>
                <button disabled={action.busy}>Enviar pergunta</button>
              </fieldset>
            </form>
            {answer && (
              <article className="card response" aria-live="polite">
                <p className="eyebrow">RESPOSTA DO GEMINI</p>
                <h2>{question}</h2>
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
