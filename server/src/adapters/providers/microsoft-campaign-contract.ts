import { ApplicationError } from "../../domain/errors.js";

/** Evidence: BingAds-Python-SDK c465f551530a93601307de7ee196b6befe813d08.
 * Contract helpers only. No network calls, capability registration or authorization.
 */
const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
function id(value: unknown): string {
  // The SDK models IDs as StrictStr. Never accept a rounded JSON Number.
  if (typeof value !== "string" || !/^[1-9]\d{0,18}$/.test(value))
    throw new ApplicationError("PROVIDER_UNAVAILABLE");
  if (BigInt(value) > 9223372036854775807n)
    throw new ApplicationError("PROVIDER_UNAVAILABLE");
  return value;
}
export interface MicrosoftAccountBinding {
  accountId: string;
  parentCustomerId: string;
}
/** Preserve the actual ParentCustomerId returned with the account. A name, ID
 * entered by the user, or another customer's token is not proof of this binding.
 */
export function microsoftAccountBinding(
  value: unknown
): MicrosoftAccountBinding {
  const account = record(value);
  return {
    accountId: id(account?.Id),
    parentCustomerId: id(account?.ParentCustomerId),
  };
}
export interface MicrosoftCampaignReceipt {
  index: number;
  externalCampaignId: string | null;
  outcome: "confirmed_id" | "reported_error" | "unknown";
}
/** Parse AddCampaigns' positional IDs and indexed partial errors conservatively.
 * A confirmed ID confirms neither paused configuration, moderation nor delivery.
 * A reported error alone is not a general proof that retrying a write is safe.
 */
export function microsoftCampaignReceipts(
  value: unknown,
  requestedCount: number
): MicrosoftCampaignReceipt[] {
  if (
    !Number.isInteger(requestedCount) ||
    requestedCount < 1 ||
    requestedCount > 100
  )
    throw new ApplicationError("INVALID_INPUT");
  const body = record(value);
  if (
    !body ||
    !Array.isArray(body.CampaignIds) ||
    body.CampaignIds.length !== requestedCount ||
    (body.PartialErrors !== undefined &&
      body.PartialErrors !== null &&
      !Array.isArray(body.PartialErrors))
  )
    throw new ApplicationError("PROVIDER_UNAVAILABLE");
  const errors = new Set<number>();
  for (const item of (body.PartialErrors ?? []) as unknown[]) {
    if (item === null) continue;
    const error = record(item);
    if (
      !error ||
      !Number.isInteger(error.Index) ||
      (error.Index as number) < 0 ||
      (error.Index as number) >= requestedCount
    )
      throw new ApplicationError("PROVIDER_UNAVAILABLE");
    errors.add(error.Index as number);
  }
  const ids = body.CampaignIds.map(value =>
    value === null ? null : id(value)
  );
  const counts = new Map<string, number>();
  for (const value of ids)
    if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
  return ids.map((externalCampaignId, index) => ({
    index,
    externalCampaignId,
    outcome:
      externalCampaignId !== null
        ? errors.has(index) || counts.get(externalCampaignId)! > 1
          ? "unknown"
          : "confirmed_id"
        : errors.has(index)
          ? "reported_error"
          : "unknown",
  }));
}
