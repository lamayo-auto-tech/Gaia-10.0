import test from "node:test";
import assert from "node:assert/strict";
import { loadEmailConfig } from "../../server/src/bootstrap/email.js";

const approved = {
  GAIA_EMAIL_ENABLED: "true",
  AWS_REGION: "sa-east-1",
  GAIA_SES_FROM: "zeniqsautoma@gmail.com",
  GAIA_SES_CONFIGURATION_SET: "gaia-18-transactional",
  GAIA_SES_CONFIRM_TEMPLATE: "gaia-18-confirm-email",
  GAIA_SES_RECOVERY_TEMPLATE: "gaia-18-reset-password",
};

test("transactional email remains disabled unless explicitly configured", () => {
  assert.equal(loadEmailConfig({}), undefined);
  assert.equal(loadEmailConfig({ GAIA_EMAIL_ENABLED: "false" }), undefined);
  assert.equal(loadEmailConfig(approved)?.region, "sa-east-1");
  assert.equal(loadEmailConfig(approved)?.from, approved.GAIA_SES_FROM);
  for (const override of [
    { GAIA_EMAIL_ENABLED: "yes" },
    { AWS_REGION: "us-east-1" },
    { GAIA_SES_FROM: "unapproved@example.com" },
    { GAIA_SES_FROM: "invalid" },
    { GAIA_SES_CONFIGURATION_SET: "" },
    { GAIA_SES_CONFIRM_TEMPLATE: "unknown" },
    { GAIA_SES_RECOVERY_TEMPLATE: "gaia-18-confirm-email" },
  ]) {
    assert.throws(() => loadEmailConfig({ ...approved, ...override }));
  }
});
