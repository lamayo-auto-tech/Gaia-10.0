export const HELP_URLS: Readonly<
  Record<
    | "tiktok_ads"
    | "spotify_ads"
    | "pinterest_ads"
    | "microsoft_ads"
    | "linkedin_ads"
    | "snapchat_ads"
    | "amazon_ads"
    | "meta"
    | "whatsapp"
    | "picpay_pix_sandbox"
    | "google_oauth"
    | "google_developer_token"
    | "gemini"
    | "gemini_help"
    | "openai"
    | "anthropic"
    | "openai_billing"
    | "openai_limits",
    string
  >
>;
export function externalHelpUrl(value: unknown): string | null;
export function openExternalHelp(
  value: unknown,
  open: (url: string) => Promise<unknown>
): Promise<boolean>;
