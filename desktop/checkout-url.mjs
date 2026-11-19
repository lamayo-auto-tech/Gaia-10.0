// GAIA Windows 1.6: Stripe is the only permitted payment redirect.
// Payment URLs must come from an authenticated backend checkout session;
// URL validation alone is never authorization for payment or Premium.
export function trustedStripeWindowsCheckoutUrl(raw) {
  if (typeof raw !== "string" || raw.length > 8192) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" &&
      url.hostname === "checkout.stripe.com" &&
      !url.port && !url.username && !url.password &&
      url.pathname.startsWith("/c/pay/") &&
      !url.pathname.includes("..") && !url.search;
  } catch { return false; }
}
