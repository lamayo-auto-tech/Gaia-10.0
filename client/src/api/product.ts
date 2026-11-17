import { getLocale } from "../i18n";
import { userMessage } from "./messages";
import { commercialBearer } from "../features/commerceAccess";
import type { components } from "./generated/schema";
export type Schemas = components["schemas"];
export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly requestId?: string,
    readonly fields?: Record<string, string>,
    readonly retryAfterSeconds?: number
  ) {
    super(message);
  }
}
export function retryAfter(
  value: string | null,
  now = Date.now()
): number | undefined {
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds, 86400)
    : undefined;
}
let current: Schemas["Session"] | undefined;
let refreshFlight: Promise<Schemas["Session"]> | undefined;
export async function currentAccess() {
  if (current && Date.parse(current.accessExpiresAt) < Date.now() + 60000)
    await restoreSession();
  return current?.accessToken ?? "";
}
export function setSession(value: Schemas["Session"] | undefined) {
  current = value;
}
export async function raw<Name extends keyof Schemas>(
  path: string,
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<Schemas[Name]> {
  let response: Response;
  try {
    response = await fetch("/api/v1" + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
        ...(commercialBearer()?{"X-Gaia-Commerce-Token":commercialBearer()}:{}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(65000),
    });
  } catch {
    throw new ApiError(
      "Não foi possível concluir a conexão. Confira sua internet e tente novamente.",
      "NETWORK_ERROR"
    );
  }
  if (response.status === 204) return undefined as unknown as Schemas[Name];
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new ApiError(
      "A aplicação recebeu uma resposta inesperada. Tente novamente.",
      "INVALID_RESPONSE"
    );
  }
  if (!response.ok) {
    const p = result as Partial<Schemas["Problem"]>;
    throw new ApiError(
      userMessage(p.code),
      p.code ?? "REQUEST_FAILED",
      p.request_id,
      p.field_errors,
      retryAfter(response.headers.get("Retry-After"))
    );
  }
  return result as Schemas[Name];
}
export async function restoreSession() {
  if (!refreshFlight)
    refreshFlight = (async () => {
      const proof = await raw<"SessionProof">("/auth/session");
      const s = await raw<"Session">(
        "/auth/refresh",
        "POST",
        {},
        { "X-CSRF-Token": proof.csrfToken }
      );
      setSession(s);
      return s;
    })().finally(() => {
      refreshFlight = undefined;
    });
  return refreshFlight;
}
export async function api<Name extends keyof Schemas>(
  path: string,
  method = "GET",
  body?: unknown,
  key?: string
) {
  if (!current)
    throw new ApiError("Entre na sua conta para continuar.", "SESSION_EXPIRED");
  if (Date.parse(current.accessExpiresAt) < Date.now() + 60000)
    await restoreSession();
  return raw<Name>(path, method, body, {
    Authorization: "Bearer " + current!.accessToken,
    ...(method === "GET"
      ? {}
      : { "Idempotency-Key": key ?? crypto.randomUUID() }),
  }).catch(error => {
    if (error instanceof ApiError && error.code === "SESSION_EXPIRED") {
      setSession(undefined);
      window.dispatchEvent(new Event("gaia-session-expired"));
    }
    throw error;
  });
}
export const money = (minor: string, currency: string) =>
  new Intl.NumberFormat(getLocale(), { style: "currency", currency }).format(
    Number(minor) / 100
  );
export function minorUnits(value: string) {
  if (!/^\d{1,10}([.,]\d{1,2})?$/.test(value))
    throw new ApiError(
      "Informe o orçamento em reais, por exemplo 250,00.",
      "INVALID_INPUT"
    );
  const [whole, fraction = ""] = value.split(/[.,]/);
  return (BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"))).toString();
}
