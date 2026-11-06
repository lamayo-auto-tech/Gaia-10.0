import type { Request, Response } from "express";
import { conforms } from "./contracts.js";
import { problemCatalog, type ApplicationCode } from "../domain/errors.js";

export type ProblemCode =
  | ApplicationCode
  | "INVALID_JSON"
  | "BODY_TOO_LARGE"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "INTERNAL_ERROR"
  | "DEPENDENCY_UNAVAILABLE";
export function problem(
  req: Request,
  res: Response,
  status: number,
  code: ProblemCode,
  fields?: Record<string, string>
) {
  const body = {
    type: `urn:gaia:problem:${code.toLowerCase()}`,
    title:
      code === "DEPENDENCY_UNAVAILABLE"
        ? "Dependência indisponível"
        : code in problemCatalog
          ? problemCatalog[code as ApplicationCode][1]
          : "A requisição não pôde ser atendida",
    status,
    code,
    instance: req.path,
    request_id: String(res.locals.requestId),
    ...(fields && Object.keys(fields).length ? { field_errors: fields } : {}),
  };
  if (!conforms("Problem", body)) throw new Error("PROBLEM_CONTRACT_INVALID");
  res.status(status).type("application/problem+json").json(body);
}
