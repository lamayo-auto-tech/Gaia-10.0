import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const release=JSON.parse(readFileSync(new URL("../../website/candidate-release.json",import.meta.url),"utf8"));

test("independent HTTPS full Candidate EXE download matches Render build SHA256",{
  skip:process.env.GAIA_VERIFY_CANDIDATE_DOWNLOAD!=="true"
},async()=>{
  assert.equal(release.channel,"candidate");
  assert.equal(release.commercialBillingEnabled,true);
  assert.equal(release.licenseActivationEnabled,false);
  assert.equal(release.commercialReleaseApproved,false);
  assert.equal(release.windowsExecutionValidated,false);
  const u=new URL(release.downloadUrl);
  assert.equal(u.protocol,"https:");
  assert.equal(u.hostname,"gaia-candidate-installer-preview.onrender.com");
  assert.equal(u.pathname,"/"+release.artifact);
  assert.match(release.sha256,/^[a-f0-9]{64}$/);
  assert.ok(release.sizeBytes>100*1024*1024 && release.sizeBytes<400*1024*1024);

  // Full GET, never trust HEAD or Content-Length alone. This detects a
  // placeholder page, an LFS pointer, a CDN truncation and a wrong binary.
  const response=await fetch(u,{
    method:"GET",
    redirect:"error",
    cache:"no-store",
    signal:AbortSignal.timeout(240000),
    headers:{Accept:"application/octet-stream"}
  });
  assert.equal(response.status,200,"Public EXE HTTP delivery did not succeed");
  assert.ok(response.body,"No binary streaming response");
  if(response.headers.get("content-length"))
    assert.equal(Number(response.headers.get("content-length")),release.sizeBytes);

  let actual=0;
  const hash=createHash("sha256");
  for await(const chunk of response.body) {
    actual+=chunk.length;
    assert.ok(actual<=release.sizeBytes,"CDN delivered extra unexpected bytes");
    hash.update(chunk);
  }
  assert.equal(actual,release.sizeBytes,"CDN delivered a truncated EXE");
  assert.equal(hash.digest("hex"),release.sha256,"EXE CDN and build hashes differ");
  console.log("GAIA_CANDIDATE_PUBLIC_DOWNLOAD_VERIFIED",actual,release.sha256);
});
