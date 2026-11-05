import createClient from "openapi-fetch";
import type { paths, components } from "./generated/schema";

const client = createClient<paths>({ baseUrl: "", credentials: "omit" });
export type Live = components["schemas"]["Live"];
export type Ready = components["schemas"]["Ready"];
export type Check<T> =
  { ok: true; data: T } | { ok: false; message: string; requestId?: string };

/** Read the operational endpoints independently, retaining typed dependency errors. */
export async function checkHealth(
  signal: AbortSignal
): Promise<{ live: Check<Live>; ready: Check<Ready> }> {
  async function live(): Promise<Check<Live>> {
    try {
      const { data, error } = await client.GET("/api/v1/health/live", {
        signal,
      });
      return data
        ? { ok: true, data }
        : {
            ok: false,
            message:
              error?.title ?? "A API não respondeu ao contrato esperado.",
            requestId: error?.request_id,
          };
    } catch {
      return {
        ok: false,
        message:
          "Não foi possível consultar a API. Verifique a conexão e tente novamente.",
      };
    }
  }
  async function ready(): Promise<Check<Ready>> {
    try {
      const { data, error } = await client.GET("/api/v1/health/ready", {
        signal,
      });
      return data
        ? { ok: true, data }
        : {
            ok: false,
            message:
              error?.title ?? "Não foi possível verificar as dependências.",
            requestId: error?.request_id,
          };
    } catch {
      return {
        ok: false,
        message:
          "Não foi possível verificar as dependências. Verifique a conexão e tente novamente.",
      };
    }
  }
  const [liveResult, readyResult] = await Promise.all([live(), ready()]);
  return { live: liveResult, ready: readyResult };
}
