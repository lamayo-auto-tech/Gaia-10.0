import { readFile, readdir, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { basename } from "node:path";

// Deliberately candidate-only. No Stripe secrets, checkout or activation here.
if (!process.env.CODEBUILD_BUILD_ARN?.startsWith("arn:aws:codebuild:") ||
    process.env.GAIA_WINDOWS_BUILD_CHANNEL !== "candidate" ||
    process.env.GAIA_CANDIDATE_COMMERCE_PREVIEW !== "false" ||
    process.env.GAIA_GUEST_CHECKOUT_VERIFIED !== "false" ||
    process.env.VITE_GAIA_COMMERCE_ENABLED !== "false" ||
    process.env.GAIA_WALLET_CHECKOUT_ENABLED !== "false" ||
    process.env.GAIA_WALLET_LICENSE_ENABLED !== "false") {
  throw Error("GAIA_AWS_CANDIDATE_BILLING_MUST_BE_DISABLED");
}
const branch = process.env.CODEBUILD_RESOLVED_SOURCE_VERSION ?? "";
const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[a-f0-9]{40}$/.test(sha) ||
    (branch && /^[a-f0-9]{40}$/.test(branch) && branch !== sha)) {
  throw Error("GAIA_AWS_BUILD_SOURCE_NOT_VERIFIED");
}
const pkg = JSON.parse(await readFile("package.json", "utf8"));
const expected = `gaia-${pkg.version}-candidate-${sha.slice(0, 12)}-windows-x64.exe`;
if (!/^gaia-\d+\.\d+\.\d+-candidate-[a-f0-9]{12}-windows-x64\.exe$/.test(expected)) {
  throw Error("GAIA_AWS_INSTALLER_NAME_INVALID");
}
const allowed = new Set([expected, expected + ".sha256", expected + ".build.json"]);
const candidates = (await readdir(".")).filter(x => x.startsWith("gaia-") && x.endsWith("-windows-x64.exe"));
if (candidates.length !== 1 || candidates[0] !== expected) {
  throw Error("GAIA_AWS_INSTALLER_SOURCE_AMBIGUOUS");
}
for (const name of allowed) if (!(await stat(name)).isFile()) throw Error("GAIA_AWS_INSTALLER_COMPONENT_MISSING");
const metadata = JSON.parse(await readFile(expected + ".build.json", "utf8"));
const file = await readFile(expected);
const digest = createHash("sha256").update(file).digest("hex");
const manifest = (await readFile(expected + ".sha256", "utf8")).trim();
if (file.length < 50 * 1024 * 1024 || file.length > 1000 * 1024 * 1024 ||
    metadata.sourceCommit !== sha || metadata.version !== pkg.version ||
    metadata.sha256 !== digest || metadata.signed !== false ||
    metadata.windowsExecutionValidated !== false ||
    manifest !== digest + "  " + expected) {
  throw Error("GAIA_AWS_INSTALLER_INTEGRITY_FAILED");
}
const bucket = process.env.GAIA_INSTALLERS_BUCKET;
if (!/^gaia-18-installers-[0-9]{12}$/.test(bucket ?? "")) {
  throw Error("GAIA_AWS_INSTALLER_BUCKET_INVALID");
}
for (const name of allowed) {
  if (basename(name) !== name) throw Error("GAIA_AWS_OBJECT_NAME_INVALID");
  const objectKey = "windows/candidate/" + name;
  execFileSync("aws", [
    "s3", "cp", name, `s3://${bucket}/${objectKey}`, "--no-progress",
    "--sse", "AES256", "--metadata", `source-commit=${sha},sha256=${digest},release-channel=candidate`
  ], { stdio: "inherit" });
  const head = JSON.parse(execFileSync("aws", [
    "s3api", "head-object", "--bucket", bucket, "--key", objectKey, "--output", "json"
  ], { encoding: "utf8" }));
  if (head.ContentLength !== (await stat(name)).size ||
      head.Metadata?.sha256 !== digest ||
      head.Metadata?.["source-commit"] !== sha) {
    throw Error("GAIA_AWS_INSTALLER_S3_VERIFICATION_FAILED");
  }
}
console.log("GAIA_AWS_CANDIDATE_S3_VERIFIED", JSON.stringify({
  artifact: expected, sha256: digest, sourceCommit: sha,
  bytes: file.length, publicRelease: false, billingEnabled: false
}));
