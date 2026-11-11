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
    <section className="status-card" aria-label={title}>
      <h2>{title}</h2>
      {!result ? (
        <p role="status">Consultando estado real…</p>
      ) : result.ok ? (
        children(result.data)
      ) : (
        <div role="alert">
          <p className="error">{result.message}</p>
          {result.requestId && (
            <details>
              <summary>Informações para suporte</summary>
              <p className="request-id">Referência: {result.requestId}</p>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
