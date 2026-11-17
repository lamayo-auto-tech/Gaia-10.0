import { ApplicationError } from "../domain/errors.js";
import { productRouter } from "./product.js";
import type { Product } from "../bootstrap/product.js";
import express, { type ErrorRequestHandler } from "express";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { publicOrigin } from "../bootstrap/cloud.js";
import type { DatabasePort } from "../adapters/postgres/database.js";
import { conforms, contract } from "./contracts.js";
import { problem } from "./errors.js";
import { log } from "../adapters/observability/logger.js";

export function createApp(
  database: DatabasePort,
  desktop?: {
    staticDirectory: string;
    web?: { publicOrigin: string; originToken: string };
  },
  product?: Product
) {
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");
  const web = desktop?.web;
  if (web) {
    publicOrigin(web.publicOrigin);
    if (!/^[A-Za-z0-9_-]{43}$/.test(web.originToken))
      throw new Error("CONFIG_CLOUD_TOKENS_INVALID");
    app.set("trust proxy", 2);
  }
  app.use((_req, res, next) => {
    res.locals.requestId = randomUUID();
    res.set({
      "X-Request-Id": res.locals.requestId,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    res.on("finish", () =>
      log("http_response", {
        request_id: res.locals.requestId,
        status: res.statusCode,
      })
    );
    next();
  });
  if (desktop) {
    app.use((req, res, next) => {
      if (web) {
        // ALB health probes carry neither the public host nor the edge secret.
        if (
          ["GET", "HEAD"].includes(req.method) &&
          ["/api/v1/health/live", "/api/v1/health/ready"].includes(req.path)
        )
          return next();
        const token = Buffer.from(req.get("X-Gaia-Origin") ?? ""),
          expected = Buffer.from(web.originToken);
        if (
          req.get("Host") !== new URL(web.publicOrigin).host ||
          token.length !== expected.length ||
          !timingSafeEqual(token, expected) ||
          (req.get("Origin") && req.get("Origin") !== web.publicOrigin)
        )
          return problem(req, res, 404, "NOT_FOUND");
        // Only authenticated edge requests reach this point. CloudFront redirects viewers to HTTPS.
        req.headers["x-forwarded-proto"] = "https";
        res.set("Strict-Transport-Security", "max-age=31536000");
      }
      const host = `127.0.0.1:${req.socket.localPort}`;
      if (
        !web &&
        (req.headers.host !== host ||
          (req.headers.origin && req.headers.origin !== `http://${host}`))
      ) {
        return problem(req, res, 404, "NOT_FOUND");
      }
      // GAIA Windows commercial login and licensing use this exact HTTPS
      // Supabase project. A self-only connect-src prevents the renderer's
      // fetch() from ever reaching Supabase, surfacing as "Failed to fetch".
      // Keep browser-hosted GAIA strictly same-origin; never allow wildcard
      // hosts, HTTP, or arbitrary third-party connections.
      const commerceConnectSource = web
        ? ""
        : " https://mcyazcafcjefpqawepcy.supabase.co";
      res.set(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'" +
          commerceConnectSource +
          "; object-src 'none'; frame-ancestors 'none'; base-uri 'self'"
      );
      next();
    });
  }
  const unavailablePage = (res: express.Response, restored = false) =>
    res
      .status(503)
      .type("html")
      .send(
        '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GAIA</title><main><h1>GAIA</h1><p>' +
          (web
            ? "Não foi possível abrir esta tela agora. Aguarde e tente novamente."
            : restored
              ? "Seus dados foram restaurados. Feche e abra o GAIA para continuar."
              : "Não foi possível abrir esta tela agora. Aguarde e tente novamente. Se o problema continuar, feche e abra o GAIA.") +
          (web
            ? "</p><p>Se o problema continuar, contate o responsável por esta instalação.</p>"
            : "</p><p>Seus dados permanecem neste computador. Preserve suas cópias de segurança.</p>") +
          '<a href="/">Tentar novamente</a></main></html>'
      );
  const isPage = (req: express.Request) =>
    Boolean(desktop && req.path === "/" && req.method === "GET");
  let pendingRequests = 0;
  app.use((req, res, next) => {
    if (pendingRequests >= 128) {
      res.set("Retry-After", "1");
      if (isPage(req)) return unavailablePage(res);
      return problem(req, res, 503, "QUEUE_FULL");
    }
    pendingRequests++;
    let released = false;
    const release = () => {
      if (!released) {
        released = true;
        pendingRequests--;
      }
    };
    res.once("finish", release);
    res.once("close", release);
    next();
  });
  if (product)
    app.use((req, res, next) => {
      if (product.recovery.needsRestart) {
        if (isPage(req)) return unavailablePage(res, true);
        return problem(req, res, 503, "RESTART_REQUIRED");
      }
      next();
    });
  if (product) {
    app.post(
      "/api/v1/webhooks/stripe",
      express.raw({ type: "application/json", limit: "256kb" }),
      (req, res, next) => {
        void product.billing
          .webhook(req.body, req.get("Stripe-Signature") ?? "")
          .then(result => res.json(result))
          .catch(next);
      }
    );
    app.get("/api/v1/webhooks/whatsapp/:workspaceId/:id", (req, res, next) => {
      void product.messaging
        .verifyWebhook(
          String(req.params.workspaceId),
          String(req.params.id),
          String(req.query["hub.mode"] ?? ""),
          String(req.query["hub.verify_token"] ?? ""),
          String(req.query["hub.challenge"] ?? "")
        )
        .then(challenge => res.type("text/plain").send(challenge))
        .catch(next);
    });
    app.post(
      "/api/v1/webhooks/whatsapp/:workspaceId/:id",
      express.raw({ type: "application/json", limit: "64kb" }),
      (req, res, next) => {
        void product.messaging
          .webhook(
            String(req.params.workspaceId),
            String(req.params.id),
            req.body,
            req.get("X-Hub-Signature-256") ?? ""
          )
          .then(result => res.json(result))
          .catch(next);
      }
    );
  }
  app.use(express.json({ limit: "64kb", strict: true }));
  app.get("/api/v1/health/live", (_req, res, next) => {
    const body = {
      status: "live",
      service: "gaia-api",
      milestone: product ? "M1" : "M0",
      version: contract.info.version,
    };
    if (!conforms("Live", body))
      return next(new Error("RESPONSE_CONTRACT_INVALID"));
    res.json(body);
  });
  app.get("/api/v1/health/ready", async (req, res, next) => {
    try {
      const body = await database.readiness();
      if (!conforms("Ready", body))
        return next(new Error("RESPONSE_CONTRACT_INVALID"));
      res.json(body);
    } catch {
      problem(req, res, 503, "DEPENDENCY_UNAVAILABLE");
    }
  });
  if (product) app.use("/api/v1", productRouter(product, Boolean(web)));
  if (desktop) {
    app.get("/", (_req, res) =>
      res.sendFile("index.html", { root: desktop.staticDirectory })
    );
    app.use(
      "/assets",
      express.static(`${desktop.staticDirectory}/assets`, {
        index: false,
        dotfiles: "deny",
      })
    );
    app.get("/logo.png", (_req, res) =>
      res.sendFile("logo.png", { root: desktop.staticDirectory })
    );
  }
  app.use((req, res) => {
    if (Object.hasOwn(contract.paths, req.path)) {
      res.set("Allow", "GET, HEAD");
      return problem(req, res, 405, "METHOD_NOT_ALLOWED");
    }
    problem(req, res, 404, "NOT_FOUND");
  });
  const onError: ErrorRequestHandler = (error: unknown, req, res, _next) => {
    if (res.headersSent) return res.end();
    if (isPage(req)) {
      log(
        "http_error",
        { request_id: res.locals.requestId, code: "VIEW_UNAVAILABLE" },
        "error"
      );
      return unavailablePage(res);
    }
    if (error instanceof ApplicationError) {
      if (
        Number.isSafeInteger(error.retryAfterSeconds) &&
        error.retryAfterSeconds! > 0 &&
        error.retryAfterSeconds! <= 172800
      )
        res.set("Retry-After", String(error.retryAfterSeconds));
      else if (error.code === "PROVIDER_RATE_LIMITED")
        res.set("Retry-After", "15");
      else if (error.code === "QUEUE_FULL" || error.code === "RATE_LIMITED")
        res.set("Retry-After", error.code === "QUEUE_FULL" ? "1" : "15");
      return problem(req, res, error.status, error.code, error.fields);
    }
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? error.status
        : undefined;
    const code =
      status === 400
        ? "INVALID_JSON"
        : status === 413
          ? "BODY_TOO_LARGE"
          : "INTERNAL_ERROR";
    log("http_error", { request_id: res.locals.requestId, code }, "error");
    problem(req, res, status === 400 || status === 413 ? status : 500, code);
  };
  app.use(onError);
  return app;
}
