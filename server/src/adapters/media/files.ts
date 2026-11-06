import { inflateSync } from "node:zlib";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { ApplicationError } from "../../domain/errors.js";
import { uuid } from "../../modules/auth/domain.js";
export function imageDimensions(
  bytes: Buffer,
  type: string
): { width: number; height: number } {
  if (bytes.length < 24 || bytes.length > 5242880)
    throw new ApplicationError("MEDIA_INVALID");
  let width = 0,
    height = 0;
  if (type === "image/png") {
    if (
      !bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
      throw new ApplicationError("MEDIA_INVALID");
    let offset = 8,
      header = false,
      ended = false;
    const compressed: Buffer[] = [];
    let depth = 0,
      color = 0,
      interlace = 0;
    const crc = (data: Buffer) => {
      let n = 0xffffffff;
      for (const byte of data) {
        n ^= byte;
        for (let bit = 0; bit < 8; bit++)
          n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
      }
      return (n ^ 0xffffffff) >>> 0;
    };
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset),
        type = bytes.toString("ascii", offset + 4, offset + 8);
      if (
        length > bytes.length - offset - 12 ||
        crc(bytes.subarray(offset + 4, offset + 8 + length)) !==
          bytes.readUInt32BE(offset + 8 + length)
      )
        throw new ApplicationError("MEDIA_INVALID");
      const data = bytes.subarray(offset + 8, offset + 8 + length);
      if (!header) {
        if (type !== "IHDR" || length !== 13)
          throw new ApplicationError("MEDIA_INVALID");
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        depth = data[8]!;
        color = data[9]!;
        interlace = data[12]!;
        if (
          data[10] !== 0 ||
          data[11] !== 0 ||
          ![0, 1].includes(interlace) ||
          !(
            {
              0: [1, 2, 4, 8, 16],
              2: [8, 16],
              3: [1, 2, 4, 8],
              4: [8, 16],
              6: [8, 16],
            } as Record<number, number[]>
          )[color]?.includes(depth)
        )
          throw new ApplicationError("MEDIA_INVALID");
        header = true;
      } else if (type === "IHDR") throw new ApplicationError("MEDIA_INVALID");
      else if (type === "IDAT") compressed.push(data);
      else if (type === "IEND") {
        if (length !== 0) throw new ApplicationError("MEDIA_INVALID");
        ended = true;
        offset += 12;
        break;
      } else if (type[0] === type[0]?.toUpperCase() && !["PLTE"].includes(type))
        throw new ApplicationError("MEDIA_INVALID");
      offset += length + 12;
    }
    if (
      !ended ||
      offset !== bytes.length ||
      !compressed.length ||
      width < 1 ||
      height < 1 ||
      width > 8192 ||
      height > 8192 ||
      width * height > 32000000
    )
      throw new ApplicationError("MEDIA_INVALID");
    const channels = (
        { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>
      )[color]!,
      passes = interlace
        ? [
            [0, 0, 8, 8],
            [4, 0, 8, 8],
            [0, 4, 4, 8],
            [2, 0, 4, 4],
            [0, 2, 2, 4],
            [1, 0, 2, 2],
            [0, 1, 1, 2],
          ]
        : [[0, 0, 1, 1]],
      lines: { height: number; bytes: number }[] = [];
    let expected = 0;
    for (const pass of passes) {
      const [x, y, dx, dy] = pass as [number, number, number, number],
        w = Math.max(0, Math.ceil((width - x) / dx)),
        h = Math.max(0, Math.ceil((height - y) / dy));
      if (w && h) {
        const size = Math.ceil((w * channels * depth) / 8);
        expected += (size + 1) * h;
        lines.push({ height: h, bytes: size });
      }
    }
    if (expected > 64 * 1024 * 1024)
      throw new ApplicationError("MEDIA_INVALID");
    let raw: Buffer;
    try {
      raw = inflateSync(Buffer.concat(compressed), {
        maxOutputLength: expected,
      });
    } catch {
      throw new ApplicationError("MEDIA_INVALID");
    }
    if (raw.length !== expected) throw new ApplicationError("MEDIA_INVALID");
    let cursor = 0;
    for (const pass of lines)
      for (let y = 0; y < pass.height; y++) {
        if (raw[cursor]! > 4) throw new ApplicationError("MEDIA_INVALID");
        cursor += pass.bytes + 1;
      }
  } else if (type === "image/jpeg") {
    if (
      bytes[0] !== 0xff ||
      bytes[1] !== 0xd8 ||
      bytes.at(-2) !== 0xff ||
      bytes.at(-1) !== 0xd9
    )
      throw new ApplicationError("MEDIA_INVALID");
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++]!;
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const length = bytes.readUInt16BE(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker) &&
        length >= 8
      ) {
        height = bytes.readUInt16BE(offset + 3);
        width = bytes.readUInt16BE(offset + 5);
        break;
      }
      offset += length;
    }
  } else throw new ApplicationError("MEDIA_INVALID");
  if (
    width < 1 ||
    height < 1 ||
    width > 8192 ||
    height > 8192 ||
    width * height > 32000000
  )
    throw new ApplicationError("MEDIA_INVALID");
  return { width, height };
}
export class MediaFiles {
  private readonly root: string;
  constructor(root: string) {
    this.root = resolve(root);
  }
  private path(workspaceId: string, id: string) {
    return join(this.root, uuid(workspaceId), uuid(id) + ".asset");
  }
  async put(workspaceId: string, id: string, bytes: Buffer) {
    await mkdir(join(this.root, uuid(workspaceId)), {
      recursive: true,
      mode: 0o700,
    });
    await writeFile(this.path(workspaceId, id), bytes, {
      flag: "wx",
      mode: 0o600,
    });
  }
  async get(workspaceId: string, id: string) {
    return readFile(this.path(workspaceId, id));
  }
  async remove(workspaceId: string, id: string) {
    await unlink(this.path(workspaceId, id)).catch(() => {});
  }
}
