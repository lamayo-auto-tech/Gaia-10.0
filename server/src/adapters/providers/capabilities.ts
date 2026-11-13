import { ApplicationError } from "../../domain/errors.js";
import { isAdConnection } from "./ad-connections.js";
import type { ProviderSecret } from "./gateway.js";

export const adOperations = [
  "account_discovery",
  "campaign_discovery",
  "local_validation",
  "provider_validation",
  "create_paused",
  "activate",
  "pause",
  "change_budget",
  "insights",
] as const;
export type AdOperation = (typeof adOperations)[number];
export type CampaignProvider = "meta" | "google_ads";
type InternalOperation = AdOperation | "resources" | "status";

// Implementation facts only: these do not grant account access or approval.
// New connection providers stay read-only until an adapter is explicitly added.
const campaignOperations: Record<
  CampaignProvider,
  readonly InternalOperation[]
> = {
  meta: [
    "campaign_discovery",
    "account_discovery",
    "local_validation",
    "create_paused",
    "activate",
    "pause",
    "change_budget",
    "insights",
    "resources",
    "status",
  ],
  google_ads: [...adOperations, "resources", "status"],
};

export function isCampaignProvider(
  provider: string
): provider is CampaignProvider {
  return provider === "meta" || provider === "google_ads";
}

export function supportsAdOperation(
  provider: string,
  operation: InternalOperation
) {
  if (operation === "campaign_discovery")
    return ["meta", "google_ads", "pinterest_ads"].includes(provider);
  if (isCampaignProvider(provider))
    return campaignOperations[provider].includes(operation);
  return (
    isAdConnection(provider) &&
    (operation === "account_discovery" || operation === "local_validation")
  );
}

export function requireCampaignProvider(
  provider: string
): asserts provider is CampaignProvider {
  if (!isCampaignProvider(provider))
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
}

export function requireCampaignAccess(
  secret: ProviderSecret,
  provider: string,
  operation: InternalOperation
) {
  requireCampaignProvider(provider);
  if (!supportsAdOperation(provider, operation))
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  if (secret.provider !== provider)
    throw new ApplicationError("RESOURCE_NOT_VERIFIED");
}
