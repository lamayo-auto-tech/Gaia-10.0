import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import { Plans } from "./plans.js";
import { Destinations } from "./destinations.js";
import { PlatformRegistry } from "./platform-registry.js";
import { dateRange } from "./domain.js";
import type { Execution } from "./execution.js";
type S = components["schemas"];
type Identity = {
  provider: "meta" | "google_ads";
  account_id: string;
  external_campaign_id: string;
};
type Observation = Identity & {
  currency: string;
  time_zone: string;
  from_day: string;
  to_day: string;
  collection_started_at: Date;
  collected_at: Date;
  source_data_as_of: Date | null;
  rows: {
    date: string;
    impressions: string;
    clicks: string;
    costMicros: string;
  }[];
};
const identity = (i: Identity) =>
  JSON.stringify([i.provider, i.account_id, i.external_campaign_id]);
const destinationIdentity = (d: S["CampaignDestination"]): Identity | null =>
  d.accountId && d.externalCampaignId
    ? {
        provider: d.provider,
        account_id: d.accountId,
        external_campaign_id: d.externalCampaignId,
      }
    : null;
const unknownMetrics = (): S["DashboardMetrics"] => ({
  availability: "not_collected",
  impressions: null,
  clicks: null,
  costMicros: null,
  currency: null,
  timeZone: null,
  collectionStartedAt: null,
  lastCollectedAt: null,
  sourceDataAsOf: null,
  complete: false,
});
const earliest = (dates: (string | null)[]) =>
  dates.length && dates.every(v => v !== null)
    ? (dates as string[]).sort()[0]!
    : null;
function combined(
  series: S["DashboardMetricSeries"][],
  expected: number
): S["DashboardMetrics"] {
  if (!series.length) return unknownMetrics();
  const compatible =
    new Set(
      series.map(s => JSON.stringify([s.metrics.currency, s.metrics.timeZone]))
    ).size === 1;
  const complete = compatible && series.length === expected;
  return {
    availability: complete ? "available" : "partial",
    complete,
    impressions: complete
      ? series
          .reduce((n, s) => n + BigInt(s.metrics.impressions!), 0n)
          .toString()
      : null,
    clicks: complete
      ? series.reduce((n, s) => n + BigInt(s.metrics.clicks!), 0n).toString()
      : null,
    costMicros: complete
      ? series
          .reduce((n, s) => n + BigInt(s.metrics.costMicros!), 0n)
          .toString()
      : null,
    currency: compatible ? series[0]!.metrics.currency : null,
    timeZone: compatible ? series[0]!.metrics.timeZone : null,
    collectionStartedAt: earliest(
      series.map(s => s.metrics.collectionStartedAt)
    ),
    lastCollectedAt: earliest(series.map(s => s.metrics.lastCollectedAt)),
    sourceDataAsOf: earliest(series.map(s => s.metrics.sourceDataAsOf)),
  };
}
export class Dashboard {
  constructor(
    private readonly plans: Plans,
    private readonly destinations: Destinations,
    private readonly registry: PlatformRegistry,
    private readonly execution: Execution
  ) {}
  async snapshot(
    t: Tenant,
    from?: string,
    to?: string
  ): Promise<S["DashboardSnapshot"]> {
    const today = new Date().toISOString().slice(0, 10);
    const end = to ?? today;
    dateRange(end, end, 1);
    const start =
      from ??
      new Date(Date.parse(end) - 6 * 86400000).toISOString().slice(0, 10);
    dateRange(start, end, 90);
    // Local authorized reads only. Never infer provenance from the current plan or connection.
    const plans = await this.plans.list(t);
    const total = (
      await t.client.query<{ n: string }>(
        "SELECT count(*)::text AS n FROM gaia_business.campaign_plans WHERE workspace_id=$1",
        [t.workspaceId]
      )
    ).rows[0]!.n;
    const destinations = await this.destinations.forPlans(t, plans.items);
    const expected = new Map<string, Identity | null>();
    for (const d of destinations.flatMap(p => p.items)) {
      const bound = destinationIdentity(d);
      expected.set(bound ? identity(bound) : "unbound:" + d.id, bound);
    }
    const identities = [...expected.values()].filter(
      (v): v is Identity => v !== null
    );
    const observed = identities.length
      ? (
          await t.client.query<Observation>(
            `SELECT DISTINCT ON (m.provider,m.account_id,m.external_campaign_id)
       m.provider,m.account_id,m.external_campaign_id,m.currency,m.time_zone,
       to_char(m.from_day,'YYYY-MM-DD') AS from_day,to_char(m.to_day,'YYYY-MM-DD') AS to_day,
       m.collection_started_at,m.collected_at,m.source_data_as_of,m.rows
       FROM gaia_business.metric_observations m
       WHERE m.workspace_id=$1 AND m.complete AND m.from_day<=$2 AND m.to_day>=$3
       AND EXISTS (SELECT 1 FROM jsonb_to_recordset($4::jsonb) AS x(provider text,account_id text,external_campaign_id text)
         WHERE x.provider=m.provider AND x.account_id=m.account_id AND x.external_campaign_id=m.external_campaign_id)
       AND NOT EXISTS (SELECT 1 FROM gaia_business.metric_observations newer
         WHERE newer.workspace_id=m.workspace_id AND newer.provider=m.provider AND newer.account_id=m.account_id
         AND newer.external_campaign_id=m.external_campaign_id AND newer.complete
         AND newer.from_day<=$3 AND newer.to_day>=$2
         AND (newer.collection_started_at,newer.collection_sequence,newer.id)>(m.collection_started_at,m.collection_sequence,m.id))
       ORDER BY m.provider,m.account_id,m.external_campaign_id,m.collection_started_at DESC,m.collection_sequence DESC,m.id DESC`,
            [t.workspaceId, start, end, JSON.stringify(identities)]
          )
        ).rows
      : [];
    const series = new Map<string, S["DashboardMetricSeries"]>();
    for (const row of observed) {
      const rows = row.rows.filter(r => r.date >= start && r.date <= end);
      series.set(identity(row), {
        provider: row.provider,
        accountId: row.account_id,
        externalCampaignId: row.external_campaign_id,
        observationFrom: row.from_day,
        observationTo: row.to_day,
        metrics: {
          availability: "available",
          complete: true,
          impressions: rows
            .reduce((n, r) => n + BigInt(r.impressions), 0n)
            .toString(),
          clicks: rows.reduce((n, r) => n + BigInt(r.clicks), 0n).toString(),
          costMicros: rows
            .reduce((n, r) => n + BigInt(r.costMicros), 0n)
            .toString(),
          currency: row.currency,
          timeZone: row.time_zone,
          collectionStartedAt: row.collection_started_at.toISOString(),
          lastCollectedAt: row.collected_at.toISOString(),
          sourceDataAsOf: row.source_data_as_of?.toISOString() ?? null,
        },
      });
    }
    const truncated = BigInt(total) > BigInt(plans.items.length);
    const complete =
      !truncated && expected.size > 0 && series.size === expected.size;
    const campaigns: S["DashboardCampaign"][] = plans.items.map(plan => {
      const items = destinations.find(d => d.planId === plan.id)!.items;
      const keys = new Set(
        items.map(d => {
          const bound = destinationIdentity(d);
          return bound ? identity(bound) : "unbound:" + d.id;
        })
      );
      const metricSeries = [...keys].flatMap(k =>
        series.has(k) ? [series.get(k)!] : []
      );
      return {
        planId: plan.id,
        name: plan.blueprint.name,
        state: plan.state,
        destinations: items,
        metricSeries,
        metrics: combined(metricSeries, keys.size),
      };
    });
    const groups = new Map<string, S["DashboardMetricSeries"][]>();
    for (const item of series.values()) {
      const key = JSON.stringify([
        item.metrics.currency,
        item.metrics.timeZone,
      ]);
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    const spendByCurrency: S["DashboardCurrency"][] = [...groups.values()]
      .map(items => {
        const subtotal = items
          .reduce((n, s) => n + BigInt(s.metrics.costMicros!), 0n)
          .toString();
        return {
          currency: items[0]!.metrics.currency!,
          timeZone: items[0]!.metrics.timeZone!,
          from: start,
          to: end,
          knownSubtotalMicros: subtotal,
          totalMicros: complete ? subtotal : null,
          observedCampaigns: items.length,
          complete,
          lastCollectedAt: earliest(items.map(s => s.metrics.lastCollectedAt)),
          sourceDataAsOf: earliest(items.map(s => s.metrics.sourceDataAsOf)),
        };
      })
      .sort(
        (a, b) =>
          a.currency.localeCompare(b.currency) ||
          a.timeZone.localeCompare(b.timeZone)
      );
    return {
      generatedAt: new Date().toISOString(),
      from: start,
      to: end,
      scope: "gaia_managed",
      pollAfterSeconds: 15,
      platforms: await this.registry.list(t),
      campaigns,
      spendByCurrency,
      jobs: await this.execution.jobs(t),
      coverage: {
        includedPlans: campaigns.length,
        planLimit: 100,
        truncated,
        expectedCampaigns: expected.size,
        observedCampaigns: series.size,
        metricsComplete: complete,
      },
      warnings: [
        "Somente campanhas vinculadas ao GAIA; campanhas externas não foram inventariadas.",
        "Datas são inclusivas no fuso de cada conta. Moedas e fusos distintos permanecem separados; não há conversão cambial.",
        "Somente coletas integrais com proveniência registrada entram nos valores. Dados legados sem moeda e fuso históricos permanecem indisponíveis; ausência não significa zero.",
        "Uma coleta mais recente de parte do período invalida o total anterior desse período até nova coleta integral. Contextos de moeda e fuso não são reconstruídos.",
        "Cobertura completa não comprova dados atuais nem custo final faturado. O horário dos dados no provedor pode ser desconhecido.",
        "Atualizar o painel lê dados locais; não consulta provedores nem publica campanhas.",
        ...(truncated
          ? [
              "A visualização está limitada a 100 planos; há planos fora desta cobertura e os totais permanecem desconhecidos.",
            ]
          : []),
      ],
    };
  }
}
