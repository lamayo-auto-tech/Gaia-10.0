import type { NativeRegistry } from "../../adapters/providers/native-registry.js";
import {
  adConnectionNames,
  isAdConnection,
} from "../../adapters/providers/ad-connections.js";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import {
  adOperations,
  supportsAdOperation,
} from "../../adapters/providers/capabilities.js";
type S = components["schemas"];
const evidence = {
  meta: "https://github.com/facebook/facebook-python-business-sdk/tree/b08e5c1d36a2adad3c4ede6578654c8eaca5f225",
  google_ads:
    "https://github.com/googleads/google-ads-python/tree/1b7e72b9cb185b44dda2f08289180250ff107ca5",
  tiktok_ads:
    "https://github.com/tiktok/tiktok-business-api-sdk/tree/f809c396520df2d7b201a9ccc5378d822b728ed3",
  spotify_ads: "https://github.com/spotify/ads-agentic-tools",
  pinterest_ads: "https://github.com/pinterest/api-description",
  microsoft_ads: "https://github.com/BingAds/BingAds-Python-SDK",
  linkedin_ads:
    "https://learn.microsoft.com/linkedin/marketing/integrations/ads/account-structure/create-and-manage-accounts",
  snapchat_ads:
    "https://developers.snap.com/api/marketing-api/Ads-API/ad-accounts",
  amazon_ads:
    "https://advertising.amazon.com/API/docs/en-us/reference/2/profiles",
};
const catalog = [
  { id: "meta", name: "Meta Ads", apiVersion: "v26.0", implemented: true },
  {
    id: "google_ads",
    name: "Google Ads",
    apiVersion: "v26",
    implemented: true,
  },
  ...Object.entries(adConnectionNames).map(([id, name]) => ({
    id: id as keyof typeof adConnectionNames,
    name,
    apiVersion: {
      tiktok_ads: "v1.3",
      spotify_ads: "v3",
      pinterest_ads: "v5",
      microsoft_ads: "v13",
      linkedin_ads: "202610",
      snapchat_ads: "v1",
      amazon_ads: "v2",
    }[id as keyof typeof adConnectionNames],
    implemented: true,
  })),
] as const;
export class PlatformRegistry {
  constructor(private readonly native: NativeRegistry) {}
  async list(t: Tenant): Promise<S["AdPlatformList"]> {
    // Cached, non-secret verification facts only. Never calls a provider or opens the vault.
    const rows = (
      await t.client.query<{
        provider: string;
        status: string;
        configured: boolean;
        accounts: { id: string }[];
        checked_at: Date | null;
      }>(
        "SELECT provider,status,credential_id IS NOT NULL AS configured,accounts,checked_at FROM gaia_business.integrations WHERE workspace_id=$1 AND provider IN ('meta','google_ads','tiktok_ads','spotify_ads','pinterest_ads','microsoft_ads','linkedin_ads','snapchat_ads','amazon_ads')",
        [t.workspaceId]
      )
    ).rows;
    return {
      items: catalog.map(p => {
        const connections = rows.filter(
            r => r.provider === p.id && r.configured
          ),
          verified = connections.filter(
            r => r.status === "connected" && r.checked_at && r.accounts.length
          ),
          dates = connections
            .flatMap(r => (r.checked_at ? [r.checked_at.toISOString()] : []))
            .sort();
        const nativeFormats = this.native
          .catalog()
          .filter(c => c.provider === p.id && c.operations.includes("publish"))
          .map(({ format, operations, limitation }) => ({
            format,
            operations,
            limitation,
          }));
        return {
          nativeFormats,
          id: p.id,
          name: p.name,
          apiVersion: p.apiVersion,
          implementation: p.implemented ? "partial" : "not_implemented",
          documentation: "sdk_evidence_live_pending",
          evidenceUrl: evidence[p.id],
          evidenceDate: "2026-11-06",
          access: !p.implemented
            ? "unavailable"
            : verified.length
              ? "verification_snapshot"
              : connections.length
                ? "needs_verification"
                : "not_configured",
          configuredConnections: connections.length,
          verifiedConnections: verified.length,
          discoveredAccounts: new Set(
            verified.flatMap(r => r.accounts.map(a => a.id))
          ).size,
          lastCheckedAt: dates.at(-1) ?? null,
          capabilities: adOperations.map(operation => ({
            operation,
            implementation:
              p.implemented && supportsAdOperation(p.id, operation)
                ? "implemented"
                : "not_implemented",
            eligibility: "requires_separate_review",
          })),
          limitations: isAdConnection(p.id)
            ? [
                "Conecte suas credenciais para consultar as contas autorizadas.",
                nativeFormats.length
                  ? "Formatos nativos disponíveis em Publicadores nativos, com seleção de conta, limites e aprovação separados. Consulte as limitações de cada formato."
                  : p.id === "pinterest_ads"
                    ? "A conexão permite consultar contas e o inventário externo de campanhas. Criação, publicação e métricas deste serviço ainda não estão disponíveis pelo GAIA."
                    : "A conexão permite consultar contas. Criação, publicação e métricas de campanhas deste serviço ainda não estão disponíveis pelo GAIA.",
              ]
            : p.implemented
              ? [
                  "A verificação da conexão é uma consulta anterior, não autorização para publicar.",
                  "Publicação depende de recursos, política e aprovação próprios. Homologação real não comprovada pelo catálogo.",
                  "Requisitos atuais do portal oficial ainda pendentes de verificação.",
                ]
              : [
                  "Conector não implementado. Não há conexão ou publicação disponível no GAIA.",
                  "Documentação encontrada não significa acesso concedido ao aplicativo.",
                ],
        };
      }),
    };
  }
}
