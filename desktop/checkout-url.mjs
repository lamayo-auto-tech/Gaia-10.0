// A hosted payment link may be opened only after GAIA has received it
// from its authenticated backend. Never accept arbitrary external URLs.
export function trustedPicPayCheckoutUrl(raw) {
  if (typeof raw !== "string" || raw.length > 4096) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" &&
      u.hostname === "app.picpay.com" &&
      u.port === "" && !u.username && !u.password && !u.hash &&
      u.pathname.startsWith("/checkout/");
  } catch { return false; }
}

/** Evaluation channel: allow Stripe-hosted Checkout only.
 * The link MUST come from an authenticated server order. URL validation
 * is defense in depth, not proof of financial settlement.
 */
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
