import { t, getLocale, decimalSeparator } from "../i18n";
function counter(value: unknown) {
  return typeof value === "string" && /^\d{1,80}$/.test(value)
    ? BigInt(value).toLocaleString(getLocale())
    : t("Indisponível");
}
function cost(value: unknown, currency: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{1,80}$/.test(value) ||
    typeof currency !== "string"
  )
    return t("Indisponível");
  const amount = BigInt(value),
    whole = (amount / 1000000n).toLocaleString(getLocale());
  const minimum = currency === "JPY" || currency === "KRW" ? 0 : 2,
    fraction = (amount % 1000000n)
      .toString()
      .padStart(6, "0")
      .replace(/0+$/, "")
      .padEnd(minimum, "0");
  return (
    whole + (fraction ? decimalSeparator() + fraction : "") + " " + currency
  );
}
export default function NativeMetricsSummary({
  metrics,
  provider,
}: {
  metrics: Record<string, unknown>;
  provider: string;
}) {
  return (
    <>
      <dl>
        <dt>{t("Impressões")}</dt>
        <dd>{counter(metrics.impressions)}</dd>
        <dt>{provider === "snapchat_ads" ? "Swipe-ups" : t("Cliques")}</dt>
        <dd>{counter(metrics.clicks)}</dd>
        <dt>{t("Gasto informado")}</dt>
        <dd>{cost(metrics.costMicros, metrics.currency)}</dd>
        <dt>{t("Fuso do relatório")}</dt>
        <dd>
          {typeof metrics.timeZone === "string"
            ? metrics.timeZone
            : t("Indisponível")}
        </dd>
      </dl>
      <p className="muted">
        {t(
          "Valores informados pela plataforma e sujeitos a atualização. A coleta não confirma o faturamento final."
        )}
      </p>
    </>
  );
}
