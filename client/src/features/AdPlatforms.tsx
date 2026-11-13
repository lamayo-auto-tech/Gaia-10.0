import { useEffect, useState } from "react";
import { api, type Schemas } from "../api/product";
import { date } from "./ui";
export default function AdPlatforms({
  workspaceId,
  revision,
  onConnect,
}: {
  workspaceId: string;
  revision: unknown;
  onConnect?: (provider: Schemas["AdPlatform"]["id"]) => void;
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
      <h2>Suas plataformas de anúncios</h2>
      <p className="muted">
        Escolha um serviço e conecte a conta que você usa. Conectar não publica
        anúncios.
      </p>
      {failed ? (
        <div role="alert">
          Não foi possível carregar os serviços.{" "}
          <button className="quiet" onClick={() => setRetry(r => r + 1)}>
            Tentar novamente
          </button>
        </div>
      ) : !items ? (
        <p role="status">Carregando serviços…</p>
      ) : (
        <div className="ad-platform-grid">
          {items.map(p => {
            const campaigns = p.capabilities.some(
              c =>
                c.operation === "create_paused" &&
                c.implementation === "implemented"
            );
            return (
              <article className="card" key={p.id}>
                <h3>{p.name}</h3>
                <p
                  className={"pill " + (p.verifiedConnections ? "success" : "")}
                >
                  {p.verifiedConnections
                    ? "Conta conectada"
                    : p.configuredConnections
                      ? "Verifique suas credenciais"
                      : "Pronto para conectar"}
                </p>
                <p>
                  {p.discoveredAccounts
                    ? `${p.discoveredAccounts} conta(s) disponível(is)`
                    : "Conecte suas credenciais para consultar as contas disponíveis."}
                </p>
                <p className="muted">
                  {p.nativeFormats.length
                    ? "Formatos próprios da plataforma em Publicadores nativos, com conta, limites e aprovação separados."
                    : campaigns
                      ? "Campanhas e consultas pelo GAIA, conforme as permissões da conta."
                      : "Conexão e consulta de contas. Gestão de campanhas pelo GAIA ainda não disponível para este serviço."}
                </p>
                {p.nativeFormats.map(format => (
                  <p className="muted" key={format.format}>
                    {format.limitation}
                  </p>
                ))}
                {p.lastCheckedAt && (
                  <small>Última verificação: {date(p.lastCheckedAt)}</small>
                )}
                {onConnect && (
                  <button className="secondary" onClick={() => onConnect(p.id)}>
                    Conectar {p.name}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
