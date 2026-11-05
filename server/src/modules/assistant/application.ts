import { randomUUID } from "node:crypto";
import { ApplicationError } from "../../domain/errors.js";
import { Vault, type Envelope } from "../../adapters/security/vault.js";
import type {
  Actor,
  TenantStore,
} from "../../adapters/postgres/transactions.js";
import { Integrations } from "../integrations/application.js";
import { Campaigns } from "../campaigns/application.js";
import { Audit } from "../audit/application.js";
import { uuid } from "../auth/domain.js";
export class Assistant {
  constructor(
    private readonly store: TenantStore,
    private readonly connections: Integrations,
    private readonly campaigns: Campaigns,
    private readonly vault: Vault,
    private readonly audit: Audit
  ) {}
  async ask(
    actor: Actor,
    workspaceId: string,
    input: { integrationId: string; message: string; maxRequests: number },
    key: string
  ) {
    uuid(key);
    const keyHash = this.vault.hash("ai-key", key),
      bodyHash = this.vault.hash("ai-body", input),
      context = { workspaceId, actorId: actor.userId, keyHash };
    const reservation = await this.store.run(
      actor,
      workspaceId,
      "editor",
      async t => {
        const prior = (
          await t.client.query<{
            body_hash: string;
            state: string;
            result: Envelope | null;
          }>(
            "SELECT body_hash,state,result FROM gaia_business.ai_calls WHERE workspace_id=$1 AND actor_id=$2 AND key_hash=$3",
            [workspaceId, actor.userId, keyHash]
          )
        ).rows[0];
        if (prior) {
          if (prior.body_hash !== bodyHash)
            throw new ApplicationError("IDEMPOTENCY_CONFLICT");
          if (prior.state !== "complete" || !prior.result)
            throw new ApplicationError("CONFLICT");
          return {
            cached: JSON.parse(
              this.vault.open("idempotency", context, prior.result)
            ) as Awaited<ReturnType<Integrations["gateway"]["chat"]>>,
          };
        }
        const count = (
          await t.client.query<{ n: number }>(
            "SELECT count(*)::int AS n FROM gaia_business.ai_calls WHERE workspace_id=$1 AND actor_id=$2 AND created_at>=date_trunc('day',now())",
            [workspaceId, actor.userId]
          )
        ).rows[0]!.n;
        if (count >= Math.min(input.maxRequests, 50))
          throw new ApplicationError("RATE_LIMITED");
        const connection = await this.connections.row(t, input.integrationId);
        if (
          connection.provider !== "gemini" ||
          connection.status !== "connected"
        )
          throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
        const secret = await this.connections.secret(t, input.integrationId);
        if (!secret.model)
          throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
        const campaigns = (await this.campaigns.list(t)).items
          .slice(0, 20)
          .map(c => ({
            name: c.name,
            objective: c.objective,
            channel: c.channel,
            status: c.status,
            budgetMinor: c.budgetMinor,
            currency: c.currency,
            audience: c.audience.slice(0, 500),
          }));
        const id = randomUUID();
        await t.client.query(
          "INSERT INTO gaia_business.ai_calls(workspace_id,id,actor_id,key_hash,body_hash,state) VALUES($1,$2,$3,$4,$5,'pending')",
          [workspaceId, id, actor.userId, keyHash, bodyHash]
        );
        await this.audit.append(t, "assistant.requested", id, {
          model: secret.model,
        });
        return { id, secret, campaigns };
      }
    );
    if ("cached" in reservation) return reservation.cached!;
    try {
      const result = await this.connections.gateway.chat(
        reservation.secret,
        input.message,
        reservation.campaigns
      );
      await this.store.run(actor, workspaceId, "editor", async t => {
        await t.client.query(
          "UPDATE gaia_business.ai_calls SET state='complete',result=$1 WHERE workspace_id=$2 AND id=$3",
          [
            this.vault.seal("idempotency", context, JSON.stringify(result)),
            workspaceId,
            reservation.id,
          ]
        );
        await this.audit.append(t, "assistant.completed", reservation.id, {
          model: result.model,
        });
      });
      return result;
    } catch (error) {
      await this.store
        .run(actor, workspaceId, "editor", async t => {
          await t.client.query(
            "UPDATE gaia_business.ai_calls SET state='unknown' WHERE workspace_id=$1 AND id=$2 AND state='pending'",
            [workspaceId, reservation.id]
          );
        })
        .catch(() => {});
      throw error;
    }
  }
}
