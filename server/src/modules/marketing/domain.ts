import type { components } from "../../../../shared/contracts/generated/schema.js";
import { ApplicationError } from "../../domain/errors.js";
import { normalizedName } from "../workspaces/domain.js";
export type Blueprint = components["schemas"]["CampaignBlueprint"];
export type DeliveryTarget = components["schemas"]["DeliveryTarget"];
export type Policy = components["schemas"]["PolicySettings"];
export type Resource = components["schemas"]["PlatformResource"];
export type PlanState = components["schemas"]["Plan"]["state"];
export type MarketingOperation =
  | "publish"
  | "pause"
  | "resume"
  | "change_budget"
  | "sync_metrics"
  | "decision";
export function integerMoney(value: string): bigint {
  if (!/^\d{1,12}$/.test(value) || BigInt(value) > 100000000000n)
    throw new ApplicationError("INVALID_INPUT");
  return BigInt(value);
}
export const micros = (minor: string) =>
  (integerMoney(minor) * 10000n).toString();
export function decimalUnits(value: unknown, scale = 6): string {
  const text =
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value < 1e18
      ? value.toFixed(scale)
      : typeof value === "string"
        ? value
        : "";
  if (!new RegExp("^\\d{1,24}(?:\\.\\d{1," + scale + "})?$").test(text))
    throw new ApplicationError("PROVIDER_UNAVAILABLE");
  const [whole, fraction = ""] = text.split(".");
  return (
    BigInt(whole!) * 10n ** BigInt(scale) +
    BigInt(fraction.padEnd(scale, "0"))
  ).toString();
}
export function publicLandingUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ApplicationError("INVALID_INPUT");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    url.hash ||
    url.hostname.length > 253 ||
    !url.hostname.includes(".") ||
    /^\d+(?:\.\d+){3}$/.test(url.hostname) ||
    url.hostname.includes(":") ||
    /\.(?:local|localhost|invalid|test|internal|example|lan)$/.test(
      url.hostname
    ) ||
    url.hostname === "localhost" ||
    url.hostname.endsWith(".localhost")
  )
    throw new ApplicationError("INVALID_INPUT");
  return url.href;
}
export function dayInZone(zone: string, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const get = (key: string) => parts.find(p => p.type === key)!.value;
    return get("year") + "-" + get("month") + "-" + get("day");
  } catch {
    throw new ApplicationError("INVALID_INPUT");
  }
}
export function dateRange(from: string, to: string, maximumDays = 90): number {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (
    !iso.test(from) ||
    !iso.test(to) ||
    !Number.isFinite(Date.parse(from)) ||
    !Number.isFinite(Date.parse(to)) ||
    new Date(from + "T00:00:00Z").toISOString().slice(0, 10) !== from ||
    new Date(to + "T00:00:00Z").toISOString().slice(0, 10) !== to
  )
    throw new ApplicationError("INVALID_INPUT");
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  if (days < 1 || days > maximumDays)
    throw new ApplicationError("INVALID_INPUT");
  return days;
}
export function validateBlueprint(
  plan: Blueprint,
  forPublishing = false,
  zone = "America/Sao_Paulo"
): Blueprint {
  if (Buffer.byteLength(JSON.stringify(plan), "utf8") > 55000)
    throw new ApplicationError("INVALID_INPUT");
  normalizedName(plan.name);
  publicLandingUrl(plan.landingUrl);
  const duration = dateRange(plan.startsOn, plan.endsOn, 366);
  if (budgetOf(plan) * BigInt(duration) > 100000000000n)
    throw new ApplicationError("INVALID_INPUT");
  if (
    new Set(plan.platforms.map(p => p.provider)).size !== plan.platforms.length
  )
    throw new ApplicationError("INVALID_INPUT");
  for (const platform of plan.platforms) {
    if (integerMoney(platform.dailyBudgetMinor) <= 0n)
      throw new ApplicationError("INVALID_INPUT");
    for (const group of platform.groups) {
      if (platform.provider === "google_ads" && group.audienceMode === "custom")
        throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
      normalizedName(group.name);
      if (group.ageMax < group.ageMin)
        throw new ApplicationError("INVALID_INPUT");
      for (const country of group.countryCodes) {
        try {
          if (
            new Intl.DisplayNames(["en"], {
              type: "region",
              fallback: "none",
            }).of(country) === undefined
          )
            throw 0;
        } catch {
          throw new ApplicationError("INVALID_INPUT");
        }
      }
      if (
        platform.provider === "google_ads" &&
        (group.keywords.length === 0 || integerMoney(group.maxCpcMinor) <= 0n)
      )
        throw new ApplicationError("INVALID_INPUT");
      for (const ad of group.ads) {
        normalizedName(ad.name);
        if (
          platform.provider === "google_ads" &&
          (ad.headlines.length < 3 || ad.descriptions.length < 2)
        )
          throw new ApplicationError("INVALID_INPUT");
        if (
          ad.headlines.some(v => v.trim().length === 0) ||
          ad.descriptions.some(v => v.trim().length === 0)
        )
          throw new ApplicationError("INVALID_INPUT");
        if (
          forPublishing &&
          platform.provider === "meta" &&
          !ad.primaryText.trim()
        )
          throw new ApplicationError("INVALID_INPUT");
        if (forPublishing && platform.provider === "meta" && !ad.imageAssetId)
          throw new ApplicationError("MEDIA_INVALID");
      }
    }
  }
  if (
    forPublishing &&
    (plan.specialCategory !== "NONE" || plan.endsOn < dayInZone(zone))
  )
    throw new ApplicationError("POLICY_BLOCKED");
  return plan;
}
export function budgetOf(plan: Blueprint): bigint {
  return plan.platforms.reduce(
    (sum, p) => sum + integerMoney(p.dailyBudgetMinor),
    0n
  );
}
export function policyReasons(
  policy: Policy,
  plan: Blueprint,
  operation: MarketingOperation,
  reservedDaily: bigint,
  currentDaily?: bigint,
  lastChangedAt?: Date | null
): string[] {
  if (operation === "pause" || operation === "sync_metrics") return [];
  const reasons: string[] = [];
  if (policy.autonomy === "L0")
    reasons.push("O nível L0 permite somente recomendações.");
  if (policy.globalKillSwitch)
    reasons.push("A parada global de novas ações está ativa.");
  if (policy.killSwitch)
    reasons.push("A parada de novas ações deste espaço está ativa.");
  if (plan.currency !== policy.currency)
    reasons.push("A moeda do plano difere da moeda dos limites do espaço.");
  const daily = budgetOf(plan);
  if (daily > integerMoney(policy.campaignDailyCapMinor))
    reasons.push("O orçamento diário supera o limite por campanha.");
  if (
    operation !== "publish" &&
    reservedDaily > integerMoney(policy.workspaceDailyCapMinor)
  )
    reasons.push(
      "A soma dos orçamentos ativos e reservados supera o limite do espaço."
    );
  if (operation === "change_budget" && currentDaily !== undefined) {
    const delta =
      daily > currentDaily ? daily - currentDaily : currentDaily - daily;
    if (
      currentDaily === 0n ||
      delta * 100n > currentDaily * BigInt(policy.maxBudgetChangePercent)
    )
      reasons.push("A alteração supera a variação máxima permitida.");
    if (
      lastChangedAt &&
      Date.now() - lastChangedAt.getTime() < policy.cooldownHours * 3600000
    )
      reasons.push("Aguarde o intervalo mínimo entre alterações de orçamento.");
  }
  return reasons;
}
export function requireState(
  state: PlanState,
  operation: MarketingOperation
): void {
  const permitted: Record<MarketingOperation, PlanState[]> = {
    publish: ["draft", "review", "failed", "attention"],
    pause: ["active", "paused", "attention"],
    resume: ["paused"],
    change_budget: ["active", "paused"],
    sync_metrics: ["paused", "active", "completed", "attention"],
    decision: ["paused", "active"],
  };
  if (!permitted[operation].includes(state))
    throw new ApplicationError("ACTION_NOT_ALLOWED");
}
