import {
  Router,
  raw,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import type { Product } from "../bootstrap/product.js";
import type { Actor } from "../adapters/postgres/transactions.js";
import { ApplicationError } from "../domain/errors.js";
import { input, conforms, type SchemaName } from "./contracts.js";
import { uuid } from "../modules/auth/domain.js";
import { planDto } from "../modules/marketing/plans.js";
export function commercialRouter(p: Product) {
  const router = Router();
  let largeRequests = 0;
  const largeBody = (_req: Request, res: Response, next: NextFunction) => {
    if (largeRequests >= 2) return next(new ApplicationError("QUEUE_FULL"));
    largeRequests++;
    let released = false;
    const release = () => {
      if (!released) {
        released = true;
        largeRequests--;
      }
    };
    res.locals.releaseLarge = release;
    res.once("finish", release);
    res.once("close", () => {
      if (!res.locals.largeProcessing) release();
    });
    next();
  };
  const wrap =
    (fn: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => {
      if (res.locals.releaseLarge) res.locals.largeProcessing = true;
      void fn(req, res)
        .catch(next)
        .finally(() => {
          if (res.locals.releaseLarge)
            (res.locals.releaseLarge as () => void)();
        });
    };
  const send = (
    res: Response,
    name: SchemaName,
    data: unknown,
    status = 200
  ) => {
    if (!conforms(name, data)) throw new Error("RESPONSE_CONTRACT_INVALID");
    return res.status(status).json(data);
  };
  const key = (req: Request) => uuid(req.get("Idempotency-Key") ?? "");
  const actor = (res: Response) => res.locals.commercialActor as Actor;
  const workspace = (req: Request) => uuid(String(req.params.workspaceId));
  const tenant = <T>(
    req: Request,
    res: Response,
    access: "read" | "editor" | "owner",
    operation: Parameters<Product["store"]["run"]>[3]
  ) => p.store.run(actor(res), workspace(req), access, operation) as Promise<T>;
  router.use("/workspaces/:workspaceId", (req, res, next) => {
    const token = req.get("Authorization");
    if (!token || !/^Bearer [A-Za-z0-9_-]{43}$/.test(token))
      return next(new ApplicationError("UNAUTHENTICATED"));
    void p.auth
      .authenticate(token.slice(7))
      .then(value => {
        res.locals.commercialActor = value;
        next();
      })
      .catch(next);
  });
  router.post(
    "/workspaces/:workspaceId/native-campaigns/resources",
    wrap(async (req, res) =>
      send(
        res,
        "NativeResourceList",
        await p.nativeExecution.resources(
          actor(res),
          workspace(req),
          input("NativeResourceRequest", req.body)
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/native-campaigns",
    wrap(async (req, res) =>
      send(
        res,
        "NativeCampaignList",
        await tenant(req, res, "read", t => p.nativeExecution.list(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/native-campaigns",
    wrap(async (req, res) =>
      send(
        res,
        "NativeDestination",
        await tenant(req, res, "editor", t =>
          p.nativeExecution.create(
            t,
            input("NativeCampaignCreate", req.body),
            key(req)
          )
        ),
        201
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/native-campaigns/:id/review",
    wrap(async (req, res) =>
      send(
        res,
        "NativeReview",
        await p.nativeExecution.review(
          actor(res),
          workspace(req),
          uuid(String(req.params.id)),
          input("NativeActionRequest", req.body)
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/native-campaigns/:id/jobs",
    wrap(async (req, res) =>
      send(
        res,
        "NativeJob",
        await tenant(req, res, "editor", t =>
          p.nativeExecution.approve(
            t,
            uuid(String(req.params.id)),
            input("NativeApprove", req.body),
            key(req)
          )
        ),
        202
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/native-campaigns/jobs/:id/cancel",
    wrap(async (req, res) =>
      send(
        res,
        "NativeJob",
        await tenant(req, res, "editor", t =>
          p.nativeExecution.cancel(t, uuid(String(req.params.id)), key(req))
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/campaign-operations",
    wrap(async (req, res) =>
      send(
        res,
        "OperationList",
        await tenant(req, res, "read", t => p.operations.list(t))
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/campaign-operations/plans",
    wrap(async (req, res) =>
      send(
        res,
        "OperationPlanList",
        await tenant(req, res, "read", t => p.operations.candidates(t))
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/campaign-operations/:id",
    wrap(async (req, res) =>
      send(
        res,
        "UnifiedOperation",
        await tenant(req, res, "read", t =>
          p.operations.get(t, uuid(String(req.params.id)))
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/campaign-operations/review",
    wrap(async (req, res) =>
      send(
        res,
        "OperationReview",
        await tenant(req, res, "editor", t =>
          p.operations.review(t, input("OperationReviewRequest", req.body))
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/campaign-operations",
    wrap(async (req, res) =>
      send(
        res,
        "UnifiedOperation",
        await tenant(req, res, "editor", t =>
          p.operations.approve(
            t,
            input("OperationApproveRequest", req.body),
            key(req)
          )
        ),
        202
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/campaign-operations/:id/cancel",
    wrap(async (req, res) =>
      send(
        res,
        "UnifiedOperation",
        await tenant(req, res, "editor", t =>
          p.operations.cancel(t, uuid(String(req.params.id)), key(req))
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/ad-inventory",
    wrap(async (req, res) =>
      send(
        res,
        "InventorySnapshot",
        await tenant(req, res, "read", t =>
          p.inventory.list(
            t,
            req.query.after === undefined ? undefined : String(req.query.after),
            req.query.accountId === undefined
              ? undefined
              : String(req.query.accountId)
          )
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/ad-inventory/jobs/:id",
    wrap(async (req, res) =>
      send(
        res,
        "InventoryJob",
        await tenant(req, res, "read", t =>
          p.inventory.job(t, uuid(String(req.params.id)))
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/ad-inventory/sync",
    wrap(async (req, res) =>
      send(
        res,
        "InventoryJob",
        await tenant(req, res, "editor", t =>
          p.inventory.enqueue(
            t,
            input("InventorySyncRequest", req.body),
            key(req)
          )
        ),
        202
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/dashboard",
    wrap(async (req, res) =>
      send(
        res,
        "DashboardSnapshot",
        await tenant(req, res, "read", t =>
          p.dashboard.snapshot(
            t,
            req.query.from === undefined ? undefined : String(req.query.from),
            req.query.to === undefined ? undefined : String(req.query.to)
          )
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/ad-platforms",
    wrap(async (req, res) =>
      send(
        res,
        "AdPlatformList",
        await tenant(req, res, "read", t => p.registry.list(t))
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/plans/:id/destinations",
    wrap(async (req, res) =>
      send(
        res,
        "CampaignDestinationList",
        await tenant(req, res, "read", t =>
          p.destinations.list(t, uuid(String(req.params.id)))
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/plans",
    wrap(async (req, res) =>
      send(
        res,
        "PlanList",
        await tenant(req, res, "read", t => p.plans.list(t))
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/plans/:id",
    wrap(async (req, res) =>
      send(
        res,
        "Plan",
        await tenant(req, res, "read", async t =>
          planDto(await p.plans.row(t, uuid(String(req.params.id))))
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/plans",
    wrap(async (req, res) => {
      const b = input("PlanCreate", req.body);
      return send(
        res,
        "Plan",
        await tenant(req, res, "editor", t =>
          p.plans.create(t, b.blueprint, key(req))
        ),
        201
      );
    })
  );
  router.put(
    "/workspaces/:workspaceId/plans/:id",
    wrap(async (req, res) => {
      const b = input("PlanSave", req.body);
      return send(
        res,
        "Plan",
        await tenant(req, res, "editor", t =>
          p.plans.save(
            t,
            uuid(String(req.params.id)),
            b.blueprint,
            b.version,
            key(req)
          )
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/command",
    wrap(async (req, res) =>
      send(
        res,
        "CommandResult",
        await p.commands.run(
          actor(res),
          workspace(req),
          input("CommandRequest", req.body),
          key(req)
        ),
        201
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/policies",
    wrap(async (req, res) =>
      send(
        res,
        "PolicySettings",
        await tenant(req, res, "read", t => p.policies.get(t))
      )
    )
  );
  router.put(
    "/workspaces/:workspaceId/policies",
    wrap(async (req, res) => {
      const b = input("PolicyUpdate", req.body);
      return send(
        res,
        "PolicySettings",
        await tenant(req, res, "owner", t => p.policies.update(t, b, key(req)))
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/policies/global-switch",
    wrap(async (req, res) => {
      const b = input("GlobalSwitchUpdate", req.body);
      await p.auth.verifyCurrentPassword(actor(res), b.password);
      return send(
        res,
        "PolicySettings",
        await tenant(req, res, "owner", t =>
          p.policies.globalSwitch(t, b.enabled, key(req))
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/integrations/:id/resources",
    wrap(async (req, res) =>
      send(
        res,
        "ResourceList",
        await p.resources.query(
          actor(res),
          workspace(req),
          uuid(String(req.params.id)),
          input("ResourceQuery", req.body)
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/media",
    wrap(async (req, res) =>
      send(
        res,
        "MediaList",
        await tenant(req, res, "read", t => p.media.list(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/media",
    largeBody,
    raw({ type: ["image/png", "image/jpeg"], limit: "5mb" }),
    wrap(async (req, res) => {
      if (!Buffer.isBuffer(req.body))
        throw new ApplicationError("MEDIA_INVALID");
      let name: string;
      try {
        name = decodeURIComponent(req.get("X-File-Name") ?? "imagem");
      } catch {
        throw new ApplicationError("INVALID_INPUT");
      }
      return send(
        res,
        "MediaAsset",
        await p.media.upload(
          actor(res),
          workspace(req),
          req.body,
          req.get("Content-Type") ?? "",
          name,
          key(req)
        ),
        201
      );
    })
  );
  router.get(
    "/workspaces/:workspaceId/media/:id",
    wrap(async (req, res) => {
      const result = await p.store.run(actor(res), workspace(req), "read", t =>
        p.media.fetch(t, uuid(String(req.params.id)))
      );
      res.set(
        "Content-Disposition",
        'inline; filename="asset.' +
          (result.asset.contentType === "image/png" ? "png" : "jpg") +
          '"'
      );
      return res.type(result.asset.contentType).send(result.bytes);
    })
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/review",
    wrap(async (req, res) =>
      send(
        res,
        "PublicationReview",
        await p.execution.review(
          actor(res),
          workspace(req),
          uuid(String(req.params.id)),
          input("TargetsRequest", req.body)
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/publish",
    wrap(async (req, res) =>
      send(
        res,
        "MarketingJob",
        await tenant(req, res, "editor", t =>
          p.execution.enqueue(
            t,
            uuid(String(req.params.id)),
            input("ApproveRequest", req.body),
            key(req),
            "publish"
          )
        ),
        202
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/action-review",
    wrap(async (req, res) =>
      send(
        res,
        "ActionReview",
        await tenant(req, res, "editor", t =>
          p.execution.actionReview(
            t,
            uuid(String(req.params.id)),
            input("ActionRequest", req.body)
          )
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/actions",
    wrap(async (req, res) =>
      send(
        res,
        "MarketingJob",
        await tenant(req, res, "editor", t =>
          p.execution.enqueue(
            t,
            uuid(String(req.params.id)),
            input("ApproveRequest", req.body),
            key(req),
            "action"
          )
        ),
        202
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/plans/:id/remote",
    wrap(async (req, res) =>
      send(
        res,
        "RemoteCampaignList",
        await tenant(req, res, "read", t =>
          p.execution.remotes(t, uuid(String(req.params.id)))
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/jobs",
    wrap(async (req, res) =>
      send(
        res,
        "JobList",
        await tenant(req, res, "read", t => p.execution.jobs(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/jobs/:id/cancel",
    wrap(async (req, res) =>
      send(
        res,
        "MarketingJob",
        await tenant(req, res, "editor", t =>
          p.execution.cancel(t, uuid(String(req.params.id)), key(req))
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/jobs/:id",
    wrap(async (req, res) =>
      send(
        res,
        "MarketingJob",
        await tenant(req, res, "read", t =>
          p.execution.job(t, uuid(String(req.params.id)))
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/plans/:id/metrics",
    wrap(async (req, res) =>
      send(
        res,
        "MetricsReport",
        await tenant(req, res, "read", t =>
          p.metrics.report(
            t,
            uuid(String(req.params.id)),
            String(req.query.from ?? ""),
            String(req.query.to ?? ""),
            req.query.provider === undefined
              ? undefined
              : String(req.query.provider)
          )
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/plans/:id/metrics.csv",
    wrap(async (req, res) => {
      const report = await tenant<
        Awaited<ReturnType<Product["metrics"]["report"]>>
      >(req, res, "read", t =>
        p.metrics.report(
          t,
          uuid(String(req.params.id)),
          String(req.query.from ?? ""),
          String(req.query.to ?? ""),
          req.query.provider === undefined
            ? undefined
            : String(req.query.provider)
        )
      );
      return res
        .set("Content-Disposition", 'attachment; filename="gaia-metricas.csv"')
        .type("text/csv; charset=utf-8")
        .send(p.metrics.csv(report));
    })
  );
  router.get(
    "/workspaces/:workspaceId/decisions",
    wrap(async (req, res) =>
      send(
        res,
        "DecisionList",
        await tenant(req, res, "read", t => p.decisions.list(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/decisions",
    wrap(async (req, res) =>
      send(
        res,
        "Decision",
        await p.decisions.propose(
          actor(res),
          workspace(req),
          uuid(String(req.params.id)),
          input("DecisionRequest", req.body),
          key(req)
        ),
        201
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/decisions/:id",
    wrap(async (req, res) =>
      send(
        res,
        "Decision",
        await tenant(req, res, "editor", t =>
          p.decisions.approve(
            t,
            uuid(String(req.params.id)),
            input("DecisionApproval", req.body),
            key(req)
          )
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/refresh",
    wrap(async (req, res) =>
      send(
        res,
        "RemoteCampaignList",
        await p.execution.refresh(
          actor(res),
          workspace(req),
          uuid(String(req.params.id))
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/recovery/authorize",
    wrap(async (req, res) => {
      const b = input("RecoveryAuthorize", req.body);
      return send(
        res,
        "RecoveryGrant",
        await p.recovery.authorize(
          actor(res),
          workspace(req),
          b.password,
          b.operation
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/recovery/export",
    wrap(async (req, res) => {
      const b = input("RecoveryExport", req.body),
        release = await p.recovery.acquire(
          actor(res),
          workspace(req),
          b.grant,
          "export"
        );
      try {
        const bytes = await p.recovery.native!.export(b.passphrase);
        return res
          .set(
            "Content-Disposition",
            'attachment; filename="gaia-portatil.gaia"'
          )
          .type("application/octet-stream")
          .send(bytes);
      } catch {
        throw new ApplicationError("BACKUP_INVALID");
      } finally {
        release();
      }
    })
  );
  router.post(
    "/workspaces/:workspaceId/recovery/restore",
    (req, res, next) => {
      void p.recovery
        .acquire(
          actor(res),
          workspace(req),
          req.get("X-Recovery-Grant") ?? "",
          "restore"
        )
        .then(release => {
          res.locals.releaseRecovery = release;
          const onClose = () => {
            if (!res.locals.recoveryProcessing) release();
          };
          res.once("close", onClose);
          res.once("finish", onClose);
          next();
        })
        .catch(next);
    },
    raw({ type: "application/octet-stream", limit: "129mb" }),
    wrap(async (req, res) => {
      res.locals.recoveryProcessing = true;
      try {
        const encoded = req.get("X-Backup-Passphrase") ?? "",
          passphrase = Buffer.from(encoded, "base64url").toString("utf8");
        if (
          !/^[A-Za-z0-9_-]{1,1400}$/.test(encoded) ||
          Buffer.from(passphrase).toString("base64url") !== encoded ||
          passphrase.length < 16 ||
          passphrase.length > 256 ||
          !Buffer.isBuffer(req.body)
        )
          throw new ApplicationError("INVALID_INPUT");
        const result = await p.recovery.native!.restore(req.body, passphrase);
        return send(res, "RecoveryResult", result);
      } catch {
        throw new ApplicationError("BACKUP_INVALID");
      } finally {
        (res.locals.releaseRecovery as () => void)();
      }
    })
  );
  router.post(
    "/workspaces/:workspaceId/integrations/:id/transcribe",
    largeBody,
    raw({
      type: ["audio/webm", "audio/ogg", "audio/wav", "audio/mpeg"],
      limit: "5mb",
    }),
    wrap(async (req, res) =>
      send(
        res,
        "VoiceTranscript",
        await p.voice.transcribe(
          actor(res),
          workspace(req),
          uuid(String(req.params.id)),
          req.body,
          req.get("Content-Type") ?? "",
          key(req)
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/live-voice",
    wrap(async (req, res) =>
      send(
        res,
        "LiveVoiceSession",
        await p.liveVoice.create(
          actor(res),
          workspace(req),
          input("LiveVoiceRequest", req.body),
          key(req)
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/live-voice/:id/end",
    wrap(async (req, res) =>
      send(
        res,
        "LiveVoiceEndResult",
        await p.liveVoice.end(
          actor(res),
          workspace(req),
          uuid(String(req.params.id))
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/contacts",
    wrap(async (req, res) =>
      send(
        res,
        "ContactList",
        await tenant(req, res, "read", t => p.messaging.contacts(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/contacts",
    wrap(async (req, res) => {
      const b = input("ContactInput", req.body);
      if (b.allowApprovals)
        await p.auth.verifyCurrentPassword(actor(res), b.password);
      return send(
        res,
        "Contact",
        await tenant(req, res, b.allowApprovals ? "owner" : "editor", t =>
          p.messaging.saveContact(t, b, key(req))
        ),
        201
      );
    })
  );
  router.put(
    "/workspaces/:workspaceId/contacts/:id",
    wrap(async (req, res) => {
      const b = input("ContactUpdate", req.body);
      if (b.allowApprovals)
        await p.auth.verifyCurrentPassword(actor(res), b.password);
      return send(
        res,
        "Contact",
        await tenant(req, res, b.allowApprovals ? "owner" : "editor", t =>
          p.messaging.saveContact(t, b, key(req), uuid(String(req.params.id)))
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/integrations/:id/templates",
    wrap(async (req, res) =>
      send(
        res,
        "MessageTemplateList",
        await p.messaging.templates(
          actor(res),
          workspace(req),
          uuid(String(req.params.id))
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/notifications/review",
    wrap(async (req, res) =>
      send(
        res,
        "MessageReview",
        await tenant(req, res, "editor", t =>
          p.messaging.review(t, input("MessageReviewRequest", req.body))
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/notifications",
    wrap(async (req, res) =>
      send(
        res,
        "Notification",
        await tenant(req, res, "editor", t =>
          p.messaging.enqueue(t, input("MessageApprove", req.body), key(req))
        ),
        202
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/notifications",
    wrap(async (req, res) =>
      send(
        res,
        "NotificationList",
        await tenant(req, res, "read", t => p.messaging.list(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/archive",
    wrap(async (req, res) =>
      send(
        res,
        "Plan",
        await tenant(req, res, "editor", t =>
          p.plans.archive(
            t,
            uuid(String(req.params.id)),
            input("VersionRequest", req.body).version,
            key(req)
          )
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/recovery/automatic",
    wrap(async (req, res) =>
      send(
        res,
        "AutomaticBackupList",
        await p.recovery.automaticCopies(actor(res), workspace(req))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/recovery/automatic/:id/restore",
    wrap(async (req, res) => {
      const b = input("AutomaticRestore", req.body),
        release = await p.recovery.acquire(
          actor(res),
          workspace(req),
          b.grant,
          "restore"
        );
      try {
        return send(
          res,
          "RecoveryResult",
          await p.recovery.native!.restoreAutomatic(String(req.params.id))
        );
      } catch {
        throw new ApplicationError("BACKUP_INVALID");
      } finally {
        release();
      }
    })
  );
  router.post(
    "/workspaces/:workspaceId/plans/:id/duplicate",
    wrap(async (req, res) =>
      send(
        res,
        "Plan",
        await tenant(req, res, "editor", t =>
          p.plans.duplicate(
            t,
            uuid(String(req.params.id)),
            input("PlanDuplicate", req.body).name,
            key(req)
          )
        ),
        201
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/plans/:id/comparison",
    wrap(async (req, res) =>
      send(
        res,
        "MetricsComparison",
        await tenant(req, res, "read", t =>
          p.metrics.compare(
            t,
            uuid(String(req.params.id)),
            String(req.query.from ?? ""),
            String(req.query.to ?? ""),
            req.query.provider === undefined
              ? undefined
              : String(req.query.provider)
          )
        )
      )
    )
  );
  return router;
}
