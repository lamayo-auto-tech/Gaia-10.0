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
