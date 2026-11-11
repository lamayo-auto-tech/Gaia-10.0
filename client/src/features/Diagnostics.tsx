import { useEffect, useState } from "react";
import { checkHealth } from "../api/http";
import { AsyncState } from "../components/AsyncState";

type Health = Awaited<ReturnType<typeof checkHealth>>;
export default function Diagnostics() {
  const [health, setHealth] = useState<Health>();
  const [request, setRequest] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setHealth(undefined);
    void checkHealth(controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setHealth(result);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, [request]);
  return (
    <section>
      <header>
        <div className="brand">
          GAIA <span>LOCAL</span>
        </div>
        <span className="milestone">Suporte</span>
      </header>
      <div className="intro">
        <p className="eyebrow">AJUDA E SUPORTE</p>
        <h1>Estado do aplicativo</h1>
        <p>Confira se o aplicativo e seus dados estão disponíveis.</p>
      </div>
      <div className="status-grid">
        <AsyncState title="Aplicativo" result={health?.live}>
          {live => (
            <>
              <p className="success">Aplicativo em execução</p>
              <details>
                <summary>Informações para suporte</summary>
                <dl>
                  <dt>Versão</dt>
                  <dd>{live.version}</dd>
                  <dt>Marco</dt>
                  <dd>{live.milestone}</dd>
                </dl>
              </details>
            </>
          )}
        </AsyncState>
        <AsyncState title="Seus dados" result={health?.ready}>
          {ready => (
            <>
              <p className="success">Seus dados estão disponíveis</p>
              <details>
                <summary>Informações para suporte</summary>
                <dl>
                  <dt>Schema GAIA</dt>
                  <dd>{ready.schema_version}</dd>
                  <dt>Schema da fila</dt>
                  <dd>{ready.queue_schema_version}</dd>
                </dl>
              </details>
            </>
          )}
        </AsyncState>
      </div>
      <button onClick={() => setRequest(value => value + 1)} disabled={loading}>
        {loading ? "Verificando…" : "Verificar novamente"}
      </button>
      <aside>
        <h2>Precisa de ajuda?</h2>
        <p>
          Se uma verificação falhar, aguarde e tente novamente. Feche e abra o
          GAIA se o problema continuar. Preserve suas cópias de segurança.
        </p>
        <p>
          Para conferir o acesso às suas contas de anúncios ou IA, use a tela
          Conexões.
        </p>
      </aside>
      <footer>GAIA · Seus dados neste computador</footer>
    </section>
  );
}
