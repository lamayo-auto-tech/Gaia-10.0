import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { HttpsProxyAgent } from "https-proxy-agent";
import { ApplicationError } from "../../domain/errors.js";
import type { Transport } from "./gateway.js";

export const REPORT_COMPRESSED_LIMIT = 8 * 1024 * 1024;
export const REPORT_EXPANDED_LIMIT = 32 * 1024 * 1024;
const fail = (): never => {
  throw new ApplicationError("PROVIDER_UNAVAILABLE");
};
// Only provider-returned URLs enter this internal API. Never accept a URL from HTTP input.
export function reportUrl(value: string): URL {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return fail();
  }
  if (
    value.length > 16384 ||
    u.protocol !== "https:" ||
    (u.port && u.port !== "443") ||
    u.username ||
    u.password ||
    u.hash ||
    isIP(u.hostname.replace(/^\[|\]$/g, "")) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname) ||
    /(?:^|\.)(?:localhost|local|internal|invalid|test)$/.test(u.hostname)
  )
    return fail();
  return u;
}
export function publicReportAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split(".").map(Number) as [
      number,
      number,
      number,
      number,
    ];
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  if (isIP(address) === 6) {
    const fields = address.split(":");
    const first = Number.parseInt(fields[0]!, 16),
      second = Number.parseInt(fields[1] || "0", 16);
    return (
      first >= 0x2000 &&
      first < 0x3fff &&
      first !== 0x2002 &&
      !(first === 0x2001 && (second < 0x200 || second === 0xdb8))
    );
  }
  return false;
}
function proxyFor(host: string) {
  const excludes = (process.env.no_proxy ?? process.env.NO_PROXY ?? "")
    .split(",")
    .map(x => x.trim().toLowerCase());
  if (
    excludes.some(value => {
      const token = value.replace(/:443$/, ""),
        suffix = token.startsWith("*.")
          ? token.slice(2)
          : token.replace(/^\./, "");
      return (
        token === "*" ||
        host === suffix ||
        (suffix !== "" && host.endsWith("." + suffix))
      );
    })
  )
    return undefined;
  return process.env.https_proxy ?? process.env.HTTPS_PROXY;
}
// Explicit administrator trust for a provider-owned storage hostname. With this
// opt-in the configured proxy owns DNS resolution and private-network filtering.
export function trustedProxyReportHost(
  host: string,
  setting = process.env.GAIA_REPORT_DOWNLOAD_HOSTS ?? ""
): boolean {
  return setting.split(",").some(value => {
    const token = value.trim().toLowerCase();
    if (token !== host) return false;
    try {
      return reportUrl("https://" + token).hostname === token;
    } catch {
      return false;
    }
  });
}
async function publicReportTarget(host: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const addresses = await Promise.race([
      lookup(host, { all: true, verbatim: true }),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new ApplicationError("PROVIDER_UNAVAILABLE")),
          5000
        );
      }),
    ]);
    if (
      !addresses.length ||
      addresses.some(a => !publicReportAddress(a.address))
    )
      return fail();
    return addresses[0]!;
  } finally {
    clearTimeout(timer);
  }
}
export async function downloadReport(
  value: string,
  testTransport?: Transport
): Promise<Buffer> {
  const u = reportUrl(value);
  try {
    // Injected transports belong to controlled contract tests, like the gateway's JSON transport.
    if (testTransport) {
      const r = await testTransport(u.href, {
        method: "GET",
        redirect: "error",
        credentials: "omit",
        headers: { "Accept-Encoding": "identity" },
        signal: AbortSignal.timeout(20000),
      });
      if (
        r.status !== 200 ||
        (r.headers.get("Content-Encoding") &&
          r.headers.get("Content-Encoding") !== "identity")
      )
        return fail();
      const reader = r.body?.getReader(),
        chunks: Uint8Array[] = [];
      let size = 0;
      if (!reader) return fail();
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > REPORT_COMPRESSED_LIMIT) {
          await reader.cancel();
          return fail();
        }
        chunks.push(part.value);
      }
      return Buffer.concat(chunks);
    }
    // Direct connections always resolve public addresses and pin the selected IP.
    // Proxy DNS requires explicit administrator trust of this exact hostname.
    const proxy = proxyFor(u.hostname),
      target =
        proxy && trustedProxyReportHost(u.hostname)
          ? { address: u.hostname, family: undefined }
          : await publicReportTarget(u.hostname);
    return await new Promise<Buffer>((resolve, reject) => {
      const req = request(
        {
          hostname: target.address,
          family: target.family,
          servername: u.hostname,
          port: 443,
          path: u.pathname + u.search,
          method: "GET",
          headers: { Host: u.hostname, "Accept-Encoding": "identity" },
          agent: proxy ? new HttpsProxyAgent(proxy) : undefined,
          signal: AbortSignal.timeout(20000),
        },
        res => {
          const encoding = res.headers["content-encoding"];
          if (
            res.statusCode !== 200 ||
            (encoding && encoding !== "identity") ||
            Number(res.headers["content-length"] ?? 0) > REPORT_COMPRESSED_LIMIT
          ) {
            res.destroy();
            reject(new ApplicationError("PROVIDER_UNAVAILABLE"));
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          res.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > REPORT_COMPRESSED_LIMIT)
              res.destroy(new ApplicationError("PROVIDER_UNAVAILABLE"));
            else chunks.push(chunk);
          });
          res.on("error", () =>
            reject(new ApplicationError("PROVIDER_UNAVAILABLE"))
          );
          res.on("end", () =>
            res.complete
              ? resolve(Buffer.concat(chunks))
              : reject(new ApplicationError("PROVIDER_UNAVAILABLE"))
          );
        }
      );
      req.on("error", () =>
        reject(new ApplicationError("PROVIDER_UNAVAILABLE"))
      );
      req.end();
    });
  } catch {
    return fail();
  }
}
