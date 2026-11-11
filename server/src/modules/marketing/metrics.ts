import { ApplicationError } from "../../domain/errors.js";
import type { Tenant } from "../../adapters/postgres/transactions.js";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import { Plans } from "./plans.js";
import { dateRange, decimalUnits } from "./domain.js";
export class Metrics {
  constructor(private readonly plans: Plans) {}
  async report(
    t: Tenant,
    id: string,
    from: string,
    to: string,
    provider?: string
  ): Promise<components["schemas"]["MetricsReport"]> {
    dateRange(from, to, 90);
    if (
      provider !== undefined &&
      provider !== "meta" &&
      provider !== "google_ads"
    )
      throw new ApplicationError("INVALID_INPUT");
    const plan = await this.plans.row(t, id);
    const days = (
      await t.client.query<{
        day: string;
        provider: "meta" | "google_ads";
        impressions: string;
        clicks: string;
        cost_micros: string;
        conversions: string | null;
        revenue_micros: string | null;
        reach: string | null;
        frequency: string | null;
        collected_at: Date;
      }>(
        "SELECT to_char(day,'YYYY-MM-DD') AS day,provider,impressions,clicks,cost_micros,conversions,revenue_micros,reach,frequency,collected_at FROM gaia_business.metrics_daily WHERE workspace_id=$1 AND plan_id=$2 AND day BETWEEN $3 AND $4 AND ($5::text IS NULL OR provider=$5) ORDER BY day,provider",
        [t.workspaceId, id, from, to, provider ?? null]
      )
    ).rows.map(r => ({
      date: r.day,
      provider: r.provider,
      impressions: r.impressions,
      clicks: r.clicks,
      costMicros: r.cost_micros,
      conversions: r.conversions,
      revenueMicros: r.revenue_micros,
      reach: r.reach,
      frequency: r.frequency,
      collectedAt: r.collected_at.toISOString(),
    }));
    const coverage = (
      await t.client.query<{ provider: string; collected_at: Date }>(
        "SELECT provider,max(created_at) AS collected_at FROM gaia_business.metric_sync_runs WHERE workspace_id=$1 AND plan_id=$2 AND from_day<=$3 AND to_day>=$4 GROUP BY provider",
        [t.workspaceId, id, from, to]
      )
    ).rows;
    const platforms = plan.blueprint.platforms.filter(
      p => !provider || p.provider === provider
    );
    const complete =
      platforms.length > 0 &&
      platforms.every(p => coverage.some(c => c.provider === p.provider));
    const impressions = days.reduce((n, r) => n + BigInt(r.impressions), 0n),
      clicks = days.reduce((n, r) => n + BigInt(r.clicks), 0n),
      cost = days.reduce((n, r) => n + BigInt(r.costMicros), 0n);
    const comparable =
      platforms.length === 1 && new Set(days.map(r => r.provider)).size === 1;
    const conversions =
      comparable && days.length && days.every(r => r.conversions !== null)
        ? days.reduce((n, r) => n + BigInt(decimalUnits(r.conversions)), 0n)
        : null;
    const revenue =
      comparable && days.length && days.every(r => r.revenueMicros !== null)
        ? days.reduce((n, r) => n + BigInt(r.revenueMicros!), 0n)
        : null;
    return {
      conversionComparability:
        platforms.length > 1 ? "not_comparable" : "unknown",
      providerFilter: (provider as "meta" | "google_ads" | undefined) ?? null,
      campaignId: plan.campaign_id,
      currency: plan.blueprint.currency,
      from,
      to,
      days,
      totalImpressions: impressions.toString(),
      totalClicks: clicks.toString(),
      totalCostMicros: cost.toString(),
      totalConversions:
        conversions === null
          ? null
          : (conversions / 1000000n).toString() +
            "." +
            (conversions % 1000000n).toString().padStart(6, "0"),
      totalRevenueMicros: revenue?.toString() ?? null,
      ctr:
        impressions > 0n ? (Number(clicks) * 100) / Number(impressions) : null,
      cpcMicros: clicks > 0n ? (cost / clicks).toString() : null,
      cpaMicros:
        conversions !== null && conversions > 0n
          ? ((cost * 1000000n) / conversions).toString()
          : null,
      roas:
        revenue !== null && cost > 0n ? Number(revenue) / Number(cost) : null,
      lastCollectedAt: complete
        ? (coverage.map(c => c.collected_at.toISOString()).sort()[0] ?? null)
        : (days
            .map(r => r.collectedAt)
            .sort()
            .at(-1) ?? null),
      complete,
    };
  }
  async compare(
    t: Tenant,
    id: string,
    from: string,
    to: string,
    provider?: string
  ): Promise<components["schemas"]["MetricsComparison"]> {
    const length = dateRange(from, to, 90),
      previousTo = new Date(Date.parse(from) - 86400000)
        .toISOString()
        .slice(0, 10),
      previousFrom = new Date(Date.parse(from) - length * 86400000)
        .toISOString()
        .slice(0, 10),
      current = await this.report(t, id, from, to, provider),
      previous = await this.report(t, id, previousFrom, previousTo, provider),
      complete = current.complete && previous.complete;
    const percentage = (a: string, b: string) =>
      complete && BigInt(b) > 0n
        ? ((Number(a) - Number(b)) * 100) / Number(b)
        : null;
    const costPercent = percentage(
        current.totalCostMicros,
        previous.totalCostMicros
      ),
      clicksPercent = percentage(current.totalClicks, previous.totalClicks),
      ctrPoints =
        complete && current.ctr !== null && previous.ctr !== null
          ? current.ctr - previous.ctr
          : null,
      observations: string[] = [];
    if (
      complete &&
      BigInt(current.totalImpressions) >= 1000n &&
      BigInt(previous.totalImpressions) >= 1000n
    ) {
      if (costPercent !== null && costPercent >= 30)
        observations.push(
          "O investimento aumentou pelo menos 30% em relação ao período anterior."
        );
      if (clicksPercent !== null && clicksPercent <= -30)
        observations.push(
          "Os cliques caíram pelo menos 30% em relação ao período anterior."
        );
      if (
        ctrPoints !== null &&
        previous.ctr! > 0 &&
        current.ctr! / previous.ctr! <= 0.7
      )
        observations.push(
          "A taxa de cliques caiu pelo menos 30% em relação ao período anterior."
        );
    }
    return {
      current,
      previous,
      costPercent,
      clicksPercent,
      ctrPoints,
      observations,
      complete,
    };
  }
  csv(report: components["schemas"]["MetricsReport"]) {
    const cell = (v: unknown) =>
      '"' +
      String(v ?? "")
        .replace(/^(\s*[=+@\-]|[\t\r\n])/, "'$&")
        .replaceAll('"', '""') +
      '"';
    return (
      "\ufeff" +
      [
        [
          "Data",
          "Plataforma",
          "Impressões",
          "Cliques",
          "Custo (micros)",
          "Conversões",
          "Valor de conversão (micros)",
          "Alcance",
          "Frequência",
          "Moeda",
          "De",
          "Até",
          "Filtro de plataforma",
          "Comparabilidade de conversões",
          "Contexto histórico",
        ],
        ...report.days.map(r => [
          r.date,
          r.provider,
          r.impressions,
          r.clicks,
          r.costMicros,
          r.conversions,
          r.revenueMicros,
          r.reach,
          r.frequency,
          report.currency,
          report.from,
          report.to,
          report.providerFilter ?? "Todas",
          report.conversionComparability ?? "unknown",
          "Origem histórica de conta, fuso e atribuição não registrada",
        ]),
      ]
        .map(r => r.map(cell).join(";"))
        .join("\r\n")
    );
  }
}
