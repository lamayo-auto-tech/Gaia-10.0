import { createHash } from "node:crypto";
import { ApplicationError, type ApplicationCode } from "../../domain/errors.js";
import type {
  NativeDraft,
  NativePublication,
  NativeReceipt,
} from "./native-types.js";
export function nativeFail(code: ApplicationCode = "INVALID_INPUT"): never {
  throw new ApplicationError(code);
}
export function nativeObject(
  value: unknown,
  code: ApplicationCode = "PROVIDER_UNAVAILABLE"
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return nativeFail(code);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null)
    return nativeFail(code);
  for (const key of Reflect.ownKeys(value)) {
    const d = Object.getOwnPropertyDescriptor(value, key);
    if (typeof key !== "string" || !d?.enumerable || !("value" in d))
      return nativeFail(code);
  }
  return value as Record<string, unknown>;
}
export function nativeExact(
  value: unknown,
  keys: string[],
  optional: string[] = []
) {
  const o = nativeObject(value, "INVALID_INPUT");
  if (
    keys.some(k => !Object.hasOwn(o, k)) ||
    Object.keys(o).some(k => !keys.includes(k) && !optional.includes(k))
  )
    nativeFail();
  return o;
}
export function nativeText(value: unknown, max = 255): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    Array.from(value).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    return nativeFail();
  return value;
}
export function nativeId(value: unknown, pattern = /^[1-9]\d{0,29}$/): string {
  const s = nativeText(value, 200);
  if (!pattern.test(s)) return nativeFail();
  return s;
}
export const nativeUuid = (v: unknown) =>
  nativeId(
    v,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  );
export function nativeInteger(value: unknown, positive = true): string {
  if (
    typeof value !== "string" ||
    !(positive ? /^[1-9]\d{0,29}$/ : /^(?:0|[1-9]\d{0,29})$/).test(value)
  )
    return nativeFail();
  return value;
}
export function nativeSafe(value: unknown, positive = true) {
  const s = nativeInteger(value, positive);
  if (BigInt(s) > BigInt(Number.MAX_SAFE_INTEGER)) return nativeFail();
  return Number(s);
}
export function nativeMinor(micros: string): string {
  const n = BigInt(nativeInteger(micros));
  if (n % 10000n) return nativeFail();
  return String(n / 10000n);
}
export function nativeCurrency(value: unknown): string {
  const s = nativeText(value, 3);
  if (
    ![
      "USD",
      "EUR",
      "GBP",
      "BRL",
      "CAD",
      "AUD",
      "NZD",
      "CHF",
      "SEK",
      "NOK",
      "DKK",
      "MXN",
      "PLN",
    ].includes(s)
  )
    return nativeFail();
  return s;
}
export function nativeDate(value: unknown): string {
  const s = nativeText(value, 35);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(s) ||
    !Number.isFinite(Date.parse(s))
  )
    return nativeFail();
  return s;
}
export function nativeSchedule(start: unknown, end: unknown) {
  const a = nativeDate(start),
    b = nativeDate(end);
  if (Date.parse(a) >= Date.parse(b)) nativeFail();
  return [a, b];
}
export function nativeZone(value: unknown): string {
  if (typeof value !== "string") return nativeFail("RESOURCE_NOT_VERIFIED");
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format();
  } catch {
    return nativeFail("RESOURCE_NOT_VERIFIED");
  }
  return value;
}
export function nativeEnvelope(
  input: unknown,
  provider: string,
  format: string
) {
  const o = nativeExact(input, [
    "provider",
    "format",
    "accountId",
    "name",
    "currency",
    "configuration",
  ]);
  if (o.provider !== provider || o.format !== format) nativeFail();
  nativeText(o.name);
  nativeCurrency(o.currency);
  return o;
}
export function nativeIntent(
  draft: NativeDraft,
  method: string,
  path: string,
  body: unknown
) {
  const request = {
    provider: draft.provider,
    accountId: draft.accountId,
    method,
    path,
    body,
  };
  return {
    key:
      draft.provider +
      ":" +
      createHash("sha256").update(JSON.stringify(request)).digest("hex"),
    request,
  };
}
export function nativeTree(
  publication: NativePublication,
  validator: (v: unknown) => string
) {
  validator(publication.campaignId);
  if (
    !Array.isArray(publication.resources) ||
    publication.resources.length !== 3
  )
    return nativeFail("RESOURCE_NOT_VERIFIED");
  const one = (kind: string) => {
    const a = publication.resources.filter(r => r.kind === kind);
    if (a.length !== 1) return nativeFail("RESOURCE_NOT_VERIFIED");
    validator(a[0]!.externalId);
    return a[0]!;
  };
  const campaign = one("campaign"),
    group = one("ad_group"),
    ad = one("ad");
  if (
    campaign.externalId !== publication.campaignId ||
    campaign.parentId !== undefined ||
    group.parentId !== campaign.externalId ||
    ad.parentId !== group.externalId ||
    new Set([campaign.externalId, group.externalId, ad.externalId]).size !== 3
  )
    return nativeFail("RESOURCE_NOT_VERIFIED");
  return { campaign, group, ad };
}
export function nativeReceipt(
  row: Record<string, unknown>,
  kind: string,
  parentId?: string
): NativeReceipt {
  return {
    externalId: nativeUuid(row.id),
    kind,
    ...(parentId ? { parentId } : {}),
    configuredState: "paused",
  };
}
