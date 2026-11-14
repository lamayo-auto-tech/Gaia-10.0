import {
  STRIPE_API_VERSION,
  type StripeBillingConfig,
} from "../modules/billing/domain.js";
import { publicOrigin } from "./cloud.js";

/** No secret is needed in the local Windows application or unconfigured web app. */
export function loadBillingConfig(
  env: NodeJS.ProcessEnv = process.env
): StripeBillingConfig | undefined {
  const mode = env.GAIA_BILLING_MODE ?? "disabled";
  if (mode === "disabled") return;
  if (!["test", "live"].includes(mode))
    throw new Error("CONFIG_BILLING_MODE_INVALID");
  if (mode === "live" && env.GAIA_BILLING_LIVE_APPROVED !== "true")
    throw new Error("CONFIG_BILLING_LIVE_NOT_APPROVED");
  if ((env.STRIPE_API_VERSION ?? STRIPE_API_VERSION) !== STRIPE_API_VERSION)
    throw new Error("CONFIG_STRIPE_API_VERSION_UNSUPPORTED");
  const secretKey = env.STRIPE_SECRET_KEY ?? "",
    webhookSecret = env.STRIPE_WEBHOOK_SECRET ?? "",
    priceId = env.STRIPE_ACCESS_PRICE_ID ?? "",
    portalConfigurationId = env.STRIPE_PORTAL_CONFIGURATION_ID ?? "";
  if (
    !new RegExp("^(sk|rk)_" + mode + "_[A-Za-z0-9_]{12,}$").test(secretKey) ||
    !/^whsec_[A-Za-z0-9_]{16,}$/.test(webhookSecret)
  )
    throw new Error("CONFIG_STRIPE_SECRETS_INVALID");
  if (
    !/^price_[A-Za-z0-9]{6,200}$/.test(priceId) ||
    !/^bpc_[A-Za-z0-9]{6,200}$/.test(portalConfigurationId)
  )
    throw new Error("CONFIG_STRIPE_CATALOG_INVALID");
  const interval = env.STRIPE_ACCESS_INTERVAL;
  if (interval !== "month" && interval !== "year")
    throw new Error("CONFIG_STRIPE_INTERVAL_REQUIRED");
  if (!["true", "false"].includes(env.GAIA_ACCESS_INCLUDES_ADVERTISING ?? ""))
    throw new Error("CONFIG_BILLING_MODEL_REQUIRED");
  const seconds = Number(env.STRIPE_ENTITLEMENT_FRESH_SECONDS ?? "300");
  if (!Number.isInteger(seconds) || seconds < 60 || seconds > 900)
    throw new Error("CONFIG_BILLING_FRESHNESS_INVALID");
  return {
    mode: mode as "test" | "live",
    secretKey,
    webhookSecret,
    priceId,
    portalConfigurationId,
    interval,
    publicOrigin: publicOrigin(env.GAIA_PUBLIC_ORIGIN ?? ""),
    accessIncludesAdvertising: env.GAIA_ACCESS_INCLUDES_ADVERTISING === "true",
    entitlementFreshSeconds: seconds,
  };
}
