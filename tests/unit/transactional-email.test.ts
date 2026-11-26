import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { loadEmailConfig } from "../../server/src/bootstrap/email.js";
import {
  TransactionalEmail,
  type SesTemplateRequest,
} from "../../server/src/adapters/providers/transactional-email.js";

const config = loadEmailConfig({
  GAIA_EMAIL_ENABLED: "true",
  AWS_REGION: "sa-east-1",
  GAIA_SES_FROM: "zeniqsautoma@gmail.com",
  GAIA_SES_CONFIGURATION_SET: "gaia-18-transactional",
  GAIA_SES_CONFIRM_TEMPLATE: "gaia-18-confirm-email",
  GAIA_SES_RECOVERY_TEMPLATE: "gaia-18-reset-password",
})!;

test("email adapter restricts templates, one recipient and project tags", async () => {
  const requests: SesTemplateRequest[] = [];
  const service = new TransactionalEmail(config, async request => {
    requests.push(request);
    return { MessageId: "fixture-ack" };
  });
  const code = randomBytes(32).toString("base64url");
  await service.deliver("confirm-email", " Person@example.com ", code);
  await service.deliver("reset-password", "person@example.com", code);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0], {
    FromEmailAddress: config.from,
    Destination: { ToAddresses: ["person@example.com"] },
    ConfigurationSetName: config.configurationSet,
    Content: {
      Template: {
        TemplateName: config.confirmTemplate,
        TemplateData: JSON.stringify({ code }),
      },
    },
    EmailTags: [{ Name: "Project", Value: "GAIA" }],
  });
  assert.equal(requests[1]?.Content.Template.TemplateName, config.recoveryTemplate);
  await assert.rejects(service.deliver("confirm-email", "a@example.com,b@example.com", code));
  await assert.rejects(service.deliver("confirm-email", "person@example.com", "short"));
  assert.equal(requests.length, 2);
});

test("email adapter hides provider errors and rejects missing acknowledgements", async () => {
  const code = randomBytes(32).toString("base64url");
  for (const send of [
    async () => { throw new Error("private-provider-error " + code); },
    async () => ({}),
  ]) {
    const service = new TransactionalEmail(config, send);
    await assert.rejects(
      service.deliver("reset-password", "person@example.com", code),
      { message: "EMAIL_DELIVERY_UNCONFIRMED" }
    );
  }
});
