// Builds exactly the reviewed GAIA Windows candidate, and publishes it only
// after a SHA-256 verified upload. No live charges or licensing can be enabled.
import {execFileSync} from "node:child_process";
import {appendFile,mkdir,stat} from "node:fs/promises";
import {dirname,join} from "node:path";
const safeEnv={...process.env,
  GAIA_WINDOWS_BUILD_CHANNEL:"candidate",
  GAIA_CANDIDATE_COMMERCE_PREVIEW:"false",
  GAIA_GUEST_CHECKOUT_VERIFIED:"false",
  VITE_GAIA_COMMERCE_ENABLED:"false",
  VITE_GAIA_COMMERCE_CHECKOUT_ENABLED:"false",
  VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED:"false",
  VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED:"false",
  GAIA_WALLET_CHECKOUT_ENABLED:"false",
  GAIA_WALLET_LICENSE_ENABLED:"false",
  ELECTRON_SKIP_BINARY_DOWNLOAD:"1"
};
if(process.platform!=="linux")throw Error("GAIA_WINDOWS_BLOB_BUILDER_REQUIRES_LINUX");
if(!safeEnv.BLOB_READ_WRITE_TOKEN)
  throw Error("GAIA_BLOB_STORAGE_NOT_CONNECTED");
// Vercel injects two deployment configuration paths after Git checkout.
// We preserve the desktop source-clean gate: reject EVERY other dirty path,
// then ignore only the verified, platform-generated paths inside local .git.
// No tracked repository files or app source are modified.
const statusArgs=["-c","core.filemode=false","status","--porcelain","--untracked-files=normal"];
const before=execFileSync("git",statusArgs,{encoding:"utf8"})
  .split("\n").map(x=>x.trim()).filter(Boolean);
const allowed=new Set(["?? .vercel/","?? vercel.json"]);
if(before.some(row=>!allowed.has(row)))
  throw Error("GAIA_UNEXPECTED_DIRTY_SOURCE_IN_VERCEL_BUILD");
const vercelDirectory=await stat(".vercel").catch(()=>null);
if(vercelDirectory&&!vercelDirectory.isDirectory())
  throw Error("GAIA_VERCEL_CONFIGURATION_INVALID");
const gitDir=execFileSync("git",["rev-parse","--git-dir"],{encoding:"utf8"}).trim();
await mkdir(join(gitDir,"info"),{recursive:true});
await appendFile(join(gitDir,"info","exclude"),"\n/.vercel/\n/vercel.json\n");
const after=execFileSync("git",statusArgs,{encoding:"utf8"}).trim();
if(after)throw Error("GAIA_VERCEL_SOURCE_CHECKPOINT_NOT_CLEAN");
console.log("GAIA_WINDOWS_BUILD_STAGE");
execFileSync(process.execPath,["desktop/build.mjs"],{stdio:"inherit",env:safeEnv});
console.log("GAIA_WINDOWS_BLOB_SDK_SETUP");
// This install is intentionally after desktop/build.mjs checkpoint validation.
// Do not change package.json or lockfiles when preparing the isolated uploader.
execFileSync("npm",[
  "install","--no-save","--package-lock=false","--ignore-scripts",
  "--no-audit","--no-fund","@vercel/blob@2.9.0"
],{stdio:"inherit",env:safeEnv});
console.log("GAIA_WINDOWS_BLOB_PUBLISH_STAGE");
execFileSync(process.execPath,["scripts/publish-windows-blob.mjs"],{
  stdio:"inherit",env:safeEnv
});
