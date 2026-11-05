import { ApplicationError } from "../../domain/errors.js";

export type Role = "owner" | "admin" | "analyst";
export function requireEditor(role: Role): void {
  if (role === "analyst") throw new ApplicationError("PERMISSION_MISSING");
}
export function requireOwner(role: Role): void {
  if (role !== "owner") throw new ApplicationError("PERMISSION_MISSING");
}
export function authorizeInvitation(actor: Role, target: Role): void {
  if (actor === "analyst" || (actor === "admin" && target !== "analyst"))
    throw new ApplicationError("PERMISSION_MISSING");
}
export function authorizeMemberChange(
  actorId: string,
  targetId: string,
  actor: Role,
  before: Role,
  after?: Role
): void {
  requireEditor(actor);
  if (actorId === targetId) throw new ApplicationError("SELF_ROLE_CHANGE");
  if (
    actor === "admin" &&
    (before !== "analyst" || (after && after !== "analyst"))
  )
    throw new ApplicationError("PERMISSION_MISSING");
}
export function normalizedName(value: string): string {
  const text = value.trim().normalize("NFC");
  if (
    !text ||
    text.length > 100 ||
    Array.from(text).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw new ApplicationError("INVALID_INPUT");
  return text;
}
