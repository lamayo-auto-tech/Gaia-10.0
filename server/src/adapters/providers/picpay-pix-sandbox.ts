import { ApplicationError } from "../../domain/errors.js";

/**
 * PicPay Pix integration boundary, intentionally limited to SANDBOX reads.
 * No production host, payment creation, webhook grants, or entitlement mutations.
 * Credentials must be injected by a server-side secret store, never by the UI.
 */
export const PICPAY_SANDBOX_ORIGIN = "https://ecommerce-api.svcp.ppay.me";

export interface PicPaySandboxCredentials {
  clientId: string;
  clientSecret: string;
}

export interface PixReconciliation {
  merchantChargeId: string;
  status: "paid" | "pending" | "unverified";
  amountMinor: number;
}

/**
 * A webhook or screenshot must never be trusted as a settlement receipt.
 * A read from the authenticated PicPay API is necessary, but not sufficient:
 * a future billing ledger must also bind the reference to the right tenant,
 * time period, amount, and unique transaction before granting any access.
 */
export function reconcilePicPayPix(
  data: unknown,
  reference: string,
  expectedMinor: number
): PixReconciliation {
  if (
    !/^[a-zA-Z0-9-]{6,36}$/.test(reference) ||
    !Number.isSafeInteger(expectedMinor) ||
    expectedMinor <= 0
  )
    throw new ApplicationError("INVALID_INPUT");

  const summary: PixReconciliation = {
    merchantChargeId: reference,
    status: "unverified",
    amountMinor: expectedMinor,
  };
  if (!data || typeof data !== "object") return summary;
  const v = data as Record<string, unknown>;
  if (v.merchantChargeId !== reference) return summary;
  if (!Number.isSafeInteger(v.amount) || v.amount !== expectedMinor)
    return summary;
  if (v.originalAmount !== expectedMinor || v.refundedAmount !== 0)
    return summary;
  if (v.chargeStatus !== "PAID")
    return {
      ...summary,
      status: v.chargeStatus === "PRE_AUTHORIZED" ? "pending" : "unverified",
    };
  if (!Array.isArray(v.transactions) || v.transactions.length !== 1)
    return summary;
  const tx = v.transactions[0] as Record<string, unknown> | null;
  if (
    !tx ||
    tx.paymentType !== "PIX" ||
    tx.transactionStatus !== "PAID" ||
    tx.amount !== expectedMinor ||
    tx.originalAmount !== expectedMinor ||
    tx.refundedAmount !== 0 ||
    typeof tx.transactionId !== "string" ||
    !tx.transactionId ||
    !tx.pix ||
    typeof tx.pix !== "object" ||
    typeof (tx.pix as Record<string, unknown>).endToEndId !== "string" ||
    !(tx.pix as Record<string, unknown>).endToEndId
  )
    return summary;
  return { ...summary, status: "paid" };
}

async function responseObject(
  response: Response
): Promise<Record<string, unknown>> {
  if (
    !response.ok ||
    Number(response.headers.get("content-length") ?? 0) > 65536
  )
    throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
  let data: unknown;
  try {
    const text = await response.text();
    if (text.length > 65536) throw new Error("too large");
    data = JSON.parse(text);
  } catch {
    throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
  return data as Record<string, unknown>;
}

export class PicPayPixSandbox {
  private cached?: { token: string; until: number };
  private tokenRequest?: Promise<string>;

  constructor(
    private readonly credentials: PicPaySandboxCredentials,
    private readonly transport: typeof fetch = fetch
  ) {
    if (
      !/^[a-zA-Z0-9_-]{4,200}$/.test(credentials.clientId) ||
      !/^[a-zA-Z0-9_]{4,200}$/.test(credentials.clientSecret)
    )
      throw new ApplicationError("INVALID_INPUT");
  }

  private async token(): Promise<string> {
    if (this.cached && this.cached.until > Date.now() + 15000)
      return this.cached.token;
    if (this.tokenRequest) return this.tokenRequest;
    this.tokenRequest = (async () => {
      let response: Response;
      try {
        response = await this.transport(
          PICPAY_SANDBOX_ORIGIN + "/sandbox/oauth2/token",
          {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(10000),
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              grant_type: "client_credentials",
              client_id: this.credentials.clientId,
              client_secret: this.credentials.clientSecret,
            }),
          }
        );
      } catch {
        throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
      }
      const data = await responseObject(response);
      if (
        typeof data.access_token !== "string" ||
        !/^[a-zA-Z0-9_+./=-]{20,4096}$/.test(data.access_token) ||
        typeof data.expires_in !== "number" ||
        !Number.isSafeInteger(data.expires_in) ||
        data.expires_in <= 0 ||
        data.expires_in > 3600 ||
        data.token_type !== "Bearer"
      )
        throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
      this.cached = {
        token: data.access_token,
        until: Date.now() + data.expires_in * 1000,
      };
      return data.access_token;
    })();
    try {
      return await this.tokenRequest;
    } finally {
      this.tokenRequest = undefined;
    }
  }

  async lookup(
    merchantChargeId: string,
    expectedMinor: number
  ): Promise<PixReconciliation> {
    if (
      !/^[a-zA-Z0-9-]{6,36}$/.test(merchantChargeId) ||
      !Number.isSafeInteger(expectedMinor) ||
      expectedMinor <= 0
    )
      throw new ApplicationError("INVALID_INPUT");
    const token = await this.token();
    let response: Response;
    try {
      response = await this.transport(
        PICPAY_SANDBOX_ORIGIN +
          "/sandbox/v1/charge/" +
          encodeURIComponent(merchantChargeId),
        {
          method: "GET",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: {
            Accept: "application/json",
            Authorization: "Bearer " + token,
          },
        }
      );
    } catch {
      throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
    }
    return reconcilePicPayPix(
      await responseObject(response),
      merchantChargeId,
      expectedMinor
    );
  }
}
