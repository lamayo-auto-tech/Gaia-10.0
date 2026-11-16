// Windows hardware smoke, explicitly opted-in. Never contacts PicPay,
// Supabase or a licensing service and never creates a paid license.
// Run from an isolated Windows candidate checkout:
//   $env:GAIA_TPM_SMOKE_APPROVED='true'
//   node tests/desktop/tpm-hardware-smoke.mjs
import {createPublicKey,randomBytes,randomUUID,verify} from "node:crypto";
import {createWindowsTpmDevice,windowsDeviceMessage} from "../../desktop/tpm-device.mjs";

if(process.platform!=="win32" || process.env.GAIA_TPM_SMOKE_APPROVED!=="true")
  throw new Error("GAIA_TPM_SMOKE_REQUIRES_EXPLICIT_WINDOWS_OPT_IN");

const tpm=createWindowsTpmDevice();
const enrolled=await tpm.ensureKey();
const reopened=await tpm.publicKey();
if(enrolled.deviceId!==reopened.deviceId ||
   enrolled.publicKeySpki!==reopened.publicKeySpki)
  throw new Error("GAIA_TPM_KEY_PERSISTENCE_FAILED");

const identity={
  tenantId:randomUUID(),
  referenceId:randomUUID(),
  deviceId:enrolled.deviceId
};
const challenge={
  version:"gaia-device-p256-v1",
  challengeId:randomUUID(),
  nonce:randomBytes(32).toString("base64url"),
  expiresAt:new Date(Math.ceil(Date.now()/1000)*1000+120000).toISOString()
};
const proof=await tpm.signChallenge({challenge,...identity});
const message=windowsDeviceMessage({challenge,...identity});
const key=createPublicKey({
  key:Buffer.from(enrolled.publicKeySpki,"base64"),format:"der",type:"spki"
});
if(!verify("sha256",message,{key,dsaEncoding:"ieee-p1363"},
   Buffer.from(proof.signature,"base64url")))
  throw new Error("GAIA_TPM_SIGNATURE_CROSS_PLATFORM_REJECTED");

// Never claim attestation: the TPM provider alone does not prove that an
// independently trusted server has attested the device's hardware.
console.log(JSON.stringify({
  success:true,signatureVerified:true,keyReopened:true,
  provider:enrolled.provider,hardwareAttestationVerified:false,
  deviceFingerprintSuffix:enrolled.deviceId.slice(-8)
}));
