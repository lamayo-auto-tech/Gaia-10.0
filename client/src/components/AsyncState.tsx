import { t } from "../i18n";
import type { Check } from "../api/http";

export function AsyncState<T>({
  title,
  result,
  children,
}: {
  title: string;
  result?: Check<T>;
  children: (value: T) => React.ReactNode;
}) {
  return (
    <section className="status-card" aria-label={t(title)}>
      <h2>{t(title)}</h2>
      {!result ? (
        <p role="status">{t("Consultando estado real…")}</p>
      ) : result.ok ? (
        children(result.data)
      ) : (
        <div role="alert">
          <p className="error">{t(result.message)}</p>
          {result.requestId && (
            <details>
              <summary>{t("Informações para suporte")}</summary>
              <p className="request-id">
                {t("Referência: ")}
                {result.requestId}
              </p>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
