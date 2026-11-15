/** Operator-only verification; no browser routes, secrets or case payloads. */
import { PicPayChargebackSandbox } from './chargeback-sandbox.mjs';

const env = process.env;
if (env.GAIA_COMMERCE_MODE !== 'sandbox' ||
    env.GAIA_PICPAY_CHARGEBACK_SANDBOX_READ_ENABLED !== 'true') {
  process.stderr.write('CHARGEBACK_SANDBOX_PROBE_DISABLED\n');
  process.exitCode = 2;
} else {
  try {
    const result = await new PicPayChargebackSandbox({
      clientId: env.GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID,
      clientSecret: env.GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET,
    }).probeReadOnly();
    process.stdout.write(result.authorizedRead
      ? 'CHARGEBACK_SANDBOX_READ_CONFIRMED\n'
      : 'CHARGEBACK_SANDBOX_READ_NOT_CONFIRMED\n');
  } catch {
    process.stderr.write('CHARGEBACK_SANDBOX_READ_NOT_CONFIRMED\n');
    process.exitCode = 1;
  }
}
