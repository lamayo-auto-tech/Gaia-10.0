// GAIA desktop update notice, deliberately NOT an automatic installer.
// The public manifest can announce only a separately signed, Windows-tested,
// publisher-approved stable release. Never execute a downloaded EXE.
export const GAIA_RELEASE_MANIFEST =
  "https://d8enwr2wi9twq.cloudfront.net/release.json";
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const hashPattern = /^[a-f0-9]{64}$/i;

export function compareGaiaVersions(a, b) {
  if (typeof a !== "string" || typeof b !== "string" ||
      !versionPattern.test(a) || !versionPattern.test(b))
    throw new Error("GAIA_UPDATE_VERSION_INVALID");
  const v1 = a.split(".").map(Number), v2 = b.split(".").map(Number);
  if (![...v1,...v2].every(Number.isSafeInteger))
    throw new Error("GAIA_UPDATE_VERSION_INVALID");
  for (let i=0;i<3;i++) {
    if (v1[i] !== v2[i]) return v1[i] > v2[i] ? 1 : -1;
  }
  return 0;
}

export function evaluateGaiaRelease(manifest, currentVersion) {
  compareGaiaVersions(currentVersion,currentVersion);
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    throw new Error("GAIA_UPDATE_MANIFEST_INVALID");
  const approved = manifest.schema === "gaia.public.release.v1" &&
    manifest.channel === "stable" &&
    manifest.publicDownloadAvailable === true &&
    manifest.signed === true &&
    manifest.windowsExecutionValidated === true &&
    manifest.publisherApprovalPending === false &&
    manifest.sourceVerified === true &&
    manifest.commercialReleaseApproved === true &&
    manifest.downloadRequiresGitHubRepositoryAccess === false;
  if (!approved) return Object.freeze({status:"no_approved_release",currentVersion});
  const version = manifest.version;
  if (typeof version !== "string" || !versionPattern.test(version))
    throw new Error("GAIA_UPDATE_MANIFEST_INVALID");
  const name = `gaia-${version}-windows-x64.exe`;
  if (manifest.artifact !== name ||
      !hashPattern.test(manifest.sha256??"") ||
      !Number.isSafeInteger(manifest.sizeBytes) ||
      manifest.sizeBytes < 50*1024*1024 ||
      manifest.sizeBytes > 1024*1024*1024 ||
      typeof manifest.signedPublisher !== "string" ||
      manifest.signedPublisher.trim().length < 3)
    throw new Error("GAIA_UPDATE_MANIFEST_INVALID");
  let url;
  try{url=new URL(manifest.downloadUrl);}catch{
    throw new Error("GAIA_UPDATE_MANIFEST_INVALID");
  }
  if(url.protocol!=="https:" || url.username || url.password ||
     url.search || url.hash || url.port || url.hostname!=="d8enwr2wi9twq.cloudfront.net" ||
     !["/downloads/"+name, `/downloads/gaia-${version}-${manifest.sha256.slice(0,16).toLowerCase()}-windows-x64.exe`].includes(url.pathname))
    throw new Error("GAIA_UPDATE_MANIFEST_INVALID");
  const newer=compareGaiaVersions(version,currentVersion)>0;
  if (!newer)return Object.freeze({status:"current",currentVersion});
  const notes=typeof manifest.currentVersionNotes==="string"
    ? Array.from(manifest.currentVersionNotes, ch => ch.charCodeAt(0) < 32 ? " " : ch).join("").slice(0,240)
    : "";
  return Object.freeze({status:"available",currentVersion,version,
    notes,releasePage:"https://d8enwr2wi9twq.cloudfront.net/"});
}

export async function checkGaiaRelease({
  currentVersion,fetchImpl=fetch,releaseManifestUrl=GAIA_RELEASE_MANIFEST
}) {
  // Tests may inject their own transport, but production callers must always
  // use the fixed first-party AWS CloudFront manifest. Never follow a redirect.
  const response=await fetchImpl(releaseManifestUrl,{
    method:"GET",redirect:"error",cache:"no-store",
    headers:{Accept:"application/json"},
    signal:AbortSignal.timeout(12000),
  });
  const limit = 8192;
  const length = response.headers.get("content-length");
  if (!response.ok || (length !== null &&
      (!/^\d+$/.test(length) || Number(length) > limit)) ||
      !response.body || typeof response.body.getReader !== "function") {
    if (response.body) await response.body.cancel().catch(() => {});
    throw new Error("GAIA_UPDATE_CHECK_FAILED");
  }
  // Enforce a byte limit during streaming, even when the server omits
  // Content-Length or sends compressed/multibyte content.
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let raw = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) throw new Error("GAIA_UPDATE_CHECK_FAILED");
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } catch {
    await reader.cancel().catch(() => {});
    throw new Error("GAIA_UPDATE_CHECK_FAILED");
  } finally {
    reader.releaseLock();
  }
  let data;
  try{data=JSON.parse(raw);}catch{throw new Error("GAIA_UPDATE_CHECK_FAILED");}
  return evaluateGaiaRelease(data,currentVersion);
}
