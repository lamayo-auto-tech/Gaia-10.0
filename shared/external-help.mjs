// Fixed product help destinations, shared by the renderer and desktop shell.
// Keep arbitrary renderer URLs, tokens and URL query strings out of the OS browser.
export const HELP_URLS = Object.freeze({
  gaia_account_support: "https://wa.me/5521975867586",
  gaia_release_page: "https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/",
  gaia_commercial_terms: "https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/termos-contratacao.html",
  tiktok_ads: "https://business-api.tiktok.com/portal/docs",
  spotify_ads: "https://developer.spotify.com/documentation/ads-api",
  pinterest_ads: "https://developers.pinterest.com/docs/api/v5/",
  microsoft_ads:
    "https://learn.microsoft.com/advertising/guides/authentication-oauth",
  linkedin_ads:
    "https://learn.microsoft.com/linkedin/marketing/integrations/ads/",
  snapchat_ads:
    "https://developers.snap.com/api/marketing-api/Ads-API/ad-accounts",
  amazon_ads:
    "https://advertising.amazon.com/API/docs/en-us/reference/2/profiles",
  meta: "https://developers.facebook.com/docs/marketing-api/get-started/",
  whatsapp:
    "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/",
  picpay_pix_sandbox:
    "https://developers-business.picpay.com/pix/docs/sandbox/credentials",
  google_oauth:
    "https://developers.google.com/google-ads/api/docs/oauth/overview",
  google_developer_token:
    "https://developers.google.com/google-ads/api/docs/get-started/dev-token",
  gemini: "https://aistudio.google.com/api-keys",
  gemini_help: "https://ai.google.dev/gemini-api/docs/api-key",
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  openai_billing:
    "https://platform.openai.com/settings/organization/billing/overview",
  openai_limits: "https://platform.openai.com/settings/organization/limits",
});
const allowed = new Set(Object.values(HELP_URLS));
export function externalHelpUrl(value) {
  try {
    if (typeof value !== "string") return null;
    const target = new URL(value);
    return target.protocol === "https:" &&
      !target.username &&
      !target.password &&
      !target.search &&
      !target.hash &&
      allowed.has(target.href)
      ? target.href
      : null;
  } catch {
    return null;
  }
}
export async function openExternalHelp(value, open) {
  const target = externalHelpUrl(value);
  if (!target) return false;
  try {
    await open(target);
    return true;
  } catch {
    return false;
  }
}
