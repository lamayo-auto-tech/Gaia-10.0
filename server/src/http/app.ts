import { ApplicationError } from "../domain/errors.js";
import { productRouter } from "./product.js";
import type { Product } from "../bootstrap/product.js";
import express, { type ErrorRequestHandler } from "express";
import { randomUUID } from "node:crypto";
import type { DatabasePort } from "../adapters/postgres/database.js";
import { conforms, contract } from "./contracts.js";
import { problem } from "./errors.js";
import { log } from "../adapters/observability/logger.js";

export function createApp(
  database: DatabasePort,
  desktop?: { staticDirectory: string },
  product?: Product
) {
  const app = express();
  app.disable("x-powered-by");
  app.disable("etag");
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
      const host = `127.0.0.1:${req.socket.localPort}`;
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== `http://${host}`)
      ) {
        return problem(req, res, 404, "NOT_FOUND");
      }
      res.set(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'"
      );
      next();
    });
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
  if (product) app.use("/api/v1", productRouter(product));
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
    if (error instanceof ApplicationError)
      return problem(req, res, error.status, error.code, error.fields);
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
