import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { date } from "./ui";
// Read-only observations. Loading this panel never verifies or publishes remotely.
export default function AdPlatforms({
  workspaceId,
  revision,
}: {
  workspaceId: string;
  revision: unknown;
}) {
  const [items, setItems] = useState<Schemas["AdPlatform"][]>(),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setItems(undefined);
    setFailed(false);
    void api<"AdPlatformList">(`/workspaces/${workspaceId}/ad-platforms`)
      .then(result => {
        if (alive) setItems(result.items);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [workspaceId, revision, retry]);
  return (
    <section className="ad-foundation" aria-label="Plataformas de anúncios">
      <h2>Plataformas de anúncios</h2>
      <p className="muted">
        Acesso consultado anteriormente não autoriza publicação. Cada ação
        mantém sua própria revisão.
      </p>
      {failed ? (
        <div role="alert">
          Não foi possível consultar as plataformas.{" "}
          <button className="quiet" onClick={() => setRetry(r => r + 1)}>
            Tentar consultar novamente
          </button>
        </div>
      ) : !items ? (
        <p role="status">Consultando plataformas…</p>
      ) : (
        <div className="ad-platform-grid">
          {items.map(p => (
            <article className="card" key={p.id}>
              <h3>{p.name}</h3>
              <p className="pill">
                {p.implementation === "not_implemented"
                  ? "Conector indisponível"
                  : "Implementação parcial"}
              </p>
              <p>
                {p.access === "verification_snapshot"
                  ? `${p.verifiedConnections} conexão(ões) com verificação anterior · ${p.discoveredAccounts} conta(s)`
                  : p.access === "needs_verification"
                    ? "Conexão precisa de verificação"
                    : p.access === "not_configured"
                      ? "Nenhuma credencial configurada"
                      : "Conexão e publicação não disponíveis"}
              </p>
              <small>Última consulta: {date(p.lastCheckedAt)}</small>
              <details>
                <summary>Capacidades e limites</summary>
                <p>
                  Referência {p.apiVersion}. Evidência em SDK; requisitos do
                  portal oficial ainda pendentes.
                </p>
                <ul>
                  {p.limitations.map(l => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                <p>
                  {
                    p.capabilities.filter(
                      c => c.implementation === "implemented"
                    ).length
                  }{" "}
                  capacidades implementadas; elegibilidade para uso requer
                  revisão separada.
                </p>
                <p className="muted">Fonte da referência: {p.evidenceUrl}</p>
              </details>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
