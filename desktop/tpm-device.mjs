import {createHash,createPublicKey} from "node:crypto";
import {execFile as originalExecFile} from "node:child_process";
import {promisify} from "node:util";
import {fileURLToPath} from "node:url";
const execFileAsync=promisify(originalExecFile);

const PROVIDER="Microsoft Platform Crypto Provider";
const KEY_NAME="GAIA.DeviceProof.v1";
const VERSION="gaia-device-p256-v1";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const deviceIdPattern=/^[a-f0-9]{64}$/;
const b64urlNonce=/^[A-Za-z0-9_-]{43}$/;
const payloadSignature=/^[A-Za-z0-9_-]{86}$/;

export function windowsDeviceMessage({challenge,tenantId,referenceId,deviceId}) {
  if(!uuid.test(challenge?.challengeId??"") ||
     !uuid.test(tenantId??"") || !uuid.test(referenceId??"") ||
     !deviceIdPattern.test(deviceId??"") ||
     !b64urlNonce.test(challenge?.nonce??"") ||
     typeof challenge?.expiresAt!=="string" ||
     !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(challenge.expiresAt) ||
     !Number.isFinite(Date.parse(challenge.expiresAt)) ||
     challenge.version!==VERSION)
    throw new Error("GAIA_TPM_CHALLENGE_INVALID");
  // Match server services/licensing/device-proof.mjs exactly, no trailing LF.
  return Buffer.from([
    VERSION,challenge.challengeId,tenantId,referenceId,
    deviceId,challenge.nonce,challenge.expiresAt
  ].join("\n"),"utf8");
}

/** Candidate-only adapter: does not contact GAIA, register public keys, or
 * claim hardware attestation. Provisioning remains an independently reviewed
 * server workflow, and no paid license may be issued from this helper alone. */
export function createWindowsTpmDevice({
  platform=process.platform,run=execFileAsync,
  script=fileURLToPath(new URL("./tpm-signer.ps1",import.meta.url))
}={}) {
  if(platform!=="win32")throw new Error("GAIA_TPM_WINDOWS_REQUIRED");
  const exe="powershell.exe";
  async function execute(action,message) {
    const args=["-NoLogo","-NoProfile","-NonInteractive",
      "-ExecutionPolicy","RemoteSigned","-File",script,
      "-Action",action,"-KeyName",KEY_NAME];
    if(message)args.push("-MessageBase64",message.toString("base64"));
    let value;
    try {
      const output=await run(exe,args,{
        windowsHide:true,timeout:30000,maxBuffer:16384,encoding:"utf8"
      });
      if(typeof output?.stdout!=="string" ||
         output.stdout.length<2 || output.stdout.length>8192)
        throw new Error("GAIA_TPM_EMPTY_RESPONSE");
      value=JSON.parse(output.stdout.trim());
    } catch {
      // Never forward PowerShell or CNG error text to UI or logs.
      throw new Error("GAIA_TPM_OPERATION_UNAVAILABLE");
    }
    if(!value || value.provider!==PROVIDER ||
       value.hardwareAttested!==false)throw new Error("GAIA_TPM_UNEXPECTED_PROVIDER");
    return value;
  }
  function publicMaterial(value) {
    if(typeof value.publicKeySpki!=="string" ||
       !/^[A-Za-z0-9+/]+={0,2}$/.test(value.publicKeySpki) ||
       value.publicKeySpki.length>400)
      throw new Error("GAIA_TPM_PUBLIC_KEY_INVALID");
    const spki=Buffer.from(value.publicKeySpki,"base64");
    if(spki.length<90 || spki.length>200 ||
       spki.toString("base64")!==value.publicKeySpki)
      throw new Error("GAIA_TPM_PUBLIC_KEY_INVALID");
    const key=createPublicKey({key:spki,format:"der",type:"spki"});
    if(key.asymmetricKeyType!=="ec" ||
       key.asymmetricKeyDetails?.namedCurve!=="prime256v1")
      throw new Error("GAIA_TPM_P256_REQUIRED");
    return Object.freeze({
      deviceId:createHash("sha256").update(spki).digest("hex"),
      publicKeySpki:value.publicKeySpki,
      provider:PROVIDER,
      hardwareAttested:false
    });
  }
  return Object.freeze({
    async ensureKey(){return publicMaterial(await execute("ensure"));},
    async publicKey(){return publicMaterial(await execute("public"));},
    async signChallenge({challenge,tenantId,referenceId,deviceId}) {
      const msg=windowsDeviceMessage({challenge,tenantId,referenceId,deviceId});
      const value=await execute("sign",msg);
      if(!payloadSignature.test(value.signature??""))
        throw new Error("GAIA_TPM_INVALID_SIGNATURE_ENCODING");
      return Object.freeze({challengeId:challenge.challengeId,signature:value.signature});
    }
  });
}
