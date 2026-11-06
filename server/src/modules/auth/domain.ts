import { ApplicationError } from "../../domain/errors.js";
export const accessLifetimeSeconds = 10 * 60;
export const refreshLifetimeSeconds = 30 * 24 * 60 * 60;
export function normalizedEmail(input: string): string {
  const email = input.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(
      email
    )
  )
    throw new ApplicationError("INVALID_INPUT");
  return email;
}
export function validatePassword(value: string): void {
  if (
    value.length < 12 ||
    value.length > 128 ||
    value.includes(String.fromCharCode(0))
  )
    throw new ApplicationError("INVALID_INPUT");
}
export function assertToken(
  value: string | undefined
): asserts value is string {
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value))
    throw new ApplicationError("UNAUTHENTICATED");
}
export function uuid(value: string): string {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
      value
    )
  )
    throw new ApplicationError("INVALID_INPUT");
  return value;
}
