import { readFile, writeFile, mkdir } from "node:fs/promises";
import openapiTS, { astToString } from "openapi-typescript";

const source = new URL("../shared/contracts/openapi.yaml", import.meta.url);
const target = new URL(
  "../client/src/api/generated/schema.ts",
  import.meta.url
);
const shared = new URL(
  "../shared/contracts/generated/schema.d.ts",
  import.meta.url
);
const document = JSON.parse(await readFile(source, "utf8"));
const output =
  "// Generated from shared/contracts/openapi.yaml. Do not edit.\n" +
  astToString(await openapiTS(document));
if (process.argv.includes("--check")) {
  if (
    (await readFile(target, "utf8").catch(() => "")) !== output ||
    (await readFile(shared, "utf8").catch(() => "")) !== output
  ) {
    console.error("CONTRACT_CLIENT_DRIFT");
    process.exitCode = 1;
  }
} else {
  await mkdir(new URL("../client/src/api/generated/", import.meta.url), {
    recursive: true,
  });
  await writeFile(target, output);
  await mkdir(new URL("../shared/contracts/generated/", import.meta.url), {
    recursive: true,
  });
  await writeFile(shared, output);
}
