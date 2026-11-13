import { inflateRawSync } from "node:zlib";
import { TextDecoder } from "node:util";
import { ApplicationError } from "../../domain/errors.js";
import {
  REPORT_COMPRESSED_LIMIT,
  REPORT_EXPANDED_LIMIT,
} from "./report-download.js";

const fail = (): never => {
  throw new ApplicationError("PROVIDER_UNAVAILABLE");
};
export function reportWindow(from: string, to: string) {
  const parse = (v: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v))
      throw new ApplicationError("INVALID_INPUT");
    const n = Date.parse(v + "T00:00:00Z");
    if (!Number.isFinite(n) || new Date(n).toISOString().slice(0, 10) !== v)
      throw new ApplicationError("INVALID_INPUT");
    return n;
  };
  const start = parse(from),
    end = parse(to);
  // Complete Microsoft reports cannot include today. The limit is an explicit local resource bound.
  if (
    start > end ||
    end - start > 89 * 86400000 ||
    to >= new Date().toISOString().slice(0, 10)
  )
    throw new ApplicationError("INVALID_INPUT");
}
export function reportInteger(value: string): bigint {
  const s = /^[1-9]\d{0,2}(?:,\d{3})+$/.test(value)
    ? value.replaceAll(",", "")
    : value;
  if (!/^(?:0|[1-9]\d{0,29})$/.test(s)) return fail();
  return BigInt(s);
}
export function reportMicros(value: string): bigint {
  const s = /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d{1,6})?$/.test(value)
    ? value.replaceAll(",", "")
    : value;
  if (!/^(?:0|[1-9]\d{0,23})(?:\.\d{1,6})?$/.test(s)) return fail();
  const [whole, fraction = ""] = s.split(".");
  return BigInt(whole!) * 1000000n + BigInt(fraction.padEnd(6, "0"));
}
const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n >>> 0;
});
export function reportCrc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) c = (c >>> 8) ^ crcTable[(c ^ b) & 255]!;
  return (c ^ 0xffffffff) >>> 0;
}
// Read a bounded, single CSV member entirely in memory. No extraction paths or external tools.
export function reportZipCsv(bytes: Buffer): string {
  try {
    if (bytes.length > REPORT_COMPRESSED_LIMIT || bytes.length < 22)
      return fail();
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
      if (
        bytes.readUInt32LE(i) === 0x06054b50 &&
        i + 22 + bytes.readUInt16LE(i + 20) === bytes.length
      ) {
        end = i;
        break;
      }
    if (
      end < 0 ||
      bytes.readUInt16LE(end + 4) !== 0 ||
      bytes.readUInt16LE(end + 6) !== 0 ||
      bytes.readUInt16LE(end + 8) !== 1 ||
      bytes.readUInt16LE(end + 10) !== 1
    )
      return fail();
    const central = bytes.readUInt32LE(end + 16),
      centralSize = bytes.readUInt32LE(end + 12);
    if (
      central + centralSize !== end ||
      centralSize < 46 ||
      bytes.readUInt32LE(central) !== 0x02014b50
    )
      return fail();
    const flags = bytes.readUInt16LE(central + 8),
      method = bytes.readUInt16LE(central + 10),
      crc = bytes.readUInt32LE(central + 16),
      compressed = bytes.readUInt32LE(central + 20),
      expanded = bytes.readUInt32LE(central + 24);
    const nameSize = bytes.readUInt16LE(central + 28),
      extra = bytes.readUInt16LE(central + 30),
      comment = bytes.readUInt16LE(central + 32),
      local = bytes.readUInt32LE(central + 42),
      mode = bytes.readUInt32LE(central + 38) >>> 16;
    if (
      flags & 1 ||
      ![0, 8].includes(method) ||
      compressed > REPORT_COMPRESSED_LIMIT ||
      expanded > REPORT_EXPANDED_LIMIT ||
      expanded === 0 ||
      centralSize !== 46 + nameSize + extra + comment ||
      bytes.readUInt16LE(central + 34) !== 0 ||
      (mode & 0o170000) === 0o120000
    )
      return fail();
    const name = bytes.subarray(central + 46, central + 46 + nameSize);
    if (
      !/^[A-Za-z0-9 _.-]{1,240}\.csv$/i.test(name.toString("utf8")) ||
      name.toString("utf8").includes("..")
    )
      return fail();
    if (
      local + 30 > central ||
      bytes.readUInt32LE(local) !== 0x04034b50 ||
      bytes.readUInt16LE(local + 6) !== flags ||
      bytes.readUInt16LE(local + 8) !== method
    )
      return fail();
    const localName = bytes.readUInt16LE(local + 26),
      localExtra = bytes.readUInt16LE(local + 28),
      start = local + 30 + localName + localExtra;
    if (
      localName !== nameSize ||
      !bytes.subarray(local + 30, local + 30 + localName).equals(name) ||
      start + compressed > central
    )
      return fail();
    if (
      !(flags & 8) &&
      (bytes.readUInt32LE(local + 14) !== crc ||
        bytes.readUInt32LE(local + 18) !== compressed ||
        bytes.readUInt32LE(local + 22) !== expanded)
    )
      return fail();
    const data = bytes.subarray(start, start + compressed),
      plain =
        method === 0
          ? data
          : inflateRawSync(data, { maxOutputLength: REPORT_EXPANDED_LIMIT });
    if (plain.length !== expanded || reportCrc32(plain) !== crc) return fail();
    return new TextDecoder("utf-8", { fatal: true }).decode(plain);
  } catch {
    return fail();
  }
}
export function reportCsv(source: string): string[][] {
  if (Buffer.byteLength(source) > REPORT_EXPANDED_LIMIT) return fail();
  const text = source.replace(/^\uFEFF/, ""),
    rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  const field = () => {
    if (cell.length > 4096) return fail();
    row.push(cell);
    cell = "";
    closed = false;
    if (row.length > 40) return fail();
  };
  const line = () => {
    field();
    if (row.some(c => c !== "")) rows.push(row);
    row = [];
    if (rows.length > 100001) return fail();
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += c;
      continue;
    }
    if (c === ",") {
      field();
      continue;
    }
    if (c === "\r" || c === "\n") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      line();
      continue;
    }
    if (closed) return fail();
    if (c === '"') {
      if (cell) return fail();
      quoted = true;
    } else cell += c;
  }
  if (quoted) return fail();
  if (cell || row.length || closed) line();
  if (!rows.length) return fail();
  return rows;
}
