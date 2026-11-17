import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const script=readFileSync(new URL("../../desktop/commercial-release-gate.ps1",import.meta.url),"utf8");

test("commercial Windows gate rejects invalid Authenticode or a different publisher",()=>{
  assert.match(script,/Get-AuthenticodeSignature/);
  assert.match(script,/\$sign\.Status -ne 'Valid'/);
  assert.match(script,/\$sign\.SignerCertificate\.Thumbprint/);
  assert.match(script,/GAIA_UNEXPECTED_SIGNER/);
});
test("commercial Windows gate requires timestamp, hash, working Defender and scan evidence",()=>{
  for(const marker of [
    "TimeStamperCertificate","Get-FileHash","GAIA_RELEASE_HASH_MISMATCH",
    "Get-MpComputerStatus","Start-MpScan","Get-MpThreatDetection",
    "GAIA_DEFENDER_VERIFICATION_FAILED"
  ])assert.ok(script.includes(marker),marker);
});
test("commercial signing gate never promotes a package just because signatures passed",()=>{
  assert.match(script,/windowsExecutionValidated = \$false/);
  assert.match(script,/commercialReleaseApproved = \$false/);
  assert.doesNotMatch(script,/SkipCertificateCheck|rejectUnauthorized:false|Unblock-File/);
});
