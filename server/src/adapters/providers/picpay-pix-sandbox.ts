import { isIP } from "node:net";
import { ApplicationError } from "../../domain/errors.js";

/**
 * PicPay Pix integration boundary, strictly SANDBOX only.
 * Supports creating test QR codes and reading charge state. No production host,
 * public checkout route, webhook grants, or entitlement mutations.
 * Credentials must be injected by a server-side secret store, never by the UI.
 */
export const PICPAY_SANDBOX_ORIGIN = "https://ecommerce-api.svcp.ppay.me";

export interface PicPaySandboxCredentials {
  clientId: string;
  clientSecret: string;
}


/** A trusted backend must persist the unique reference and approved amount
 * before using this adapter. Never accept prices or merchantChargeId directly
 * from a browser; do not send these personal fields to logs.
 */
export interface PicPaySandboxChargeRequest {
  merchantChargeId: string;
  amountMinor: number;
  buyer: {
    name: string;
    email: string;
    documentCpf: string;
    mobileAreaCode: string;
    mobileNumber: string;
  };
  buyerIp: string;
}
export interface PicPaySandboxChargeCreated {
  merchantChargeId: string;
  amountMinor: number;
  status: "pending";
  qrCode: string;
}

export interface PixReconciliation {
  merchantChargeId: string;
  status: "paid" | "pending" | "unverified" | "reversed";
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
  if (v.originalAmount !== expectedMinor) return summary;
  // A verified reversal prevents further license issuance. The device
  // may still hold an offline token until its cryptographic expiry.
  if (
    v.chargeStatus === "REFUNDED" ||
    v.chargeStatus === "CHARGEBACK" ||
    (Number.isSafeInteger(v.refundedAmount) &&
      (v.refundedAmount as number) > 0)
  )
    return { ...summary, status: "reversed" };
  if (v.refundedAmount !== 0) return summary;
  if (v.chargeStatus !== "PAID")
    return {
      ...summary,
      status: v.chargeStatus === "PRE_AUTHORIZED" ? "pending" : "unverified",
    };
  if (!Array.isArray(v.transactions) || v.transactions.length !== 1)
    return summary;
  const tx = v.transactions[0] as Record<string, unknown> | null;
  if (
    tx?.paymentType === "PIX" &&
    tx.amount === expectedMinor &&
    tx.originalAmount === expectedMinor &&
    (tx.transactionStatus === "REFUNDED" ||
      tx.transactionStatus === "CHARGEBACK" ||
      tx.transactionStatus === "PARTIALLY_REFUNDED" ||
      (Number.isSafeInteger(tx.refundedAmount) &&
        (tx.refundedAmount as number) > 0))
  )
    return { ...summary, status: "reversed" };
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


  /**
   * Create a PIX test QR code on PicPay's sandbox host only.
   * No retries on ambiguous results. The caller MUST persist the unique
   * charge reference before invoking this API and reconcile through lookup.
   * This method never grants paid access or talks to the production host.
   */
  async createSandboxPixCharge(
    charge: PicPaySandboxChargeRequest
  ): Promise<PicPaySandboxChargeCreated> {
    const buyer = charge.buyer;
    if (
      !/^[a-zA-Z0-9-]{6,36}$/.test(charge.merchantChargeId) ||
      !Number.isSafeInteger(charge.amountMinor) ||
      charge.amountMinor < 1 ||
      charge.amountMinor > 1000000 ||
      !buyer ||
      typeof buyer.name !== "string" ||
      buyer.name.trim().length < 2 ||
      buyer.name.length > 100 ||
      !/^[\p{L} &\d]+$/u.test(buyer.name) ||
      typeof buyer.email !== "string" ||
      buyer.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(buyer.email) ||
      !/^\d{11}$/.test(buyer.documentCpf ?? "") ||
      !/^\d{2}$/.test(buyer.mobileAreaCode ?? "") ||
      !/^\d{8,9}$/.test(buyer.mobileNumber ?? "") ||
      isIP(charge.buyerIp ?? "") === 0
    )
      throw new ApplicationError("INVALID_INPUT");

    const token = await this.token();
    const body = {
      paymentSource: "GATEWAY",
      merchantChargeId: charge.merchantChargeId,
      customer: {
        name: buyer.name,
        email: buyer.email,
        documentType: "CPF",
        document: buyer.documentCpf,
        phone: {
          countryCode: "55",
          areaCode: buyer.mobileAreaCode,
          number: buyer.mobileNumber,
          type: "MOBILE",
        },
      },
      transactions: [{ amount: charge.amountMinor, pix: { expiration: 900 } }],
      deviceInformation: { ip: charge.buyerIp },
    };

    let response: Response;
    try {
      response = await this.transport(
        PICPAY_SANDBOX_ORIGIN + "/sandbox/v1/charge/pix",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: {
            Accept: "application/json",
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        }
      );
    } catch {
      // A timeout may mean the provider created the charge. Never retry POST
      // blindly; query by merchantChargeId from the durable payment ledger.
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    }
    let data: Record<string, unknown>;
    try {
      data = await responseObject(response);
    } catch {
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    }
    const tx =
      Array.isArray(data.transactions) && data.transactions.length === 1
        ? (data.transactions[0] as Record<string, unknown>)
        : null;
    const pix =
      tx?.pix && typeof tx.pix === "object"
        ? (tx.pix as Record<string, unknown>)
        : null;
    if (
      data.merchantChargeId !== charge.merchantChargeId ||
      data.chargeStatus !== "PRE_AUTHORIZED" ||
      data.amount !== charge.amountMinor ||
      data.originalAmount !== charge.amountMinor ||
      data.refundedAmount !== 0 ||
      !tx ||
      tx.paymentType !== "PIX" ||
      tx.amount !== charge.amountMinor ||
      tx.refundedAmount !== 0 ||
      !pix ||
      typeof pix.qrCode !== "string" ||
      pix.qrCode.length < 20 ||
      pix.qrCode.length > 4096
    )
      throw new ApplicationError("BILLING_RECONCILIATION_REQUIRED");
    return {
      merchantChargeId: charge.merchantChargeId,
      amountMinor: charge.amountMinor,
      status: "pending",
      qrCode: pix.qrCode,
    };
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
