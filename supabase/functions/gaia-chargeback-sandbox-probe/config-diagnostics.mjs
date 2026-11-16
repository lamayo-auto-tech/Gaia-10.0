/**
 * Returns names of invalid sandbox configuration settings, never their values.
 * Used only in trusted server-side logs; never include in a public API response.
 */
export function invalidSandboxSettings({ enabled, mode, operator, clientId, clientSecret }) {
  const missing = [];
  if (enabled !== 'true') missing.push('GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED');
  if (mode !== 'sandbox') missing.push('GAIA_COMMERCE_MODE');
  if (typeof operator !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(operator))
    missing.push('GAIA_CHARGEBACK_SANDBOX_PROBE_KEY');
  if (typeof clientId !== 'string' || !/^[A-Za-z0-9_-]{12,200}$/.test(clientId))
    missing.push('GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID');
  if (typeof clientSecret !== 'string' || !/^[A-Za-z0-9_]{16,200}$/.test(clientSecret))
    missing.push('GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET');
  return missing;
}
