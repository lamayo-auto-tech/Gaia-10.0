import { ApplicationError } from "../../domain/errors.js";
import type { ProviderGateway, ProviderSecret } from "./gateway.js";
import type {
  NativeAccount,
  NativeDraft,
  NativeMetrics,
  NativeObservation,
  NativePublication,
  NativePublisher,
  NativeSend,
} from "./native-types.js";

// The account lookup contract does not establish the native campaign hierarchy contract.
// This diagnostic is evidence of missing contracts, never an enabled capability.
export const snapchatNativeContractBlocker = {
  state: "blocked",
  reason: "NATIVE_CONTRACT_UNVERIFIED",
  source: "https://developers.snap.com/api/marketing-api/Ads-API/campaigns",
  sourceAccess: "CONNECT_403_BEFORE_DOCUMENT_RESPONSE",
  alternativeSource: "https://github.com/Snapchat",
  alternativeResult:
    "No current official campaign schema was obtained; the marketing-api, snap-marketing-api and snap-marketing-api-python repository probes returned repository not found.",
  missingContracts: [
    "Campaign, Ad Squad, Creative and Ad request/response schemas and current API contract",
    "Account/organization ownership, permissions and selected resource validation",
    "Supported objectives/formats, targeting and disabled/paused creation at every delivery level",
    "Budget/bid/spend currency units, supported currencies, schedule and timezone semantics",
    "Media content constraints, upload and processing readiness for each supported format",
    "Per-item success/errors, confirmed resource receipts, uncertain-write reconciliation and idempotency",
    "Pause/resume/budget update schemas and owned hierarchy observation",
    "Campaign reporting query/response schemas, exact spend units, window and completeness",
  ],
  blockedOperations: [
    "preflight",
    "campaigns",
    "groups",
    "ads",
    "resources",
    "pause",
    "resume",
    "change_budget",
    "observe",
    "metrics",
  ],
} as const;

function invalid(): never {
  throw new ApplicationError("INVALID_INPUT");
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    invalid();
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) invalid();
  // Only JSON-like data properties are accepted; do not execute input getters.
  if (
    Reflect.ownKeys(value).some(key => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return (
        typeof key !== "string" ||
        !descriptor?.enumerable ||
        !("value" in descriptor)
      );
    })
  )
    invalid();
  return value as Record<string, unknown>;
}

function blocked(): never {
  throw new ApplicationError("CAPABILITY_NOT_SUPPORTED", {
    provider: "snapchat_ads",
    reason: "NATIVE_CONTRACT_UNVERIFIED",
  });
}

export class SnapchatPublisher implements NativePublisher {
  readonly provider = "snapchat_ads" as const;
  // Sentinel only: no real format is accepted or advertised.
  readonly format = "unsupported";

  constructor(_gateway: ProviderGateway) {}

  validate(input: unknown): NativeDraft {
    const draft = record(input);
    const fields = [
      "provider",
      "format",
      "accountId",
      "name",
      "currency",
      "dailyBudgetMinor",
      "configuration",
    ];
    if (
      Object.keys(draft).length !== fields.length ||
      fields.some(key => !Object.hasOwn(draft, key)) ||
      draft.provider !== this.provider ||
      typeof draft.format !== "string" ||
      !/^[a-z0-9_-]{1,100}$/.test(draft.format) ||
      typeof draft.accountId !== "string" ||
      !/^[A-Za-z0-9:._-]{1,200}$/.test(draft.accountId) ||
      typeof draft.name !== "string" ||
      !draft.name.trim() ||
      draft.name.length > 255 ||
      typeof draft.currency !== "string" ||
      !/^[A-Z]{3}$/.test(draft.currency) ||
      // Preserve integer minor units as strings. No guessed native conversion.
      typeof draft.dailyBudgetMinor !== "string" ||
      !/^[1-9]\d{0,29}$/.test(draft.dailyBudgetMinor)
    )
      invalid();
    record(draft.configuration);
    // Envelope validity cannot establish a native objective, format or payload.
    return blocked();
  }

  async preflight(
    _secret: ProviderSecret,
    _draft: NativeDraft
  ): Promise<NativeAccount> {
    return blocked();
  }

  async publish(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _send: NativeSend
  ): Promise<NativePublication> {
    return blocked();
  }

  async control(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication,
    _action: "pause" | "resume" | "change_budget",
    _budgetMinor: string | null,
    _send: NativeSend
  ): Promise<void> {
    return blocked();
  }

  async observe(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication
  ): Promise<NativeObservation> {
    return blocked();
  }

  async metrics(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication,
    _from: string,
    _to: string
  ): Promise<NativeMetrics> {
    return blocked();
  }
}
