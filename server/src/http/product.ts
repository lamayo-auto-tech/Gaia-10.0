import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { randomBytes } from "node:crypto";
import cookie from "cookie";
import type { Product } from "../bootstrap/product.js";
import { commercialRouter } from "./commercial.js";
import { desktopPremiumRequirement, verifyDesktopPremium } from "./desktop-freemium.js";
import { input, conforms, type SchemaName } from "./contracts.js";
import { ApplicationError } from "../domain/errors.js";
import { uuid, refreshLifetimeSeconds } from "../modules/auth/domain.js";
export function productRouter(p: Product, web = false) {
  const router = Router();
  const wrap =
    (fn: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => {
      void fn(req, res).catch(next);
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
  const cookies = (req: Request) => cookie.parse(req.headers.cookie ?? "");
  const refresh = (req: Request) => cookies(req).gaia_refresh ?? "";
  const proof = (req: Request) => req.get("X-CSRF-Token");
  const key = (req: Request) => uuid(req.get("Idempotency-Key") ?? "");
  const actor = (req: Request) => {
    const token = req.get("Authorization");
    if (!token || !/^Bearer [A-Za-z0-9_-]{43}$/.test(token))
      throw new ApplicationError("UNAUTHENTICATED");
    return p.auth.authenticate(token.slice(7));
  };
  const setRefresh = (
    req: Request,
    res: Response,
    token: string,
    maxAge = refreshLifetimeSeconds
  ) =>
    res.setHeader(
      "Set-Cookie",
      cookie.serialize("gaia_refresh", token, {
        httpOnly: true,
        sameSite: "strict",
        secure: req.secure,
        path: "/api/v1/auth",
        maxAge,
      })
    );
  router.use((req, _res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origin = req.get("Origin"),
        expected = (req.secure ? "https://" : "http://") + req.get("Host");
      if (origin !== expected)
        return next(new ApplicationError("CSRF_INVALID"));
    }
    next();
  });
  // The client-side lock is only UX. A direct local HTTP call to any
  // restricted operation must independently prove paid access through the
  // remote GAIA licensing service. Free dashboard/drafts remain accessible.
  router.use("/workspaces/:workspaceId", (req, _res, next) => {
    if(web || process.env.GAIA_DESKTOP_FREEMIUM_ENABLED!=="true")return next();
    const minimum=desktopPremiumRequirement(req.path,req.method);
    if(!minimum)return next();
    void (async ()=>{
      await actor(req);
      await verifyDesktopPremium(req,minimum);
      next();
    })().catch(next);
  });
  router.get(
    "/auth/bootstrap",
    wrap(async (req, res) => {
      const nonce = randomBytes(32).toString("base64url");
      res.setHeader(
        "Set-Cookie",
        cookie.serialize("gaia_preauth", nonce, {
          httpOnly: true,
          sameSite: "strict",
          secure: req.secure,
          path: "/api/v1/auth",
          maxAge: 600,
        })
      );
      return send(res, "AuthBootstrap", {
        registrationOpen: await p.auth.needsBootstrap(),
        csrfToken: p.auth.preauthCsrf(nonce),
        ...(web ? { deployment: "web", setupTokenRequired: true } : {}),
      });
    })
  );
  router.post(
    "/auth/register",
    wrap(async (req, res) => {
      p.auth.verifyPreauth(cookies(req).gaia_preauth, proof(req));
      const body = input("RegisterRequest", req.body);
      return send(
        res,
        "RegisterResult",
        await p.auth.register(
          body,
          key(req),
          req.get("X-Gaia-Bootstrap-Token"),
          req.ip ?? "local",
          !web // Open local Free self-registration, never public cloud admin provisioning.
        ),
        201
      );
    })
  );
  router.post(
    "/auth/login",
    wrap(async (req, res) => {
      p.auth.verifyPreauth(cookies(req).gaia_preauth, proof(req));
      const body = input("LoginRequest", req.body),
        result = await p.auth.login(
          body.email,
          body.password,
          req.ip ?? "local"
        );
      setRefresh(req, res, result.refreshToken);
      return send(res, "Session", result.body);
    })
  );
  router.get(
    "/auth/session",
    wrap(async (req, res) =>
      send(res, "SessionProof", await p.auth.session(refresh(req)))
    )
  );
  router.post(
    "/auth/refresh",
    wrap(async (req, res) => {
      input("Empty", req.body);
      const result = await p.auth.refresh(refresh(req), proof(req));
      setRefresh(req, res, result.refreshToken);
      return send(res, "Session", result.body);
    })
  );
  router.post(
    "/auth/logout",
    wrap(async (req, res) => {
      input("Empty", req.body);
      await p.auth.logout(refresh(req), proof(req));
      setRefresh(req, res, "", 0);
      return res.status(204).end();
    })
  );
  router.get(
    "/auth/sessions",
    wrap(async (req, res) =>
      send(res, "SessionList", await p.auth.sessions(await actor(req)))
    )
  );
  router.delete(
    "/auth/sessions/:id",
    wrap(async (req, res) =>
      send(
        res,
        "SessionRevoked",
        await p.auth.revoke(
          await actor(req),
          String(req.params.id),
          refresh(req),
          proof(req)
        )
      )
    )
  );
  router.post(
    "/auth/recovery/key",
    wrap(async (req, res) => {
      if (web) throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
      const body = input("PasswordRecoveryKeyRequest", req.body);
      const result = await p.auth.issueRecoveryKey(
        await actor(req),
        body.currentPassword,
        refresh(req),
        proof(req)
      );
      return send(res, "PasswordRecoveryKeyResult", result);
    })
  );
  router.post(
    "/auth/recovery/reset",
    wrap(async (req, res) => {
      if (web) throw new ApplicationError("CAPABILITY_NOT_SUPPORTED");
      p.auth.verifyPreauth(cookies(req).gaia_preauth, proof(req));
      const body = input("PasswordRecoveryResetRequest", req.body);
      const result = await p.auth.recoverPassword(
        body.email,
        body.recoveryCode,
        body.newPassword,
        req.ip ?? "local"
      );
      return send(res, "PasswordRecoveryResetResult", result);
    })
  );
  router.post(
    "/auth/password",
    wrap(async (req, res) => {
      const b = input("PasswordChangeRequest", req.body),
        r = await p.auth.changePassword(
          await actor(req),
          b.currentPassword,
          b.newPassword,
          refresh(req),
          proof(req)
        );
      setRefresh(req, res, r.refreshToken);
      return send(res, "Session", r.body);
    })
  );
  router.get(
    "/workspaces",
    wrap(async (req, res) =>
      send(res, "WorkspaceList", await p.workspaces.list(await actor(req)))
    )
  );
  router.post(
    "/workspaces",
    wrap(async (req, res) => {
      const b = input("WorkspaceCreate", req.body);
      return send(
        res,
        "Workspace",
        await p.workspaces.create(await actor(req), b.name, key(req)),
        201
      );
    })
  );
  router.post(
    "/invitations/accept",
    wrap(async (req, res) => {
      const b = input("InvitationAccept", req.body);
      return send(
        res,
        "InvitationAccepted",
        await p.workspaces.accept(await actor(req), b.inviteCode)
      );
    })
  );
  const tenant = (
    req: Request,
    access: "read" | "editor" | "owner",
    fn: Parameters<Product["store"]["run"]>[3]
  ) =>
    actor(req).then(a =>
      p.store.run(a, String(req.params.workspaceId), access, fn)
    );
  const billingWorkspace = (req: Request) =>
    uuid(String(req.params.workspaceId));
  router.get(
    "/workspaces/:workspaceId/billing",
    wrap(async (req, res) =>
      send(
        res,
        "BillingSnapshot",
        await p.billing.snapshot(await actor(req), billingWorkspace(req))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/billing/checkout",
    wrap(async (req, res) => {
      input("Empty", req.body);
      return send(
        res,
        "BillingLink",
        await p.billing.checkout(
          await actor(req),
          billingWorkspace(req),
          key(req)
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/billing/portal",
    wrap(async (req, res) => {
      input("Empty", req.body);
      return send(
        res,
        "BillingLink",
        await p.billing.portal(
          await actor(req),
          billingWorkspace(req),
          key(req)
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/billing/sync",
    wrap(async (req, res) => {
      input("Empty", req.body);
      return send(
        res,
        "BillingSnapshot",
        await p.billing.sync(await actor(req), billingWorkspace(req))
      );
    })
  );
  router.get(
    "/workspaces/:workspaceId/billing/invoices",
    wrap(async (req, res) =>
      send(
        res,
        "BillingInvoices",
        await p.billing.invoices(await actor(req), billingWorkspace(req))
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/billing/profile",
    wrap(async (req, res) =>
      send(
        res,
        "BillingProfile",
        await p.billing.getProfile(await actor(req), billingWorkspace(req))
      )
    )
  );
  router.put(
    "/workspaces/:workspaceId/billing/profile",
    wrap(async (req, res) => {
      const b = input("BillingProfileInput", req.body);
      return send(
        res,
        "BillingProfile",
        await p.billing.profile(
          await actor(req),
          billingWorkspace(req),
          b.personType
        )
      );
    })
  );
  router.get(
    "/workspaces/:workspaceId/members",
    wrap(async (req, res) =>
      send(
        res,
        "MemberList",
        await tenant(req, "read", t => p.workspaces.members(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/invitations",
    wrap(async (req, res) => {
      const b = input("InviteCreate", req.body);
      return send(
        res,
        "Invitation",
        await tenant(req, "editor", t =>
          p.workspaces.invite(t, b.email, b.role, key(req))
        ),
        201
      );
    })
  );
  router.patch(
    "/workspaces/:workspaceId/members/:id",
    wrap(async (req, res) => {
      const b = input("MemberChange", req.body);
      return send(
        res,
        "MemberChanged",
        await tenant(req, "editor", t =>
          p.workspaces.changeMember(t, String(req.params.id), b.role, key(req))
        )
      );
    })
  );
  router.delete(
    "/workspaces/:workspaceId/members/:id",
    wrap(async (req, res) =>
      send(
        res,
        "MemberChanged",
        await tenant(req, "editor", t =>
          p.workspaces.changeMember(
            t,
            String(req.params.id),
            undefined,
            key(req)
          )
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/audit",
    wrap(async (req, res) =>
      send(
        res,
        "AuditList",
        await tenant(req, "editor", t =>
          p.audit.list(
            t,
            typeof req.query.before === "string" ? req.query.before : undefined
          )
        )
      )
    )
  );
  router.get(
    "/workspaces/:workspaceId/campaigns",
    wrap(async (req, res) =>
      send(
        res,
        "CampaignList",
        await tenant(req, "read", t =>
          p.campaigns.list(
            t,
            typeof req.query.before === "string" ? req.query.before : undefined
          )
        )
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/campaigns",
    wrap(async (req, res) => {
      const b = input("CampaignInput", req.body);
      return send(
        res,
        "Campaign",
        await tenant(req, "editor", t => p.campaigns.save(t, b, key(req))),
        201
      );
    })
  );
  router.put(
    "/workspaces/:workspaceId/campaigns/:id",
    wrap(async (req, res) => {
      const b = input("CampaignUpdate", req.body);
      return send(
        res,
        "Campaign",
        await tenant(req, "editor", t =>
          p.campaigns.save(
            t,
            b,
            key(req),
            uuid(String(req.params.id)),
            b.version
          )
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/campaigns/:id/archive",
    wrap(async (req, res) => {
      const b = input("VersionRequest", req.body);
      return send(
        res,
        "Campaign",
        await tenant(req, "editor", t =>
          p.campaigns.archive(
            t,
            uuid(String(req.params.id)),
            b.version,
            key(req)
          )
        )
      );
    })
  );
  router.get(
    "/workspaces/:workspaceId/integrations",
    wrap(async (req, res) =>
      send(
        res,
        "IntegrationList",
        await tenant(req, "read", t => p.connections.list(t))
      )
    )
  );
  router.post(
    "/workspaces/:workspaceId/integrations",
    wrap(async (req, res) => {
      const b = input("ConnectionCreate", req.body);
      return send(
        res,
        "Integration",
        await tenant(req, "editor", t => p.connections.save(t, b, key(req))),
        201
      );
    })
  );
  router.put(
    "/workspaces/:workspaceId/integrations/:id",
    wrap(async (req, res) => {
      const b = input("ConnectionUpdate", req.body);
      return send(
        res,
        "Integration",
        await tenant(req, "editor", t =>
          p.connections.save(t, b, key(req), uuid(String(req.params.id)))
        )
      );
    })
  );
  router.delete(
    "/workspaces/:workspaceId/integrations/:id",
    wrap(async (req, res) => {
      const b = input("VersionRequest", req.body);
      return send(
        res,
        "Integration",
        await tenant(req, "editor", t =>
          p.connections.disconnect(
            t,
            uuid(String(req.params.id)),
            b.version,
            key(req)
          )
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/integrations/:id/verify",
    wrap(async (req, res) => {
      const b = input("VersionRequest", req.body);
      return send(
        res,
        "Integration",
        await p.connections.verify(
          await actor(req),
          uuid(String(req.params.workspaceId)),
          uuid(String(req.params.id)),
          b.version
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/integrations/:id/model",
    wrap(async (req, res) => {
      const b = input("ModelSelection", req.body);
      return send(
        res,
        "Integration",
        await tenant(req, "editor", t =>
          p.connections.model(
            t,
            uuid(String(req.params.id)),
            b.model,
            b.version,
            key(req)
          )
        )
      );
    })
  );
  router.post(
    "/workspaces/:workspaceId/assistant",
    wrap(async (req, res) => {
      const b = input("AssistantRequest", req.body);
      return send(
        res,
        "AssistantResponse",
        await p.assistant.ask(
          await actor(req),
          String(req.params.workspaceId),
          b,
          key(req)
        )
      );
    })
  );
  router.use(commercialRouter(p));
  return router;
}
