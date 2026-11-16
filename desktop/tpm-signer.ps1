# GAIA Windows TPM helper (development candidate only).
# Never transmits or exports a private key. Requires a compatible TPM and
# Microsoft Platform Crypto Provider. Does not prove TPM attestation.
param(
  [Parameter(Mandatory=$true)][ValidateSet("ensure","public","sign")][string]$Action,
  [Parameter(Mandatory=$true)][ValidatePattern('^GAIA[.]DeviceProof[.]v1$')][string]$KeyName,
  [string]$MessageBase64 = ""
)
$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest
if ($env:OS -ne "Windows_NT") { throw "GAIA_TPM_WINDOWS_REQUIRED" }
if ($Action -eq "sign") {
  if ($MessageBase64.Length -lt 40 -or $MessageBase64.Length -gt 1024 -or
      $MessageBase64 -cnotmatch '^[A-Za-z0-9+/]+={0,2}$') {
    throw "GAIA_TPM_MESSAGE_INVALID"
  }
}

Add-Type -TypeDefinition @'
using System;
using System.Security.Cryptography;
using System.Text;

public static class GaiaTpmPlatformSigner {
  private static readonly CngProvider Provider =
    new CngProvider("Microsoft Platform Crypto Provider");
  private static readonly byte[] SpkiHeader = new byte[] {
    0x30,0x59,0x30,0x13,0x06,0x07,0x2A,0x86,0x48,0xCE,0x3D,0x02,0x01,
    0x06,0x08,0x2A,0x86,0x48,0xCE,0x3D,0x03,0x01,0x07,0x03,0x42,0x00,0x04
  };

  private static CngKey Open(string name, bool createIfMissing) {
    if (!CngKey.Exists(name, Provider)) {
      if (!createIfMissing)
        throw new CryptographicException("GAIA_TPM_KEY_NOT_ENROLLED");
      var creation = new CngKeyCreationParameters {
        Provider = Provider,
        KeyCreationOptions = CngKeyCreationOptions.None,
        ExportPolicy = CngExportPolicies.None,
        KeyUsage = CngKeyUsages.Signing
      };
      using (CngKey created = CngKey.Create(CngAlgorithm.ECDsaP256, name, creation)) {
        if (created == null)
          throw new CryptographicException("GAIA_TPM_KEY_CREATION_FAILED");
      }
    }
    var key = CngKey.Open(name, Provider);
    if (key.Algorithm != CngAlgorithm.ECDsaP256 ||
        key.ExportPolicy != CngExportPolicies.None) {
      key.Dispose();
      throw new CryptographicException("GAIA_TPM_KEY_POLICY_REJECTED");
    }
    return key;
  }
  private static string ToBase64Url(byte[] bytes) {
    return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+','-').Replace('/','_');
  }
  public static string PublicSpki(string name, bool createIfMissing) {
    using (CngKey key = Open(name, createIfMissing)) {
      // BCRYPT_ECCKEY_BLOB: 4-byte magic "ECS1", 4-byte P-256 key length,
      // followed by 32-byte X and 32-byte Y affine coordinates.
      byte[] blob = key.Export(CngKeyBlobFormat.EccPublicBlob);
      if (blob.Length != 72 || blob[0] != 0x45 || blob[1] != 0x43 ||
          blob[2] != 0x53 || blob[3] != 0x31 || BitConverter.ToUInt32(blob,4) != 32)
        throw new CryptographicException("GAIA_TPM_UNEXPECTED_PUBLIC_BLOB");
      byte[] spki = new byte[SpkiHeader.Length + 64];
      Buffer.BlockCopy(SpkiHeader, 0, spki, 0, SpkiHeader.Length);
      Buffer.BlockCopy(blob, 8, spki, SpkiHeader.Length, 64);
      return Convert.ToBase64String(spki);
    }
  }
  public static string Sign(string name, string messageBase64) {
    byte[] message = Convert.FromBase64String(messageBase64);
    if (message.Length < 80 || message.Length > 512)
      throw new CryptographicException("GAIA_TPM_MESSAGE_LENGTH_INVALID");
    string prefix = Encoding.UTF8.GetString(message, 0, Math.Min(message.Length, 20));
    if (!prefix.StartsWith("gaia-device-p256-v1\n", StringComparison.Ordinal))
      throw new CryptographicException("GAIA_TPM_UNEXPECTED_MESSAGE_VERSION");
    using (CngKey key = Open(name, false))
    using (var signer = new ECDsaCng(key)) {
      signer.HashAlgorithm = CngAlgorithm.Sha256;
      byte[] signature = signer.SignData(message);
      // CNG ECDSA signature must be IEEE P1363 32-byte r + 32-byte s.
      if (signature.Length != 64 || !signer.VerifyData(message,signature))
        throw new CryptographicException("GAIA_TPM_SIGNATURE_INVALID");
      return ToBase64Url(signature);
    }
  }
}
'@ -ReferencedAssemblies "System.Core"

try {
  if ($Action -eq "ensure") {
    $public = [GaiaTpmPlatformSigner]::PublicSpki($KeyName,$true)
    [pscustomobject]@{publicKeySpki=$public; provider="Microsoft Platform Crypto Provider"; hardwareAttested=$false} |
      ConvertTo-Json -Compress
  } elseif ($Action -eq "public") {
    $public = [GaiaTpmPlatformSigner]::PublicSpki($KeyName,$false)
    [pscustomobject]@{publicKeySpki=$public; provider="Microsoft Platform Crypto Provider"; hardwareAttested=$false} |
      ConvertTo-Json -Compress
  } else {
    $signature = [GaiaTpmPlatformSigner]::Sign($KeyName,$MessageBase64)
    [pscustomobject]@{signature=$signature; provider="Microsoft Platform Crypto Provider"; hardwareAttested=$false} |
      ConvertTo-Json -Compress
  }
} catch {
  # Do not print exception details that may contain platform/key context.
  throw "GAIA_TPM_UNAVAILABLE_OR_OPERATION_REJECTED"
}
