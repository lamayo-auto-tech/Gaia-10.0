import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import { Plans } from "./plans.js";
import { Destinations } from "./destinations.js";
import { PlatformRegistry } from "./platform-registry.js";
import type { Execution } from "./execution.js";
type S = components["schemas"];
export class Dashboard {
  constructor(
    private readonly plans: Plans,
    private readonly destinations: Destinations,
    private readonly registry: PlatformRegistry,
    private readonly execution: Execution
  ) {}
  async snapshot(t: Tenant): Promise<S["DashboardSnapshot"]> {
    // Local reads only. Legacy metrics have no durable currency/time-zone provenance.
    const plans = await this.plans.list(t);
    const total = (
      await t.client.query<{ n: string }>(
        "SELECT count(*)::text AS n FROM gaia_business.campaign_plans WHERE workspace_id=$1",
        [t.workspaceId]
      )
    ).rows[0]!.n;
    const campaigns: S["DashboardCampaign"][] = [];
    const destinations = await this.destinations.forPlans(t, plans.items);
    for (const plan of plans.items)
      campaigns.push({
        planId: plan.id,
        name: plan.blueprint.name,
        state: plan.state,
        destinations: destinations.find(d => d.planId === plan.id)!.items,
        metrics: {
          availability: "not_collected",
          impressions: null,
          clicks: null,
          costMicros: null,
          currency: null,
          timeZone: null,
          lastCollectedAt: null,
          complete: false,
        },
      });
    const truncated = BigInt(total) > BigInt(plans.items.length);
    return {
      generatedAt: new Date().toISOString(),
      scope: "gaia_managed",
      pollAfterSeconds: 15,
      platforms: await this.registry.list(t),
      campaigns,
      jobs: await this.execution.jobs(t),
      coverage: {
        includedPlans: campaigns.length,
        planLimit: 100,
        truncated,
        metricsComplete: false,
      },
      warnings: [
        "Somente campanhas vinculadas ao GAIA; campanhas externas não foram inventariadas.",
        "Métricas e gastos unificados indisponíveis: a proveniência de moeda, fuso e coleta ainda está em implementação. Ausência de dados não significa zero.",
        "Atualizar o painel lê dados locais; não consulta provedores nem publica campanhas.",
        ...(truncated
          ? [
              "A visualização está limitada a 100 planos; há planos fora desta cobertura.",
            ]
          : []),
      ],
    };
  }
}
