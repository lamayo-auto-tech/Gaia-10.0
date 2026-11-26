import type { TransactionalEmailConfig } from "../../bootstrap/email.js";
import type { EmailChallengePurpose } from "../../modules/auth/email-challenge.js";
import { normalizedEmail } from "../../modules/auth/domain.js";

export interface SesTemplateRequest {
  FromEmailAddress: string;
  Destination: { ToAddresses: [string] };
  ConfigurationSetName: string;
  Content: { Template: { TemplateName: string; TemplateData: string } };
  EmailTags: [{ Name: "Project"; Value: "GAIA" }];
}

export type SesTransport = (
  request: SesTemplateRequest
) => Promise<{ MessageId?: string }>;

/** Transport must use the official SES client and ECS task credentials.
 * No SMTP secret, arbitrary template, recipient list or message body is accepted.
 * The caller owns rate limits, challenge persistence and retry policy.
 */
export class TransactionalEmail {
  constructor(
    private readonly config: TransactionalEmailConfig,
    private readonly send: SesTransport
  ) {}

  async deliver(purpose: EmailChallengePurpose, recipient: string, code: string) {
    if (
      (purpose !== "confirm-email" && purpose !== "reset-password") ||
      typeof code !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(code) ||
      Buffer.from(code, "base64url").toString("base64url") !== code
    )
      throw new Error("EMAIL_CHALLENGE_INVALID");
    const address = normalizedEmail(recipient);
    const request: SesTemplateRequest = {
      FromEmailAddress: this.config.from,
      Destination: { ToAddresses: [address] },
      ConfigurationSetName: this.config.configurationSet,
      Content: {
        Template: {
          TemplateName: purpose === "confirm-email"
            ? this.config.confirmTemplate
            : this.config.recoveryTemplate,
          TemplateData: JSON.stringify({ code }),
        },
      },
      EmailTags: [{ Name: "Project", Value: "GAIA" }],
    };
    try {
      const result = await this.send(request);
      if (typeof result.MessageId !== "string" || !result.MessageId.trim())
        throw new Error("EMAIL_PROVIDER_ACK_MISSING");
    } catch {
      // Never expose the SDK error, recipient, code, or request body.
      // A provider acknowledgement is not proof of inbox delivery.
      throw new Error("EMAIL_DELIVERY_UNCONFIRMED");
    }
  }
}
