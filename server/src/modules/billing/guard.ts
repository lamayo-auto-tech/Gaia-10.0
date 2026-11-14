import type { Tenant } from "../../adapters/postgres/transactions.js";
import { ApplicationError } from "../../domain/errors.js";
import { billingAccess, type BillingProjection } from "./domain.js";

/** Rechecked on review, confirmation and each write, inside the existing tenant boundary. */
export async function requireBillingAccess(t: Tenant) {
  const row = (
    await t.client.query<{ projection: BillingProjection | null }>(
      "SELECT gaia_business.billing_projection($1) AS projection",
      [t.workspaceId]
    )
  ).rows[0]?.projection;
  if (!row) throw new ApplicationError("NOT_FOUND");
  const access = billingAccess(row);
  if (access.publishing) return;
  throw new ApplicationError(
    access.reason === "not_configured"
      ? "BILLING_NOT_CONFIGURED"
      : access.reason === "sync_pending"
        ? "BILLING_SYNC_PENDING"
        : access.reason === "reconciliation_required"
          ? "BILLING_RECONCILIATION_REQUIRED"
          : "BILLING_ACCESS_REQUIRED"
  );
}
