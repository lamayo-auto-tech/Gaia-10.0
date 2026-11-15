import { randomUUID } from "node:crypto";
import type { Actor } from "../../adapters/postgres/transactions.js";
import type { ProviderSecret } from "../../adapters/providers/gateway.js";
import {
  validAudioSdp,
  type LiveOptions,
} from "../../adapters/providers/realtime.js";
import { ApplicationError } from "../../domain/errors.js";
import { Vault, type Envelope } from "../../adapters/security/vault.js";
import { Integrations } from "../integrations/application.js";
import { Workspaces } from "../workspaces/application.js";
import { requireBillingAccess } from "../billing/guard.js";
import { enforceAiQuota } from "./quota.js";
import { input } from "../../adapters/contracts/schema.js";
type Request = LiveOptions & {
  integrationId: string;
  offerSdp: string;
  consent: true;
};
type Receipt = {
  kind: "live_voice";
  callId: string;
  integrationId: string;
  credentialVersion: number;
  expiresAt: string;
  closed?: boolean;
  session: {
    sessionId: string;
    answerSdp: string;
    model: string;
    expiresAt: string;
    actionsExecuted: false;
  };
};
export class LiveVoice {
  private active = new Map<
    string,
    { timer: ReturnType<typeof setTimeout>; close: () => Promise<void> }
  >();
  constructor(
    private readonly workspaces: Workspaces,
    private readonly connections: Integrations,
    private readonly vault: Vault
  ) {}
  private track(
    id: string,
    secret: ProviderSecret,
    callId: string,
    duration: number
  ) {
    const close = async () => {
      await this.connections.gateway.endLiveVoice(secret, callId);
      const entry = this.active.get(id);
      if (entry) clearTimeout(entry.timer);
      this.active.delete(id);
    };
    const timer = setTimeout(() => {
      void close().catch(() => {
        // Closing an already-known call is safe to repeat; never create another call.
        const entry = this.active.get(id);
        if (entry) {
          entry.timer = setTimeout(() => void close().catch(() => {}), 20000);
          entry.timer.unref();
        }
      });
    }, duration);
    timer.unref();
    this.active.set(id, { timer, close });
  }
  async create(actor: Actor, workspace: string, request: Request, key: string) {
    if (!validAudioSdp(request.offerSdp) || request.consent !== true)
      throw new ApplicationError("INVALID_INPUT");
    const keyHash = this.vault.hash("live-voice-key", key),
      bodyHash = this.vault.hash("live-voice-body", request),
      context = { workspaceId: workspace, actorId: actor.userId, keyHash };
    const reservation = await this.workspaces.store.run(
      actor,
      workspace,
      "editor",
      async t => {
        const prior = (
          await t.client.query<{
            body_hash: string;
            state: string;
            result: Envelope | null;
          }>(
            "SELECT body_hash,state,result FROM gaia_business.ai_calls WHERE workspace_id=$1 AND actor_id=$2 AND key_hash=$3",
            [workspace, actor.userId, keyHash]
          )
        ).rows[0];
        await requireBillingAccess(t);
        if (prior) {
          if (prior.body_hash !== bodyHash)
            throw new ApplicationError("IDEMPOTENCY_CONFLICT");
          if (prior.state !== "complete" || !prior.result)
            throw new ApplicationError("REMOTE_OUTCOME_UNKNOWN");
          const receipt = JSON.parse(
            this.vault.open("idempotency", context, prior.result)
          ) as Receipt;
          if (
            receipt.kind !== "live_voice" ||
            receipt.closed ||
            Date.parse(receipt.expiresAt) <= Date.now()
          )
            throw new ApplicationError("ACTION_NOT_ALLOWED");
          const connection = await this.connections.row(
            t,
            receipt.integrationId
          );
          if (
            connection.status !== "connected" ||
            connection.version !== receipt.credentialVersion
          )
            throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
          return { cached: input("LiveVoiceSession", receipt.session) };
        }
        if (this.active.size >= 8) throw new ApplicationError("QUEUE_FULL");
        await enforceAiQuota(t, 50);
        const connection = await this.connections.row(t, request.integrationId);
        if (
          connection.provider !== "openai" ||
          connection.status !== "connected"
        )
          throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
        const secret = await this.connections.secret(t, request.integrationId),
          id = randomUUID();
        await t.client.query(
          "INSERT INTO gaia_business.ai_calls(workspace_id,id,actor_id,key_hash,body_hash,state) VALUES($1,$2,$3,$4,$5,'pending')",
          [workspace, id, actor.userId, keyHash, bodyHash]
        );
        await this.workspaces.audit.append(t, "voice.live.requested", id, {
          model: request.model,
          language: request.language,
        });
        return { id, secret, credentialVersion: connection.version };
      }
    );
    if ("cached" in reservation) return reservation.cached!;
    let callId: string | undefined;
    try {
      const remote = await this.connections.gateway.liveVoice(
        reservation.secret,
        request.offerSdp,
        request
      );
      callId = remote.callId;
      const expiresAt = new Date(Date.now() + 300000).toISOString();
      this.track(reservation.id, reservation.secret, remote.callId, 300000);
      const result = input("LiveVoiceSession", {
        sessionId: reservation.id,
        answerSdp: remote.answerSdp,
        model: request.model,
        expiresAt,
        actionsExecuted: false,
      });
      const receipt: Receipt = {
        kind: "live_voice",
        callId: remote.callId,
        integrationId: request.integrationId,
        credentialVersion: reservation.credentialVersion,
        expiresAt,
        session: result,
      };
      await this.workspaces.store.run(actor, workspace, "editor", async t => {
        await t.client.query(
          "UPDATE gaia_business.ai_calls SET state='complete',result=$1 WHERE workspace_id=$2 AND id=$3",
          [
            this.vault.seal("idempotency", context, JSON.stringify(receipt)),
            workspace,
            reservation.id,
          ]
        );
        await this.workspaces.audit.append(
          t,
          "voice.live.connected",
          reservation.id,
          { model: request.model }
        );
      });
      return result;
    } catch (error) {
      if (callId)
        await this.active
          .get(reservation.id)
          ?.close()
          .catch(() => {});
      await this.workspaces.store
        .run(actor, workspace, "editor", async t => {
          await t.client.query(
            "UPDATE gaia_business.ai_calls SET state='unknown' WHERE workspace_id=$1 AND id=$2 AND state='pending'",
            [workspace, reservation.id]
          );
        })
        .catch(() => {});
      throw error;
    }
  }
  async end(actor: Actor, workspace: string, id: string) {
    const record = await this.workspaces.store.run(
      actor,
      workspace,
      "editor",
      async t => {
        const row = (
          await t.client.query<{ key_hash: string; result: Envelope | null }>(
            "SELECT key_hash,result FROM gaia_business.ai_calls WHERE workspace_id=$1 AND actor_id=$2 AND id=$3 AND state='complete'",
            [workspace, actor.userId, id]
          )
        ).rows[0];
        if (!row?.result) throw new ApplicationError("NOT_FOUND");
        const context = {
          workspaceId: workspace,
          actorId: actor.userId,
          keyHash: row.key_hash,
        };
        const receipt = JSON.parse(
          this.vault.open("idempotency", context, row.result)
        ) as Receipt;
        if (receipt.kind !== "live_voice" || receipt.session.sessionId !== id)
          throw new ApplicationError("NOT_FOUND");
        let secret: ProviderSecret | undefined;
        if (!receipt.closed && !this.active.has(id)) {
          const connection = await this.connections.row(
            t,
            receipt.integrationId
          );
          if (connection.version !== receipt.credentialVersion)
            throw new ApplicationError("INTEGRATION_NOT_CONFIGURED");
          secret = await this.connections.secret(t, receipt.integrationId);
        }
        return { receipt, context, secret };
      }
    );
    if (!record.receipt.closed) {
      const entry = this.active.get(id);
      if (entry) await entry.close();
      else if (record.secret)
        await this.connections.gateway.endLiveVoice(
          record.secret,
          record.receipt.callId
        );
      record.receipt.closed = true;
      await this.workspaces.store.run(actor, workspace, "editor", async t => {
        await t.client.query(
          "UPDATE gaia_business.ai_calls SET result=$1 WHERE workspace_id=$2 AND id=$3",
          [
            this.vault.seal(
              "idempotency",
              record.context,
              JSON.stringify(record.receipt)
            ),
            workspace,
            id,
          ]
        );
        await this.workspaces.audit.append(t, "voice.live.ended", id, {});
      });
    }
    return { closed: true as const };
  }
  async close() {
    const active = [...this.active.values()];
    this.active.clear();
    for (const entry of active) clearTimeout(entry.timer);
    await Promise.allSettled(active.map(entry => entry.close()));
  }
}
