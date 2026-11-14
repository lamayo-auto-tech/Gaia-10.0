import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, cp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
const python = process.platform === "win32" ? "python" : "python3";
function sections(bytes) {
  const pe = bytes.readUInt32LE(0x3c),
    optional = pe + 24,
    count = bytes.readUInt16LE(pe + 6),
    at = optional + bytes.readUInt16LE(pe + 20);
  const result = [];
  for (let i = 0; i < count; i++) {
    const p = at + 40 * i;
    result.push({
      name: bytes
        .subarray(p, p + 8)
        .toString()
        .replace(/\0/g, ""),
      offset: bytes.readUInt32LE(p + 20),
      size: bytes.readUInt32LE(p + 16),
    });
  }
  return result;
}
test("custom executable icon changes resources while preserving PE architecture, executable code and all other sections", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-branding-"));
  try {
    const original = resolve(
        ".local/desktop-downloads/electron-win32/electron.exe"
      ),
      file = join(root, "GAIA.exe");
    await cp(original, file);
    const before = await readFile(file);
    const report = JSON.parse(
      execFileSync(
        python,
        ["desktop/brand-executable.py", file, "desktop/branding/gaia.ico"],
        { encoding: "utf8" }
      )
    );
    const after = await readFile(file);
    assert.equal(after.length, before.length);
    assert.equal(after.readUInt16LE(after.readUInt32LE(0x3c) + 4), 0x8664);
    assert(report.iconsReplaced > 0);
    let changed = false;
    for (const s of sections(before)) {
      const old = before.subarray(s.offset, s.offset + s.size),
        next = after.subarray(s.offset, s.offset + s.size);
      if (s.name === ".rsrc") {
        assert(!old.equals(next));
        changed = true;
      } else assert(old.equals(next), s.name);
    }
    assert(changed);
    const ico = await readFile("desktop/branding/gaia.ico");
    let large;
    for (let i = 0; i < ico.readUInt16LE(4); i++) {
      const at = 6 + 16 * i;
      if (ico[at] === 0) {
        const off = ico.readUInt32LE(at + 12);
        large = ico.subarray(off, off + ico.readUInt32LE(at + 8));
      }
    }
    assert(large);
    assert(after.includes(large));
    await writeFile(join(root, "bad.exe"), "invalid");
    assert.throws(() =>
      execFileSync(
        python,
        [
          "desktop/brand-executable.py",
          join(root, "bad.exe"),
          "desktop/branding/gaia.ico",
        ],
        { stdio: "pipe" }
      )
    );
    assert.equal(await readFile(join(root, "bad.exe"), "utf8"), "invalid");
  } finally {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
});
