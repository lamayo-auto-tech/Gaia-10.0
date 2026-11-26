import { normalizedEmail } from "../modules/auth/domain.js";

export interface TransactionalEmailConfig {
  region: "sa-east-1";
  from: string;
  configurationSet: "gaia-18-transactional";
  confirmTemplate: "gaia-18-confirm-email";
  recoveryTemplate: "gaia-18-reset-password";
}

/** Configuration validation only; loading this object never sends an email. */
export function loadEmailConfig(
  env: NodeJS.ProcessEnv = process.env
): TransactionalEmailConfig | undefined {
  const enabled = env.GAIA_EMAIL_ENABLED ?? "false";
  if (enabled === "false") return;
  if (enabled !== "true") throw new Error("CONFIG_EMAIL_ENABLED_INVALID");
  let from: string;
  try {
    from = normalizedEmail(env.GAIA_SES_FROM ?? "");
  } catch {
    throw new Error("CONFIG_EMAIL_SENDER_INVALID");
  }
  if (
    env.AWS_REGION !== "sa-east-1" ||
    from !== "zeniqsautoma@gmail.com" ||
    env.GAIA_SES_CONFIGURATION_SET !== "gaia-18-transactional" ||
    env.GAIA_SES_CONFIRM_TEMPLATE !== "gaia-18-confirm-email" ||
    env.GAIA_SES_RECOVERY_TEMPLATE !== "gaia-18-reset-password"
  )
    throw new Error("CONFIG_EMAIL_PROFILE_UNAPPROVED");
  return {
    region: "sa-east-1",
    from,
    configurationSet: "gaia-18-transactional",
    confirmTemplate: "gaia-18-confirm-email",
    recoveryTemplate: "gaia-18-reset-password",
  };
}
