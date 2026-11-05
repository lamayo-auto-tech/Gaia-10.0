import { useEffect, useState } from "react";
import { checkHealth } from "./api/http";
import { AsyncState } from "./components/AsyncState";

type Health = Awaited<ReturnType<typeof checkHealth>>;
export default function App() {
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
    <main>
      <header>
        <div className="brand">
          GAIA <span>LOCAL</span>
        </div>
        <span className="milestone">M0 · Fundação</span>
      </header>
      <div className="intro">
        <p className="eyebrow">AMBIENTE DE DESENVOLVIMENTO</p>
        <h1>Uma base real para o próximo passo.</h1>
        <p>Confira a disponibilidade da API e de suas dependências locais.</p>
      </div>
      <div className="status-grid">
        <AsyncState title="API" result={health?.live}>
          {live => (
            <>
              <p className="success">API em execução</p>
              <dl>
                <dt>Versão</dt>
                <dd>{live.version}</dd>
                <dt>Marco</dt>
                <dd>{live.milestone}</dd>
              </dl>
            </>
          )}
        </AsyncState>
        <AsyncState title="Banco e fila" result={health?.ready}>
          {ready => (
            <>
              <p className="success">Dependências verificadas</p>
              <dl>
                <dt>Schema GAIA</dt>
                <dd>{ready.schema_version}</dd>
                <dt>Schema da fila</dt>
                <dd>{ready.queue_schema_version}</dd>
              </dl>
            </>
          )}
        </AsyncState>
      </div>
      <button onClick={() => setRequest(value => value + 1)} disabled={loading}>
        {loading ? "Verificando…" : "Verificar novamente"}
      </button>
      <aside>
        <h2>O que está disponível neste marco</h2>
        <p>
          Inicialização local, contrato de API, migrações e verificação de
          dependências. Autenticação, campanhas, integrações e automação serão
          entregues nos próximos marcos.
        </p>
        <p>
          Este painel não publica anúncios, não apresenta métricas de campanhas
          e não oferece acesso de demonstração.
        </p>
      </aside>
      <footer>GAIA · Execução local com PostgreSQL</footer>
    </main>
  );
}
