import { t } from "../i18n";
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
          {t("GAIA ")}
          <span>{t("LOCAL")}</span>
        </div>
        <span className="milestone">{t("Suporte")}</span>
      </header>
      <div className="intro">
        <p className="eyebrow">{t("AJUDA E SUPORTE")}</p>
        <h1>{t("Estado do aplicativo")}</h1>
        <p>{t("Confira se o aplicativo e seus dados estão disponíveis.")}</p>
      </div>
      <div className="status-grid">
        <AsyncState title={t("Aplicativo")} result={health?.live}>
          {live => (
            <>
              <p className="success">{t("Aplicativo em execução")}</p>
              <details>
                <summary>{t("Informações para suporte")}</summary>
                <dl>
                  <dt>{t("Versão")}</dt>
                  <dd>{live.version}</dd>
                  <dt>{t("Marco")}</dt>
                  <dd>{live.milestone}</dd>
                </dl>
              </details>
            </>
          )}
        </AsyncState>
        <AsyncState title={t("Seus dados")} result={health?.ready}>
          {ready => (
            <>
              <p className="success">{t("Seus dados estão disponíveis")}</p>
              <details>
                <summary>{t("Informações para suporte")}</summary>
                <dl>
                  <dt>{t("Schema GAIA")}</dt>
                  <dd>{ready.schema_version}</dd>
                  <dt>{t("Schema da fila")}</dt>
                  <dd>{ready.queue_schema_version}</dd>
                </dl>
              </details>
            </>
          )}
        </AsyncState>
      </div>
      <button onClick={() => setRequest(value => value + 1)} disabled={loading}>
        {loading ? "Verificando…" : t("Verificar novamente")}
      </button>
      <aside>
        <h2>{t("Precisa de ajuda?")}</h2>
        <p>
          {t(
            "Se uma verificação falhar, aguarde e tente novamente. Feche e abra o GAIA se o problema continuar. Preserve suas cópias de segurança."
          )}
        </p>
        <p>
          {t(
            "Para conferir o acesso às suas contas de anúncios ou IA, use a tela Conexões."
          )}
        </p>
      </aside>
      <footer>{t("GAIA · Seus dados neste computador")}</footer>
    </section>
  );
}
