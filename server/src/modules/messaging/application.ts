import {
  randomUUID,
  randomBytes,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import type { components } from "../../../../shared/contracts/generated/schema.js";
import type { Actor, Tenant } from "../../adapters/postgres/transactions.js";
import { Vault, type Envelope } from "../../adapters/security/vault.js";
import {
  ProviderFailure,
  type ProviderSecret,
} from "../../adapters/providers/gateway.js";
import { record, string } from "../../adapters/providers/resources.js";
import { ApplicationError } from "../../domain/errors.js";
import { uuid } from "../auth/domain.js";
import { Execution } from "../marketing/execution.js";
type S = components["schemas"];
interface ContactRow {
  id: string;
  name: string;
  phone: Envelope;
  phone_hash: string;
  version: number;
  opt_in: boolean;
  consent_source: string;
  consent_at: Date;
  allow_approvals: boolean;
  approver_user_id: string;
  created_at: Date;
}
interface TemplateRow {
  id: string;
  name: string;
  language: string;
  body: string;
  parameter_count: number;
  credential_version: number;
}
interface Payload {
  integrationId: string;
  contactId: string;
  integrationVersion: number;
  credentialVersion: number;
  contactVersion: number;
  policyVersion: number;
  template: S["MessageTemplate"];
  parameters: Envelope;
  parametersContextId: string;
  expiresAt: string;
  channelApprovalId: string | null;
}
interface NotificationRow {
  workspace_id: string;
  id: string;
  contact_id: string;
  integration_id: string;
  actor_id: string;
  session_id: string;
  state: S["Notification"]["state"];
  external_id: string | null;
  code: string | null;
  created_at: Date;
  updated_at: Date;
  lease_token: string;
  payload: Payload;
}
const dto = (r: NotificationRow): S["Notification"] => ({
  id: r.id,
  contactId: r.contact_id,
  integrationId: r.integration_id,
  state: r.state,
  code: r.code,
  externalId: r.external_id,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});
const templateDto = (r: TemplateRow): S["MessageTemplate"] => ({
  id: r.id,
  name: r.name,
  language: r.language,
  body: r.body,
  parameterCount: r.parameter_count,
});
export class Messaging {
  constructor(
    private readonly execution: Execution,
    private readonly vault: Vault
  ) {}
  get store() {
    return this.execution.store;
  }
  private phoneContext(workspaceId: string, id: string) {
    return { workspaceId, id };
  }
  private contactDto(workspace: string, r: ContactRow): S["Contact"] {
    return {
      id: r.id,
      name: r.name,
      phone: this.vault.open(
        "contact-phone",
        this.phoneContext(workspace, r.id),
        r.phone
      ),
      version: r.version,
      optIn: r.opt_in,
      consentSource: r.consent_source,
      consentAt: r.consent_at.toISOString(),
      allowApprovals: r.allow_approvals,
      createdAt: r.created_at.toISOString(),
    };
  }
  async contact(t: Tenant, id: string) {
    const row = (
      await t.client.query<ContactRow>(
        "SELECT * FROM gaia_business.contacts WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!row) throw new ApplicationError("NOT_FOUND");
    return row;
  }
  async contacts(t: Tenant) {
    return {
      items: (
        await t.client.query<ContactRow>(
          "SELECT * FROM gaia_business.contacts WHERE workspace_id=$1 ORDER BY created_at DESC,id LIMIT 100",
          [t.workspaceId]
        )
      ).rows.map(r => this.contactDto(t.workspaceId, r)),
    };
  }
  async saveContact(
    t: Tenant,
    body: S["ContactInput"] | S["ContactUpdate"],
    key: string,
    id?: string
  ) {
    if (body.allowApprovals && t.role !== "owner")
      throw new ApplicationError("PERMISSION_MISSING");
    if (
      !/^\+[1-9]\d{7,14}$/.test(body.phone) ||
      !body.name.trim() ||
      !body.consentSource.trim() ||
      (body.allowApprovals && !body.optIn)
    )
      throw new ApplicationError("INVALID_INPUT");
    return this.execution.plans.workspaces.mutation(
      t,
      "contact.save:" + (id ?? "new"),
      key,
      body,
      async () => {
        const previous = id ? await this.contact(t, id) : null;
        if (
          previous &&
          (!("version" in body) || previous.version !== body.version)
        )
          throw new ApplicationError("CONFLICT");
        if (
          previous?.allow_approvals &&
          previous.approver_user_id !== t.actor.userId &&
          body.allowApprovals
        )
          throw new ApplicationError("PERMISSION_MISSING");
        if (
          !previous &&
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.contacts WHERE workspace_id=$1 LIMIT 100",
              [t.workspaceId]
            )
          ).rowCount! >= 100
        )
          throw new ApplicationError("POLICY_BLOCKED");
        const contactId = id ?? randomUUID(),
          phone = this.vault.seal(
            "contact-phone",
            this.phoneContext(t.workspaceId, contactId),
            body.phone
          ),
          hash = this.vault.hash("contact-phone-hash", body.phone);
        const row = (
          await t.client.query<ContactRow>(
            previous
              ? "UPDATE gaia_business.contacts SET name=$1,phone=$2,phone_hash=$3,opt_in=$4,consent_source=$5,consent_at=now(),allow_approvals=$6,approver_user_id=$7,version=version+1 WHERE workspace_id=$8 AND id=$9 RETURNING *"
              : "INSERT INTO gaia_business.contacts(name,phone,phone_hash,opt_in,consent_source,allow_approvals,approver_user_id,workspace_id,id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
            [
              body.name.trim(),
              phone,
              hash,
              body.optIn,
              body.consentSource.trim(),
              body.allowApprovals,
              t.actor.userId,
              t.workspaceId,
              contactId,
            ]
          )
        ).rows[0]!;
        await t.client.query(
          "INSERT INTO gaia_business.contact_consents(workspace_id,id,contact_id,opt_in,source,actor_id) VALUES($1,$2,$3,$4,$5,$6)",
          [
            t.workspaceId,
            randomUUID(),
            contactId,
            body.optIn,
            body.consentSource.trim(),
            t.actor.userId,
          ]
        );
        await t.client.query(
          "UPDATE gaia_business.channel_approvals SET state='revoked' WHERE workspace_id=$1 AND contact_id=$2 AND state='pending'",
          [t.workspaceId, contactId]
        );
        await this.execution.plans.workspaces.audit.append(
          t,
          "contact.consent_updated",
          contactId,
          { optIn: body.optIn, allowApprovals: body.allowApprovals }
        );
        return this.contactDto(t.workspaceId, row);
      }
    );
  }
  async templates(
    actor: Actor,
    workspace: string,
    integrationId: string
  ): Promise<S["MessageTemplateList"]> {
    const snapshot = await this.store.run(
      actor,
      workspace,
      "editor",
      async t => {
        const row = await this.execution.connections.row(t, integrationId);
        if (
          row.provider !== "whatsapp" ||
          row.status !== "connected" ||
          !row.credential_version
        )
          throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
        return {
          version: row.version,
          credentialVersion: row.credential_version,
          secret: await this.execution.connections.secret(t, integrationId),
        };
      }
    );
    const response = await this.execution.connections.gateway.request(
      "https://graph.facebook.com/v26.0/" +
        snapshot.secret.businessAccountId +
        "/message_templates?fields=id,name,language,status,components,parameter_format&limit=100",
      { headers: { Authorization: "Bearer " + snapshot.secret.accessToken } }
    );
    if (!Array.isArray(response.data))
      throw new ApplicationError("PROVIDER_UNAVAILABLE");
    const items: S["MessageTemplate"][] = [];
    for (const row of response.data.map(record)) {
      if (
        row.status !== "APPROVED" ||
        !/^\d{1,100}$/.test(string(row.id, 100)) ||
        !Array.isArray(row.components)
      )
        continue;
      const components = row.components.map(record),
        body = components.find(c => c.type === "BODY");
      if (
        !body ||
        typeof body.text !== "string" ||
        body.text.length > 4000 ||
        components.some(
          c =>
            !["BODY", "FOOTER", "HEADER"].includes(String(c.type)) ||
            (c.type === "HEADER" &&
              (c.format !== "TEXT" ||
                typeof c.text !== "string" ||
                c.text.includes("{{")))
        )
      )
        continue;
      const matches = [...body.text.matchAll(/\{\{(\d+)\}\}/g)].map(v =>
          Number(v[1])
        ),
        count = Math.max(0, ...matches);
      if (
        count > 10 ||
        body.text.replace(/\{\{\d+\}\}/g, "").includes("{{") ||
        Array.from({ length: count }, (_, i) => i + 1).some(
          n => !matches.includes(n)
        )
      )
        continue;
      const fullBody = [
        ...components
          .filter(c => c.type === "HEADER")
          .map(c => string(c.text, 4000)),
        body.text,
        ...components
          .filter(c => c.type === "FOOTER")
          .map(c => string(c.text, 4000)),
      ].join("\n\n");
      if (
        fullBody.length > 4000 ||
        components.some(
          c => c.type === "FOOTER" && string(c.text, 4000).includes("{{")
        )
      )
        continue;
      items.push({
        id: String(row.id),
        name: string(row.name, 512),
        language: string(row.language, 30),
        body: fullBody,
        parameterCount: count,
      });
    }
    await this.store.run(actor, workspace, "editor", async t => {
      const row = await this.execution.connections.row(t, integrationId);
      if (
        row.version !== snapshot.version ||
        row.credential_version !== snapshot.credentialVersion
      )
        throw new ApplicationError("CONFLICT");
      for (const item of items)
        await t.client.query(
          "INSERT INTO gaia_business.message_templates(workspace_id,integration_id,id,name,language,body,parameter_count,credential_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(workspace_id,integration_id,id) DO UPDATE SET name=EXCLUDED.name,language=EXCLUDED.language,body=EXCLUDED.body,parameter_count=EXCLUDED.parameter_count,credential_version=EXCLUDED.credential_version,checked_at=now()",
          [
            workspace,
            integrationId,
            item.id,
            item.name,
            item.language,
            item.body,
            item.parameterCount,
            snapshot.credentialVersion,
          ]
        );
    });
    return { items, hasMore: Boolean(record(response.paging).next) };
  }
  private async check(t: Tenant, payload: Payload) {
    const contact = await this.contact(t, payload.contactId),
      connection = await this.execution.connections.row(
        t,
        payload.integrationId
      ),
      policy = await this.execution.policies.get(t);
    if (
      !contact.opt_in ||
      contact.version !== payload.contactVersion ||
      connection.version !== payload.integrationVersion ||
      connection.credential_version !== payload.credentialVersion ||
      connection.status !== "connected"
    )
      throw new ApplicationError("CONFLICT");
    if (
      policy.killSwitch ||
      policy.globalKillSwitch ||
      policy.version !== payload.policyVersion
    )
      throw new ApplicationError("POLICY_BLOCKED");
    if (Date.parse(payload.expiresAt) <= Date.now())
      throw new ApplicationError("APPROVAL_EXPIRED");
    return {
      contact,
      secret: await this.execution.connections.secret(t, payload.integrationId),
    };
  }
  async review(
    t: Tenant,
    body: S["MessageReviewRequest"]
  ): Promise<S["MessageReview"]> {
    const connection = await this.execution.connections.row(
      t,
      body.integrationId
    );
    if (
      connection.provider !== "whatsapp" ||
      connection.status !== "connected" ||
      !connection.credential_version ||
      !t.actor.sessionId
    )
      throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
    const template = (
      await t.client.query<TemplateRow>(
        "SELECT * FROM gaia_business.message_templates WHERE workspace_id=$1 AND integration_id=$2 AND id=$3 AND credential_version=$4 AND checked_at>now()-interval '15 minutes'",
        [
          t.workspaceId,
          body.integrationId,
          body.templateId,
          connection.credential_version,
        ]
      )
    ).rows[0];
    if (!template) throw new ApplicationError("RESOURCE_NOT_VERIFIED");
    if (body.parameters.length !== template.parameter_count)
      throw new ApplicationError("INVALID_INPUT");
    const contact = await this.contact(t, body.contactId),
      policy = await this.execution.policies.get(t),
      parameters = [...body.parameters],
      expiresAt = new Date(Date.now() + 15 * 60000).toISOString();
    let channelApprovalId: string | null = null;
    if (body.decisionId) {
      if (
        !contact.allow_approvals ||
        !contact.opt_in ||
        body.approvalParameterIndex === null ||
        body.approvalParameterIndex >= parameters.length
      )
        throw new ApplicationError("PERMISSION_MISSING");
      const decision = (
        await t.client.query<{ state: string; expires_at: Date }>(
          "SELECT state,expires_at FROM gaia_business.decisions WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, body.decisionId]
        )
      ).rows[0];
      if (
        decision?.state !== "proposed" ||
        decision.expires_at.getTime() <= Date.now()
      )
        throw new ApplicationError("APPROVAL_EXPIRED");
      const token = randomBytes(32).toString("base64url");
      channelApprovalId = randomUUID();
      parameters[body.approvalParameterIndex] = "APROVAR " + token;
      await t.client.query(
        "INSERT INTO gaia_business.channel_approvals(workspace_id,id,decision_id,contact_id,contact_version,actor_id,proof_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
        [
          t.workspaceId,
          channelApprovalId,
          body.decisionId,
          contact.id,
          contact.version,
          contact.approver_user_id,
          this.vault.hash("whatsapp-approval", token),
          new Date(
            Math.min(Date.parse(expiresAt), decision.expires_at.getTime())
          ).toISOString(),
        ]
      );
    } else if (body.approvalParameterIndex !== null)
      throw new ApplicationError("INVALID_INPUT");
    const parametersContextId = randomUUID();
    const payload: Payload = {
      integrationId: body.integrationId,
      contactId: contact.id,
      integrationVersion: connection.version,
      credentialVersion: connection.credential_version,
      contactVersion: contact.version,
      policyVersion: policy.version,
      template: templateDto(template),
      parameters: this.vault.seal(
        "message-body",
        { workspaceId: t.workspaceId, id: parametersContextId },
        JSON.stringify(parameters)
      ),
      parametersContextId,
      expiresAt,
      channelApprovalId,
    };
    await this.check(t, payload);
    const approvalId = randomUUID(),
      confirmation = randomBytes(32).toString("base64url");
    await t.client.query(
      "INSERT INTO gaia_business.message_reviews(workspace_id,id,actor_id,session_id,body_hash,confirmation_hash,payload,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        t.workspaceId,
        approvalId,
        t.actor.userId,
        t.actor.sessionId,
        this.vault.hash("message-review", payload),
        this.vault.hash("message-confirmation", confirmation),
        payload,
        expiresAt,
      ]
    );
    const phone = this.contactDto(t.workspaceId, contact).phone;
    return {
      approvalId,
      confirmation,
      expiresAt,
      recipient: contact.name + " · …" + phone.slice(-4),
      body: template.body.replace(
        /\{\{(\d+)\}\}/g,
        (_m, n) => parameters[Number(n) - 1]!
      ),
      approvalCodeIncluded: !!channelApprovalId,
    };
  }
  async enqueue(t: Tenant, body: S["MessageApprove"], key: string) {
    return this.execution.plans.workspaces.mutation(
      t,
      "message.enqueue",
      key,
      body,
      async () => {
        const row = (
          await t.client.query<{
            actor_id: string;
            session_id: string;
            payload: Payload;
            body_hash: string;
            confirmation_hash: string;
            consumed_at: Date | null;
          }>(
            "SELECT * FROM gaia_business.message_reviews WHERE workspace_id=$1 AND id=$2 FOR UPDATE",
            [t.workspaceId, body.approvalId]
          )
        ).rows[0];
        if (
          !row ||
          row.actor_id !== t.actor.userId ||
          row.session_id !== t.actor.sessionId ||
          row.consumed_at ||
          row.body_hash !== this.vault.hash("message-review", row.payload) ||
          row.confirmation_hash !==
            this.vault.hash("message-confirmation", body.confirmation)
        )
          throw new ApplicationError("APPROVAL_EXPIRED");
        await this.check(t, row.payload);
        const count = (
          await t.client.query<{ daily: number; minute: number }>(
            "SELECT count(*) FILTER(WHERE created_at>now()-interval '24 hours')::int AS daily,count(*) FILTER(WHERE created_at>now()-interval '1 minute')::int AS minute FROM gaia_business.notifications WHERE workspace_id=$1",
            [t.workspaceId]
          )
        ).rows[0]!;
        if (count.daily >= 100 || count.minute >= 10)
          throw new ApplicationError("RATE_LIMITED");
        const id = randomUUID();
        await t.client.query(
          "INSERT INTO gaia_business.notifications(workspace_id,id,contact_id,integration_id,actor_id,session_id,review_id,payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
          [
            t.workspaceId,
            id,
            row.payload.contactId,
            row.payload.integrationId,
            t.actor.userId,
            t.actor.sessionId,
            body.approvalId,
            row.payload,
          ]
        );
        await t.client.query(
          "UPDATE gaia_business.message_reviews SET consumed_at=now() WHERE workspace_id=$1 AND id=$2",
          [t.workspaceId, body.approvalId]
        );
        await this.execution.plans.workspaces.audit.append(
          t,
          "notification.enqueued",
          id,
          {
            integrationId: row.payload.integrationId,
            contactId: row.payload.contactId,
          }
        );
        return this.notification(t, id);
      }
    );
  }
  async notification(t: Tenant, id: string) {
    const row = (
      await t.client.query<NotificationRow>(
        "SELECT * FROM gaia_business.notifications WHERE workspace_id=$1 AND id=$2",
        [t.workspaceId, id]
      )
    ).rows[0];
    if (!row) throw new ApplicationError("NOT_FOUND");
    return dto(row);
  }
  async list(t: Tenant) {
    return {
      items: (
        await t.client.query<NotificationRow>(
          "SELECT * FROM gaia_business.notifications WHERE workspace_id=$1 ORDER BY created_at DESC,id LIMIT 100",
          [t.workspaceId]
        )
      ).rows.map(dto),
    };
  }
  async tick() {
    const job = (
      await this.execution.authPool.query<NotificationRow>(
        "SELECT * FROM gaia_business.claim_notification()"
      )
    ).rows[0];
    if (!job) return;
    let sent = false;
    try {
      const actor = { userId: job.actor_id, sessionId: job.session_id };
      if (!(await this.execution.auth.actorActive(actor)))
        throw new ApplicationError("UNAUTHENTICATED");
      const prepared = await this.store.run(
        actor,
        job.workspace_id,
        "editor",
        async t => {
          const { contact, secret } = await this.check(t, job.payload);
          return {
            secret,
            phone: this.contactDto(t.workspaceId, contact).phone.slice(1),
          };
        }
      );
      const parameters = JSON.parse(
        this.vault.open(
          "message-body",
          {
            workspaceId: job.workspace_id,
            id: job.payload.parametersContextId,
          },
          job.payload.parameters
        )
      ) as string[];
      sent = true;
      const response = await this.execution.connections.gateway.request(
        "https://graph.facebook.com/v26.0/" +
          prepared.secret.phoneNumberId +
          "/messages",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + prepared.secret.accessToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: prepared.phone,
            type: "template",
            template: {
              name: job.payload.template.name,
              language: { code: job.payload.template.language },
              ...(parameters.length
                ? {
                    components: [
                      {
                        type: "body",
                        parameters: parameters.map(text => ({
                          type: "text",
                          text,
                        })),
                      },
                    ],
                  }
                : {}),
            },
          }),
        }
      );
      const messages = response.messages;
      if (!Array.isArray(messages) || messages.length !== 1)
        throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
      const id = string(record(messages[0]).id, 300);
      if (!/^wamid\.[A-Za-z0-9+/=_-]{1,290}$/.test(id))
        throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
      await this.execution.authPool.query(
        "SELECT gaia_business.finish_notification($1,$2,$3,$4,$5,NULL)",
        [job.workspace_id, job.id, job.lease_token, "accepted", id]
      );
    } catch (error) {
      const unknown =
        sent &&
        !(error instanceof ProviderFailure && error.certainty === "rejected");
      await this.execution.authPool.query(
        "SELECT gaia_business.finish_notification($1,$2,$3,$4,NULL,$5)",
        [
          job.workspace_id,
          job.id,
          job.lease_token,
          unknown ? "uncertain" : "failed",
          unknown
            ? "REMOTE_OUTCOME_UNKNOWN"
            : error instanceof ApplicationError
              ? error.code
              : "DEPENDENCY_UNAVAILABLE",
        ]
      );
    }
  }
  async webhookSecret(workspace: string, integrationId: string) {
    uuid(workspace);
    uuid(integrationId);
    const row = (
      await this.execution.authPool.query<{
        credential_id: string;
        credential_version: number;
        envelope: Envelope;
      }>("SELECT * FROM gaia_business.whatsapp_webhook_config($1,$2)", [
        workspace,
        integrationId,
      ])
    ).rows[0];
    if (!row) throw new ApplicationError("NOT_FOUND");
    return JSON.parse(
      this.vault.open(
        "credential",
        {
          workspaceId: workspace,
          integrationId,
          credentialId: row.credential_id,
          provider: "whatsapp",
          version: row.credential_version,
        },
        row.envelope
      )
    ) as ProviderSecret;
  }
  async verifyWebhook(
    workspace: string,
    integrationId: string,
    mode: string,
    token: string,
    challenge: string
  ) {
    if (
      mode !== "subscribe" ||
      !/^\d{1,100}$/.test(challenge) ||
      typeof token !== "string" ||
      !token ||
      token.length > 4096
    )
      throw new ApplicationError("PERMISSION_MISSING");
    const secret = await this.webhookSecret(workspace, integrationId);
    if (
      typeof secret.webhookVerifyToken !== "string" ||
      !secret.webhookVerifyToken ||
      !this.vault.equal(
        this.vault.hash("webhook-token", token),
        this.vault.hash("webhook-token", secret.webhookVerifyToken)
      )
    )
      throw new ApplicationError("PERMISSION_MISSING");
    return challenge;
  }
  async webhook(
    workspace: string,
    integrationId: string,
    bytes: Buffer,
    signature: string
  ) {
    if (
      !Buffer.isBuffer(bytes) ||
      bytes.length > 65536 ||
      !/^sha256=[a-f0-9]{64}$/.test(signature)
    )
      throw new ApplicationError("PERMISSION_MISSING");
    const secret = await this.webhookSecret(workspace, integrationId);
    if (typeof secret.appSecret !== "string" || !secret.appSecret)
      throw new ApplicationError("PERMISSION_MISSING");
    const expected = createHmac("sha256", secret.appSecret)
      .update(bytes)
      .digest();
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex")))
      throw new ApplicationError("PERMISSION_MISSING");
    let payload: Record<string, unknown>;
    try {
      payload = record(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
    } catch {
      throw new ApplicationError("INVALID_INPUT");
    }
    if (
      payload.object !== "whatsapp_business_account" ||
      !Array.isArray(payload.entry)
    )
      throw new ApplicationError("INVALID_INPUT");
    for (const entry of payload.entry.map(record)) {
      if (
        entry.id !== secret.businessAccountId ||
        !Array.isArray(entry.changes)
      )
        continue;
      for (const change of entry.changes.map(record)) {
        const value = record(change.value);
        if (record(value.metadata).phone_number_id !== secret.phoneNumberId)
          continue;
        if (Array.isArray(value.statuses))
          for (const status of value.statuses.map(record)) {
            const state = string(status.status),
              id = string(status.id, 300);
            if (["sent", "delivered", "read", "failed"].includes(state) && id)
              await this.execution.authPool.query(
                "SELECT gaia_business.whatsapp_delivery($1,$2,$3,$4,$5)",
                [
                  workspace,
                  integrationId,
                  id,
                  state,
                  this.vault.hash("whatsapp-event", {
                    integrationId,
                    id,
                    state,
                    timestamp: status.timestamp ?? null,
                  }),
                ]
              );
          }
        if (Array.isArray(value.messages))
          for (const message of value.messages.map(record)) {
            const from = string(message.from, 30);
            if (!/^[1-9]\d{7,14}$/.test(from)) continue;
            const hash = this.vault.hash("contact-phone-hash", "+" + from),
              text = string(record(message.text).body, 200).trim();
            if (
              ["sair", "pare", "stop", "cancelar"].includes(text.toLowerCase())
            ) {
              await this.execution.authPool.query(
                "SELECT gaia_business.whatsapp_opt_out($1,$2,$3)",
                [
                  workspace,
                  hash,
                  this.vault.hash("whatsapp-inbound", {
                    integrationId,
                    message,
                  }),
                ]
              );
              continue;
            }
            const match = /^APROVAR ([A-Za-z0-9_-]{43})$/.exec(text);
            if (match) await this.incomingApproval(workspace, hash, match[1]!);
          }
      }
    }
    return { received: true };
  }
  async incomingApproval(workspace: string, phoneHash: string, token: string) {
    const recipient = (
      await this.execution.authPool.query<{
        contact_id: string;
        actor_id: string;
      }>("SELECT * FROM gaia_business.whatsapp_recipient($1,$2)", [
        workspace,
        phoneHash,
      ])
    ).rows[0];
    if (!recipient) return;
    const actor = { userId: recipient.actor_id, sessionId: null };
    if (!(await this.execution.auth.actorActive(actor, false))) return;
    try {
      await this.store.run(actor, workspace, "editor", async t => {
        const proof = (
          await t.client.query<{
            id: string;
            decision_id: string;
            contact_version: number;
            actor_id: string;
            state: string;
            expires_at: Date;
          }>(
            "SELECT * FROM gaia_business.channel_approvals WHERE workspace_id=$1 AND contact_id=$2 AND proof_hash=$3 FOR UPDATE",
            [
              workspace,
              recipient.contact_id,
              this.vault.hash("whatsapp-approval", token),
            ]
          )
        ).rows[0];
        const contact = await this.contact(t, recipient.contact_id);
        if (
          !proof ||
          proof.state !== "pending" ||
          proof.actor_id !== actor.userId ||
          proof.expires_at.getTime() <= Date.now() ||
          proof.contact_version !== contact.version ||
          !contact.opt_in ||
          !contact.allow_approvals
        )
          return;
        const decision = (
          await t.client.query<{
            plan_id: string;
            state: string;
            action: "pause" | "resume" | "change_budget" | "no_action";
            daily_budget_minor: string | null;
            expires_at: Date;
            snapshot: { planVersion: number; policyVersion: number };
          }>(
            "SELECT * FROM gaia_business.decisions WHERE workspace_id=$1 AND id=$2 FOR UPDATE",
            [workspace, proof.decision_id]
          )
        ).rows[0];
        if (
          !decision ||
          decision.state !== "proposed" ||
          decision.action === "no_action" ||
          decision.expires_at.getTime() <= Date.now()
        )
          return;
        const payload = await this.execution.actionPayload(
          t,
          decision.plan_id,
          {
            action: decision.action,
            dailyBudgetMinor: decision.daily_budget_minor,
            version: decision.snapshot.planVersion,
            from: null,
            to: null,
          }
        );
        if (payload.policyVersion !== decision.snapshot.policyVersion)
          throw new ApplicationError("CONFLICT");
        payload.channelApprovalId = proof.id;
        payload.decisionId = proof.decision_id;
        const id = randomUUID();
        if (
          (
            await t.client.query(
              "SELECT 1 FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND plan_id=$2 AND state IN ('queued','running','uncertain')",
              [workspace, decision.plan_id]
            )
          ).rowCount
        )
          throw new ApplicationError("CONFLICT");
        if (
          (
            await t.client.query<{ n: number }>(
              "SELECT count(*)::int AS n FROM gaia_business.marketing_jobs WHERE workspace_id=$1 AND state IN ('queued','running')",
              [workspace]
            )
          ).rows[0]!.n >= 50
        )
          throw new ApplicationError("QUEUE_FULL");
        await t.client.query(
          "INSERT INTO gaia_business.marketing_jobs(workspace_id,id,plan_id,actor_id,session_id,operation,payload) VALUES($1,$2,$3,$4,NULL,$5,$6)",
          [
            workspace,
            id,
            decision.plan_id,
            actor.userId,
            payload.action,
            payload,
          ]
        );
        await t.client.query(
          "UPDATE gaia_business.channel_approvals SET state='used',job_id=$1 WHERE workspace_id=$2 AND id=$3",
          [id, workspace, proof.id]
        );
        await t.client.query(
          "UPDATE gaia_business.decisions SET state='approved',version=version+1,job_id=$1 WHERE workspace_id=$2 AND id=$3",
          [id, workspace, proof.decision_id]
        );
        await this.execution.plans.workspaces.audit.append(
          t,
          "decision.approved_whatsapp",
          proof.decision_id,
          { jobId: id, contactId: contact.id }
        );
      });
    } catch (error) {
      if (!(error instanceof ApplicationError))
        throw error; /* Invalid or expired proposals do not become an execution grant. */
    }
  }
}
