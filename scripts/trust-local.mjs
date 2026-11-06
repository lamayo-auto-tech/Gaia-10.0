import { mkdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { X509Certificate } from "node:crypto";

/** Add only the explicit local development CA; never disable certificate checks. */
export async function trustLocalCertificate(file, label) {
  if (!/^GAIA M0 (test|local)$/.test(label))
    throw new Error("CERTIFICATE_LABEL_INVALID");
  const incoming = new X509Certificate(await readFile(file));
  if (!incoming.ca) throw new Error("CERTIFICATE_CA_REQUIRED");
  for (const directory of [
    resolve(homedir(), ".pki/nssdb"),
    resolve(homedir(), ".local/share/pki/nssdb"),
  ]) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    try {
      await readFile(resolve(directory, "cert9.db"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      execFileSync(
        "certutil",
        ["-N", "--empty-password", "-d", `sql:${directory}`],
        { stdio: "pipe" }
      );
    }
    let existing;
    try {
      existing = execFileSync(
        "certutil",
        ["-L", "-d", `sql:${directory}`, "-n", label, "-a"],
        { stdio: "pipe" }
      );
    } catch {
      existing = undefined;
    }
    if (existing) {
      if (
        new X509Certificate(existing).fingerprint256 !== incoming.fingerprint256
      )
        throw new Error(
          "CERTIFICATE_ALIAS_CONFLICT: preserve existing trust and review the changed development CA"
        );
    } else
      execFileSync(
        "certutil",
        [
          "-A",
          "-d",
          `sql:${directory}`,
          "-n",
          label,
          "-t",
          "C,,",
          "-i",
          resolve(file),
        ],
        { stdio: "pipe" }
      );
  }
}
if (
  process.argv[1] &&
  import.meta.url === new URL(process.argv[1], "file://").href
) {
  const file = process.argv[2];
  const label = process.argv[3];
  if (!file || !label)
    throw new Error("USAGE: trust-local.mjs certificate-file 'GAIA M0 local'");
  await trustLocalCertificate(file, label);
  console.log(
    "The specified local development CA is trusted by the user's Chromium NSS stores."
  );
}
