// Builds exactly the reviewed GAIA Windows candidate, and publishes it only
// after a SHA-256 verified upload. No live charges or licensing can be enabled.
import {execFileSync} from "node:child_process";
const safeEnv={...process.env,
  GAIA_WINDOWS_BUILD_CHANNEL:"candidate",
  GAIA_CANDIDATE_COMMERCE_PREVIEW:"false",
  GAIA_GUEST_CHECKOUT_VERIFIED:"false",
  VITE_GAIA_COMMERCE_ENABLED:"false",
  VITE_GAIA_COMMERCE_CHECKOUT_ENABLED:"false",
  GAIA_WALLET_CHECKOUT_ENABLED:"false",
  GAIA_WALLET_LICENSE_ENABLED:"false",
  ELECTRON_SKIP_BINARY_DOWNLOAD:"1"
};
if(process.platform!=="linux")throw Error("GAIA_WINDOWS_BLOB_BUILDER_REQUIRES_LINUX");
if(!safeEnv.BLOB_READ_WRITE_TOKEN)
  throw Error("GAIA_BLOB_STORAGE_NOT_CONNECTED");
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
