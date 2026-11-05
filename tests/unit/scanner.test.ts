import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../../scripts/check-no-simulation.mjs";

test("simulation guard rejects fake business measurements and ignores test fixtures", async () => {
  const root = await mkdtemp(join(tmpdir(), "gaia-scanner-"));
  try {
    await mkdir(join(root, "server"));
    await mkdir(join(root, "tests"));
    await writeFile(
      join(root, "server", "bad.ts"),
      "const DEMO_CAMPAIGNS = [{ cliques: 15, receita: Math.random() * 100 }];"
    );
    assert((await scan(root)).length >= 3);
    await rm(join(root, "server", "bad.ts"));
    await writeFile(
      join(root, "tests", "fixture.ts"),
      "const DEMO_METRICS = Math.random();"
    );
    await writeFile(
      join(root, "server", "good.ts"),
      "setTimeout(checkReadiness, 1000); const id = crypto.randomUUID();"
    );
    assert.deepEqual(await scan(root), []);
  } finally {
    await rm(root, { recursive: true });
  }
});
