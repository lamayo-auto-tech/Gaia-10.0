import type { ProviderSecret } from "./gateway.js";

export type NativeProvider =
  | "pinterest_ads"
  | "microsoft_ads"
  | "tiktok_ads"
  | "amazon_ads"
  | "linkedin_ads"
  | "snapchat_ads"
  | "spotify_ads";
export interface NativeDraft {
  provider: NativeProvider;
  format: string;
  accountId: string;
  name: string;
  currency: string;
  /** Conservative reservation in currency minor units; lifetime budgets reserve their full amount. */
  dailyBudgetMinor: string;
  reservedBudgetMinor?: string;
  configuration: Record<string, unknown>;
}
export interface NativeAccount {
  id: string;
  currency: string;
  timeZone: string;
}
export interface NativeReceipt {
  externalId: string;
  kind: string;
  parentId?: string;
  configuredState?: "paused" | "active" | "unknown";
}
export interface NativeIntent {
  key: string;
  /** No credentials, headers, arbitrary URLs or unfiltered provider responses. */
  request: Record<string, unknown>;
}
export type NativeSend = (
  intent: NativeIntent,
  send: (
    acknowledge?: (receipt: NativeReceipt) => Promise<void>
  ) => Promise<NativeReceipt>
) => Promise<NativeReceipt>;
export interface NativePublication {
  campaignId: string;
  resources: NativeReceipt[];
}
export interface NativeObservation {
  configuration: "paused" | "active" | "completed" | "unknown";
  dailyBudgetMinor: string | null;
}
export interface NativeMetrics {
  impressions: string;
  clicks: string;
  costMicros: string | null;
  currency: string;
  timeZone: string | null;
  unavailableFields?: string[];
  complete: boolean;
}
export type NativeReportResult =
  { state: "pending" } | { state: "complete"; metrics: NativeMetrics };
export interface NativePublisher {
  reportingTimeZone?: string | null;
  validateReportWindow?(from: string, to: string): void;
  requestReport?(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    from: string,
    to: string,
    send: NativeSend
  ): Promise<NativeReceipt>;
  collectReport?(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    ticket: NativeReceipt,
    from: string,
    to: string,
    account: NativeAccount
  ): Promise<NativeReportResult>;

  provider: NativeProvider;
  format: string;
  validate(input: unknown): NativeDraft;
  preflight(
    secret: ProviderSecret,
    draft: NativeDraft,
    action?: string
  ): Promise<NativeAccount>;
  publish(
    secret: ProviderSecret,
    draft: NativeDraft,
    send: NativeSend
  ): Promise<NativePublication>;
  control(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    action: "pause" | "resume" | "change_budget",
    budgetMinor: string | null,
    send: NativeSend
  ): Promise<void>;
  observe(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication
  ): Promise<NativeObservation>;
  metrics(
    secret: ProviderSecret,
    draft: NativeDraft,
    publication: NativePublication,
    from: string,
    to: string
  ): Promise<NativeMetrics>;
}
