// Reproduce the original artwork with Playwright and optional ImageMagick for NSIS BMPs.
// Outputs are committed; neither tool is needed to install or run GAIA.
import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const browser = await chromium.launch({
  ...(existsSync("/usr/bin/chromium")
    ? { executablePath: "/usr/bin/chromium" }
    : {}),
  args: process.platform === "linux" ? ["--no-sandbox"] : [],
});
try {
  const page = await browser.newPage();
  const source = await readFile(join(root, "gaia.svg"), "utf8");
  const images = [];
  for (const size of [16, 20, 24, 32, 40, 48, 64, 128, 256]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      source.replace(
        'width="256" height="256"',
        `width="${size}" height="${size}"`
      )
    );
    const png = await page.locator("svg").screenshot({ omitBackground: true });
    const bytes = execFileSync(
      "magick",
      [
        "png:-",
        "-colors",
        "128",
        "-strip",
        "-define",
        "png:compression-level=9",
        "PNG8:-",
      ],
      { input: png }
    );
    images.push({ size, bytes });
    if (size === 256) await writeFile(join(root, "gaia.png"), bytes);
  }
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, bytes }, i) => {
    const at = 6 + 16 * i;
    header[at] = header[at + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(bytes.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += bytes.length;
  });
  await writeFile(
    join(root, "gaia.ico"),
    Buffer.concat([header, ...images.map(i => i.bytes)])
  );
  for (const [name, width, height] of [
    ["welcome", 164, 314],
    ["header", 150, 57],
  ]) {
    await page.setViewportSize({ width, height });
    await page.setContent(await readFile(join(root, name + ".svg"), "utf8"));
    await page.locator("svg").screenshot({ path: join(root, name + ".png") });
    execFileSync("magick", [
      join(root, name + ".png"),
      "-alpha",
      "off",
      "BMP3:" + join(root, name + ".bmp"),
    ]);
  }
} finally {
  await browser.close();
}
