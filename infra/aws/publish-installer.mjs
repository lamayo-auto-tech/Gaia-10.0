import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { command, validateOptions } from "./deploy.mjs";

/** Upload only an explicitly selected, source-matched installer; verify public bytes. */
export async function publishInstaller(
  { region, stack, file, manifestFile },
  run = command,
  download = fetch
) {
  validateOptions({ region, stack });
  const manifest = JSON.parse(await readFile(manifestFile, "utf8")),
    pkg = JSON.parse(await readFile("package.json", "utf8"));
  if (
    manifest.version !== pkg.version ||
    !/^[a-f0-9]{40}$/.test(manifest.sourceCommit ?? "") ||
    !/^[a-f0-9]{64}$/.test(manifest.sha256 ?? "") ||
    basename(file) !== "gaia-" + pkg.version + "-windows-x64.exe"
  )
    throw new Error("INSTALLER_MANIFEST_INVALID");
  if (
    manifest.withdrawn ||
    manifest.windowsExecutionValidated !== true ||
    manifest.migrationBytesVerified !== true
  )
    throw new Error("INSTALLER_NOT_VALIDATED");
  const sourceMigrations = JSON.parse(
      await readFile("db/migrations/manifest.json", "utf8")
    ),
    proof = manifest.migrationChecksums;
  if (!Array.isArray(proof) || proof.length !== sourceMigrations.length)
    throw new Error("INSTALLER_MIGRATION_PROOF_INVALID");
  for (let i = 0; i < sourceMigrations.length; i++) {
    const expected = sourceMigrations[i];
    if (!/^\d{4}_[a-z_]+\.sql$/.test(expected.file))
      throw new Error("INSTALLER_MIGRATION_PROOF_INVALID");
    const checksum = createHash("sha256")
      .update(await readFile("db/migrations/" + expected.file))
      .digest("hex");
    if (
      proof[i]?.version !== expected.version ||
      proof[i]?.file !== expected.file ||
      proof[i]?.sha256 !== checksum
    )
      throw new Error("INSTALLER_MIGRATION_PROOF_INVALID");
  }
  const size = (await stat(file)).size;
  if (size < 10 * 1024 * 1024 || size > 1024 * 1024 * 1024)
    throw new Error("INSTALLER_SIZE_INVALID");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (hash.digest("hex") !== manifest.sha256)
    throw new Error("INSTALLER_HASH_MISMATCH");
  await run("git", [
    "merge-base",
    "--is-ancestor",
    manifest.sourceCommit,
    "HEAD",
  ]);
  const aws = async args =>
    JSON.parse(
      await run("aws", [
        ...args,
        "--region",
        region,
        "--output",
        "json",
        "--no-cli-pager",
      ])
    );
  const identity = await aws(["sts", "get-caller-identity"]);
  if (!/^\d{12}$/.test(identity.Account ?? ""))
    throw new Error("AWS_IDENTITY_UNAVAILABLE");
  const result = await aws([
      "cloudformation",
      "describe-stacks",
      "--stack-name",
      stack,
    ]),
    outputs = Object.fromEntries(
      result.Stacks[0].Outputs.map(x => [x.OutputKey, x.OutputValue])
    );
  const origin = new URL(outputs.DownloadBaseUrl);
  if (
    origin.protocol !== "https:" ||
    !/^[a-z0-9]+\.cloudfront\.net$/.test(origin.hostname) ||
    origin.pathname !== "/downloads" ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    !/^[a-z0-9.-]{3,63}$/.test(outputs.InstallerBucketName)
  )
    throw new Error("INSTALLER_DESTINATION_INVALID");
  const key =
      "downloads/gaia-" +
      pkg.version +
      "-" +
      manifest.sha256.slice(0, 16) +
      "-windows-x64.exe",
    bucket = outputs.InstallerBucketName;
  const listed = await aws([
    "s3api",
    "list-objects-v2",
    "--bucket",
    bucket,
    "--prefix",
    key,
    "--max-keys",
    "2",
  ]);
  if (!listed.Contents?.some(x => x.Key === key))
    await aws([
      "s3api",
      "put-object",
      "--bucket",
      bucket,
      "--key",
      key,
      "--body",
      resolve(file),
      "--if-none-match",
      "*",
      "--content-type",
      "application/vnd.microsoft.portable-executable",
      "--content-disposition",
      'attachment; filename="' + basename(file) + '"',
      "--cache-control",
      "public,max-age=31536000,immutable",
      "--server-side-encryption",
      "AES256",
      "--checksum-algorithm",
      "SHA256",
      "--checksum-sha256",
      Buffer.from(manifest.sha256, "hex").toString("base64"),
      "--metadata",
      "sha256=" + manifest.sha256 + ",source=" + manifest.sourceCommit,
    ]);
  const metadata = await aws([
    "s3api",
    "head-object",
    "--bucket",
    bucket,
    "--key",
    key,
    "--checksum-mode",
    "ENABLED",
  ]);
  if (
    metadata.ContentLength !== size ||
    metadata.Metadata?.sha256 !== manifest.sha256 ||
    metadata.Metadata?.source !== manifest.sourceCommit ||
    metadata.ChecksumSHA256 !==
      Buffer.from(manifest.sha256, "hex").toString("base64")
  )
    throw new Error("INSTALLER_REMOTE_OBJECT_MISMATCH");
  const url = origin.origin + "/" + key,
    response = await download(url, {
      redirect: "error",
      signal: globalThis.AbortSignal.timeout(300000),
    });
  if (!response.ok || !response.body)
    throw new Error("INSTALLER_PUBLIC_DOWNLOAD_FAILED");
  let received = 0;
  const remoteHash = createHash("sha256");
  for await (const chunk of response.body) {
    received += chunk.length;
    if (received > size) {
      await response.body.cancel().catch(() => {});
      throw new Error("INSTALLER_PUBLIC_DOWNLOAD_MISMATCH");
    }
    remoteHash.update(chunk);
  }
  if (received !== size || remoteHash.digest("hex") !== manifest.sha256)
    throw new Error("INSTALLER_PUBLIC_DOWNLOAD_MISMATCH");
  return {
    url,
    sizeBytes: size,
    sha256: manifest.sha256,
    sourceCommit: manifest.sourceCommit,
    publicDownloadVerified: true,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const args = process.argv.slice(2),
      names = ["--region", "--stack", "--file", "--manifest"];
    if (args.length !== 8 || names.some(n => !args.includes(n)))
      throw new Error("DEPLOY_OPTIONS_INVALID");
    const [region, stack, file, manifestFile] = names.map(
      n => args[args.indexOf(n) + 1]
    );
    console.log(
      JSON.stringify(
        await publishInstaller({ region, stack, file, manifestFile })
      )
    );
  } catch (error) {
    const code =
      error instanceof Error && /^[A-Z_]+$/.test(error.message)
        ? error.message
        : "INSTALLER_PUBLICATION_FAILED";
    console.error(
      JSON.stringify({ event: "installer_publication_failed", code })
    );
    process.exitCode = 1;
  }
}
