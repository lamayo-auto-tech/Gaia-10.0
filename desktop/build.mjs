import { createHash } from "node:crypto";
import {
  cp,
  mkdir,
  readFile,
  writeFile,
  rm,
  rename,
  chmod,
  stat,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { requireCommittedMigrationBytes } from "./migration-bytes.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
process.chdir(root);
// A binary must identify an exact, reviewable source checkpoint. Build outputs
// live in ignored locations; uncommitted source cannot silently enter a package.
const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
function requireCheckpoint() {
  // Some Linux Git checkout environments normalize executable bits on two
  // helper shell scripts. File modes alone do not alter the source bytes.
  // Keep ALL content/untracked changes forbidden and keep the exact HEAD gate.
  // This is a per-invocation Git setting, never a checkout-wide modification.
  const statusArgs=process.platform==="win32"
    ? ["status","--porcelain","--untracked-files=normal"]
    : ["-c","core.filemode=false","status","--porcelain","--untracked-files=normal"];
  const dirt=execFileSync("git",statusArgs,{encoding:"utf8"}).trim();
  const head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
  if(dirt || head!==sourceCommit) {
    // Paths/status only, never print file contents or environment secrets.
    console.error("DESKTOP_DIRTY_FILES",dirt.split("\n").slice(0,20));
    console.error("DESKTOP_COMMIT_CHANGED",head!==sourceCommit);
    throw new Error("DESKTOP_SOURCE_CHECKPOINT_REQUIRED");
  }
}
requireCheckpoint();
requireCommittedMigrationBytes(root);
// Registration must stay open for local Free users without an invitation.
// Block a Windows installer build before packaging if this critical product
// contract regresses, including on emergency startup-fix branches.
execFileSync(process.execPath, [
  "--test", "tests/functional/local-signup-without-invite.test.mjs",
  "tests/functional/wallet-live-production.test.mjs",
  "tests/desktop/guest-wallet-session.test.mjs",
  "tests/functional/windows-stripe-subscription.test.mjs",
  "tests/functional/windows-stripe-order-gates.test.mjs",
  "tests/functional/windows-stripe-ledger-freshness.test.mjs",
  "tests/functional/windows-stripe-checkout-binding.test.mjs",
  "tests/functional/windows-signed-license.test.mjs",
  "tests/functional/windows-stripe-license-gates.test.mjs",
], { stdio: "inherit" });
// Never emit an installer that has mismatched HTTP contracts or TS errors.
for(const script of ["contracts:check","type-check","test"]){
  execFileSync(
    process.platform==="win32"?"npm.cmd":"npm",
    ["run",script],
    {stdio:"inherit",shell:process.platform==="win32"}
  );
}
const downloads = join(root, ".local/desktop-downloads");
const stage = join(root, ".local/desktop-stage");
const python = process.platform === "win32" ? "python" : "python3";
execFileSync(python, ["desktop/download-assets.py"], { stdio: "inherit" });
execFileSync(python, ["desktop/extract-assets.py"], { stdio: "inherit" });
// Candidate-only integration preview. The Render build command disables
// commerce by default; this opt-in controls ONLY the newly packaged preview,
// never the stable release, signature gate, or server charge permissions.
// The public key is safe to embed; private PicPay keys must stay in Supabase.
if (process.env.GAIA_WINDOWS_BUILD_CHANNEL==="candidate" &&
    process.env.GAIA_CANDIDATE_COMMERCE_PREVIEW==="true") {
  const key=process.env.GAIA_CANDIDATE_SUPABASE_PUBLISHABLE_KEY??"";
  if (!/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key))
    throw new Error("CANDIDATE_COMMERCE_PUBLIC_KEY_REQUIRED");
  Object.assign(process.env,{
    VITE_GAIA_COMMERCE_ENABLED:"true",
    VITE_GAIA_COMMERCE_AUTH_URL:"https://mcyazcafcjefpqawepcy.supabase.co",
    VITE_GAIA_COMMERCE_PUBLIC_KEY:key,
    VITE_GAIA_LICENSING_API_URL:"https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway",
    VITE_GAIA_COMMERCE_CHECKOUT_ENABLED:"true",
    // Never compile guest purchase permission from the mere existence of
    // plan UI or a public Supabase key; release review must opt in explicitly.
    VITE_GAIA_GUEST_CHECKOUT_VERIFIED:
      process.env.GAIA_GUEST_CHECKOUT_VERIFIED==="true"?"true":"false",
    VITE_GAIA_APPROVED_TERMS_VERSION:"gaia-wallet-2026.11.17",
    VITE_GAIA_APPROVED_PRIVACY_VERSION:"gaia-privacy-2026.11.17",
    VITE_GAIA_APPROVED_LEGAL_URL:"https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/termos-contratacao.html",
  });
}
execFileSync(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["run", "build"],
  { stdio: "inherit", shell: process.platform === "win32" }
);
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
const distribution = join(stage, "windows");
await cp(join(downloads, "electron-win32"), distribution, { recursive: true });
// Chromium loads ICU before GAIA or PostgreSQL start. A truncated runtime
// must never be packaged: it would crash without a startup diagnostic.
for (const [name, minimumSize] of [
  ["icudtl.dat", 1024 * 1024],
  ["resources.pak", 64 * 1024],
  ["v8_context_snapshot.bin", 64 * 1024],
]) {
  const file = await stat(join(distribution, name)).catch(() => null);
  if (!file?.isFile() || file.size < minimumSize)
    throw new Error("DESKTOP_ELECTRON_RUNTIME_INCOMPLETE");
}

await rename(
  join(distribution, "electron.exe"),
  join(distribution, "GAIA.exe")
);
execFileSync(
  python,
  [
    "desktop/brand-executable.py",
    join(distribution, "GAIA.exe"),
    join(root, "desktop/branding/gaia.ico"),
  ],
  { stdio: "inherit" }
);
await rm(join(distribution, "resources/default_app.asar"), { force: true });
const app = join(distribution, "resources/app");
await mkdir(app, { recursive: true });
for (const file of [
  "package.json",
  "package-lock.json",
  ".npmrc",
  "client/package.json",
  "server/package.json",
]) {
  await mkdir(resolve(app, file, ".."), { recursive: true });
  await cp(join(root, file), join(app, file));
}
execFileSync(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["ci", "--omit=dev", "--no-audit", "--no-fund"],
  {
    cwd: app,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ELECTRON_SKIP_BINARY_DOWNLOAD: "1" },
  }
);
for (const directory of [
  "server/dist",
  "shared/contracts",
  "db/migrations",
  "dist/public",
])
  await cp(join(root, directory), join(app, directory), { recursive: true });
await cp(
  join(root, "shared/appearance.mjs"),
  join(app, "shared/appearance.mjs")
);
for (const file of ["external-help.mjs", "languages.mjs"])
  await cp(join(root, "shared", file), join(app, "shared", file));
await cp(join(root, "shared/locales"), join(app, "shared/locales"), {
  recursive: true,
});
await mkdir(join(app, "desktop/branding"), { recursive: true });
for (const file of ["gaia.png", "gaia.ico"])
  await cp(
    join(root, "desktop/branding", file),
    join(app, "desktop/branding", file)
  );
await mkdir(join(app, "scripts"), { recursive: true });
for (const file of [
  "migrate.mjs",
  "migrate-all.mjs",
  "migration-database.mjs",
  "cloud-privileges.mjs",
  "backup-lib.mjs",
])
  await cp(join(root, "scripts", file), join(app, "scripts", file));
await mkdir(join(app, "desktop"), { recursive: true });
for (const file of [
  "main.mjs",
  "guest-wallet-session.mjs",
  "checkout-url.mjs",
  "appearance.mjs",
  "language.mjs",
  "preload.cjs",
  "update-checker.mjs",
  "service.mjs",
  "native-process.mjs",
  "security.mjs",
  "backup.mjs",
  "portable-backup.mjs",
  "loading.html",
  "loading.css",
])
  await cp(join(root, "desktop", file), join(app, "desktop", file));
const candidateBuild = process.env.GAIA_WINDOWS_BUILD_CHANNEL === "candidate";
if (candidateBuild) {
  await writeFile(join(app, "desktop/candidate.marker"), "GAIA development candidate\\n");
  // TPM signing helper ships only in the development candidate. It does not
  // enroll keys or enable paid licenses; the stable channel remains isolated until release approval.
  await cp(join(root, "desktop/tpm-device.mjs"), join(app, "desktop/tpm-device.mjs"));
  await cp(join(root, "desktop/tpm-signer.ps1"), join(app, "desktop/tpm-signer.ps1"));
}
const pkg = JSON.parse(await readFile(join(app, "package.json"), "utf8"));
pkg.name = "gaia-desktop";
pkg.main = "desktop/main.mjs";
await writeFile(join(app, "package.json"), JSON.stringify(pkg, null, 2));
requireCommittedMigrationBytes(root, app);
// Import from the staged package, so missing transitive runtime files stop the
// build before NSIS produces an installer that cannot open.
execFileSync(
  process.execPath,
  [
    "--input-type=module",
    "-e",
    "await import(process.argv[1]);",
    pathToFileURL(join(app, "desktop/service.mjs")).href,
  ],
  { stdio: "inherit" }
);
await cp(
  join(downloads, "postgres-windows"),
  join(distribution, "resources/postgres"),
  { recursive: true }
);
await cp(
  join(root, "desktop/POSTGRESQL-LICENSE.txt"),
  join(distribution, "resources/postgres/POSTGRESQL-LICENSE.txt")
);
await cp(
  join(root, "desktop/assets.json"),
  join(distribution, "resources/component-versions.json")
);
const archive = join(
  root,
  "node_modules/7zip-bin",
  process.platform === "win32" ? "win/x64/7za.exe" : "linux/x64/7za"
);
if (process.platform !== "win32") await chmod(archive, 0o755);
execFileSync(
  archive,
  ["x", join(downloads, "nsis.7z"), `-o${join(downloads, "nsis")}`, "-y"],
  { stdio: "ignore" }
);
const compiler = join(
  downloads,
  "nsis",
  process.platform === "win32" ? "Bin/makensis.exe" : "linux/makensis"
);
if (process.platform !== "win32") await chmod(compiler, 0o755);
await cp(
  join(downloads, "postgres-tools-windows"),
  join(distribution, "resources/postgres-tools"),
  { recursive: true }
);
// These files are necessary for a complete installed GAIA, not just a
// successful NSIS build. They were missing from a real Windows Candidate.
for (const [relative, minimumSize] of [
  ["resources/component-versions.json", 32],
  ["resources/app/desktop/main.mjs", 1024],
  ["resources/app/desktop/guest-wallet-session.mjs", 200],
  ["resources/app/desktop/checkout-url.mjs", 200],
  ["resources/app/desktop/preload.cjs", 500],
  ["resources/postgres-tools/bin/pg_dump.exe", 16 * 1024],
]) {
  const asset = await stat(join(distribution, relative)).catch(() => null);
  if (!asset?.isFile() || asset.size < minimumSize)
    throw new Error("DESKTOP_REQUIRED_PACKAGE_FILE_MISSING");
}
function signWindows(file) {
  const certificate = process.env.GAIA_SIGN_CERT_SHA1;
  if (!certificate) return;
  if (process.platform !== "win32" || !/^[a-fA-F0-9]{40}$/.test(certificate))
    throw new Error("DESKTOP_SIGNING_CONFIGURATION_INVALID");
  const tool = process.env.GAIA_SIGNTOOL ?? "signtool.exe";
  execFileSync(
    tool,
    [
      "sign",
      "/sha1",
      certificate,
      "/fd",
      "SHA256",
      "/tr",
      "https://timestamp.digicert.com",
      "/td",
      "SHA256",
      file,
    ],
    { stdio: "inherit" }
  );
  execFileSync(tool, ["verify", "/pa", file], { stdio: "inherit" });
}
signWindows(join(distribution, "GAIA.exe"));
const outputName = candidateBuild
  ? `gaia-${pkg.version}-candidate-${sourceCommit.slice(0,12)}-windows-x64.exe`
  : `gaia-${pkg.version}-windows-x64.exe`;
const output = join(root, outputName);
const args = [
  `${process.platform === "win32" ? "/" : "-"}INPUTCHARSET`,
  "UTF8",
  `${process.platform === "win32" ? "/" : "-"}DSOURCE_SEPARATOR=${process.platform === "win32" ? "\\" : "/"}`,
  `${process.platform === "win32" ? "/" : "-"}DAPP_DIRECTORY=${distribution}`,
  `${process.platform === "win32" ? "/" : "-"}DOUTPUT_EXE=${output}`,
  `${process.platform === "win32" ? "/" : "-"}DBRAND_DIRECTORY=${join(root, "desktop/branding")}`,
  ...(candidateBuild ? [process.platform === "win32" ? "/DGAIA_CANDIDATE" : "-DGAIA_CANDIDATE"] : []),
  join(root, "desktop/installer.nsi"),
];
requireCheckpoint();
execFileSync(compiler, args, {
  env: { ...process.env, NSISDIR: join(downloads, "nsis") },
  stdio: "inherit",
});
signWindows(output);
const checksum = createHash("sha256")
  .update(await readFile(output))
  .digest("hex");
await writeFile(`${output}.sha256`, `${checksum}  ${outputName}\n`);
await writeFile(
  `${output}.build.json`,
  JSON.stringify(
    {
      version: pkg.version,
      sourceCommit,
      sha256: checksum,
      builtAt: new Date().toISOString(),
      buildPlatform: process.platform,
      signed: Boolean(process.env.GAIA_SIGN_CERT_SHA1),
      windowsExecutionValidated: false,
    },
    null,
    2
  ) + "\n"
);
console.log(`Instalador gerado: ${output}`);
