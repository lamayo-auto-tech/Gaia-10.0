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

/** Spotify Ads API v3's required live schema could not be retrieved through the
 * environment proxy (CONNECT 403, 2026-11-13). The official agentic-tools
 * repository's examples do not establish the effective payloads, budget units,
 * asset processing, hierarchy-version binding or reporting coverage. Keep this
 * adapter explicit and closed until that contract is verified; an accessible
 * account alone does not establish a safe publication path.
 * Evidence: docs/ads/providers/SPOTIFY-ADS-2026-11-12.md.
 */
export class SpotifyPublisher implements NativePublisher {
  readonly provider = "spotify_ads" as const;
  readonly format = "unsupported";

  constructor(_gateway: ProviderGateway) {}

  validate(_input: unknown): NativeDraft {
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }

  async preflight(
    _secret: ProviderSecret,
    _draft: NativeDraft
  ): Promise<NativeAccount> {
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }

  async publish(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _send: NativeSend
  ): Promise<NativePublication> {
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }

  async control(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication,
    _action: "pause" | "resume" | "change_budget",
    _budgetMinor: string | null,
    _send: NativeSend
  ): Promise<void> {
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }

  async observe(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication
  ): Promise<NativeObservation> {
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }

  async metrics(
    _secret: ProviderSecret,
    _draft: NativeDraft,
    _publication: NativePublication,
    _from: string,
    _to: string
  ): Promise<NativeMetrics> {
    throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
  }
}
