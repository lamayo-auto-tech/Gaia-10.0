import type { Request, Response } from "express";
import { conforms } from "./contracts.js";

export type ProblemCode =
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
  code: ProblemCode
) {
  const body = {
    type: `urn:gaia:problem:${code.toLowerCase()}`,
    title:
      code === "DEPENDENCY_UNAVAILABLE"
        ? "Dependência indisponível"
        : "A requisição não pôde ser atendida",
    status,
    code,
    instance: req.path,
    request_id: String(res.locals.requestId),
  };
  if (!conforms("Problem", body)) throw new Error("PROBLEM_CONTRACT_INVALID");
  res.status(status).type("application/problem+json").json(body);
}
