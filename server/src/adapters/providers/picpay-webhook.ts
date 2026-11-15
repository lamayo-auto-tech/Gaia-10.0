import { createHash, timingSafeEqual } from "node:crypto";
import { ApplicationError } from "../../domain/errors.js";

export interface PicPayChargeNotification {
  merchantChargeId: string;
}

/**
 * Validate the PicPay Enterprises webhook Authorization token without
 * exposing buyer data or trusting an unsolicited "PAID" status.
 *
 * The returned reference is an untrusted hint to query the authenticated
 * PicPay API against a persisted, tenant-scoped charge in a future worker.
 * This utility never grants subscription access or issues charges.
 */
export function verifyPicPayNotification(
  authorization: unknown,
  eventType: unknown,
  payload: unknown,
  expectedSecret: string
): PicPayChargeNotification {
  if (
    typeof expectedSecret !== "string" ||
    expectedSecret.length < 16 ||
    expectedSecret.length > 2048 ||
    typeof authorization !== "string" ||
    authorization.length < 16 ||
    authorization.length > 2048
  )
    throw new ApplicationError("BILLING_WEBHOOK_INVALID");
  const one = createHash("sha256").update(authorization).digest();
  const two = createHash("sha256").update(expectedSecret).digest();
  if (!timingSafeEqual(one, two) || eventType !== "TransactionUpdateMessage")
    throw new ApplicationError("BILLING_WEBHOOK_INVALID");

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    (payload as Record<string, unknown>).type !== "PAYMENT"
  )
    throw new ApplicationError("BILLING_WEBHOOK_INVALID");
  const data = (payload as Record<string, unknown>).data;
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new ApplicationError("BILLING_WEBHOOK_INVALID");
  const id = (data as Record<string, unknown>).merchantChargeId;
  if (typeof id !== "string" || !/^[a-zA-Z0-9-]{6,36}$/.test(id))
    throw new ApplicationError("BILLING_WEBHOOK_INVALID");

  return { merchantChargeId: id };
}
