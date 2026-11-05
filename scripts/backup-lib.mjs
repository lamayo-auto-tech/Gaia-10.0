import {
  randomBytes,
  randomUUID,
  createCipheriv,
  createDecipheriv,
  createHash,
} from "node:crypto";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { resolve, basename } from "node:path";
import { spawn } from "node:child_process";

const magic = Buffer.from("GAIA-BACKUP-1\n");
const limit = 128 * 1024 * 1024;

export async function readKey(path) {
  const info = await stat(path);
  if ((info.mode & 0o077) !== 0) throw new Error("BACKUP_KEY_PERMISSIONS");
  const key = await readFile(path);
  if (key.length !== 32) throw new Error("BACKUP_KEY_INVALID");
  return key;
}
export function encryptDump(dump, key) {
  if (dump.length > limit) throw new Error("BACKUP_TOO_LARGE_FOR_M0");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(magic);
  return Buffer.concat([
    magic,
    nonce,
    cipher.update(dump),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}
export function decryptDump(input, key) {
  if (
    input.length > limit + 64 ||
    input.length < magic.length + 28 ||
    !input.subarray(0, magic.length).equals(magic)
  )
    throw new Error("BACKUP_FORMAT_INVALID");
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      input.subarray(magic.length, magic.length + 12)
    );
    decipher.setAAD(magic);
    decipher.setAuthTag(input.subarray(-16));
    return Buffer.concat([
      decipher.update(input.subarray(magic.length + 12, -16)),
      decipher.final(),
    ]);
  } catch {
    throw new Error("BACKUP_AUTHENTICATION_FAILED");
  }
}
export function dockerCapture(args, input) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] });
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
    }, 120000);
    const chunks = [];
    let size = 0;
    let exceeded = false;
    child.stdout.on("data", chunk => {
      size += chunk.length;
      if (size > limit) {
        exceeded = true;
        child.kill("SIGTERM");
      } else chunks.push(chunk);
    });
    child.stderr.resume(); // Never propagate an error containing credentials or SQL.
    child.on("error", () => {
      clearTimeout(timeout);
      reject(new Error("BACKUP_DOCKER_UNAVAILABLE"));
    });
    child.on("close", code => {
      clearTimeout(timeout);
      if (code === 0 && !exceeded) resolvePromise(Buffer.concat(chunks));
      else
        reject(
          new Error(
            exceeded
              ? "BACKUP_TOO_LARGE_FOR_M0"
              : "BACKUP_DATABASE_COMMAND_FAILED"
          )
        );
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
function identifier(value) {
  if (!value || !/^[A-Za-z0-9_-]{1,120}$/.test(value))
    throw new Error("BACKUP_IDENTIFIER_INVALID");
  return value;
}
export async function backup({
  container,
  database,
  user,
  destination,
  keyFile,
}) {
  const key = await readKey(keyFile);
  await mkdir(destination, { recursive: true, mode: 0o700 });
  if (((await stat(destination)).mode & 0o077) !== 0)
    throw new Error("BACKUP_DIRECTORY_PERMISSIONS");
  const dump = await dockerCapture([
    "exec",
    identifier(container),
    "pg_dump",
    "--format=custom",
    "--no-owner",
    "--no-privileges",
    "-U",
    identifier(user),
    "-d",
    identifier(database),
  ]);
  const encrypted = encryptDump(dump, key);
  const file = resolve(destination, `${randomUUID()}.gaia-backup`);
  await writeFile(file, encrypted, { flag: "wx", mode: 0o600 });
  const manifest = {
    format: "gaia-backup-1",
    dump_format: "postgresql-custom",
    file: basename(file),
    created_at: new Date().toISOString(),
    bytes: encrypted.length,
    sha256: createHash("sha256").update(encrypted).digest("hex"),
  };
  await writeFile(
    `${file}.manifest.json`,
    JSON.stringify(manifest, null, 2) + "\n",
    { flag: "wx", mode: 0o600 }
  );
  return { file, bytes: manifest.bytes };
}
export async function authenticateBackup(file, keyFile) {
  if ((await stat(file)).size > limit + 64)
    throw new Error("BACKUP_TOO_LARGE_FOR_M0");
  const [input, key, manifest] = await Promise.all([
    readFile(file),
    readKey(keyFile),
    readFile(`${file}.manifest.json`, "utf8").then(JSON.parse),
  ]);
  if (
    manifest.format !== "gaia-backup-1" ||
    manifest.file !== basename(file) ||
    manifest.bytes !== input.length ||
    createHash("sha256").update(input).digest("hex") !== manifest.sha256
  )
    throw new Error("BACKUP_CHECKSUM_MISMATCH");
  return decryptDump(input, key);
}
/** Authenticate the whole dump before creating a fresh, isolated database. */
export async function restore({ container, user, file, keyFile }) {
  const dump = await authenticateBackup(file, keyFile);
  identifier(container);
  identifier(user);
  const database = `gaia_restore_${randomUUID().replaceAll("-", "")}`;
  await dockerCapture(["exec", container, "createdb", "-U", user, database]);
  await dockerCapture(
    [
      "exec",
      "-i",
      container,
      "pg_restore",
      "--exit-on-error",
      "--no-owner",
      "--no-privileges",
      "-U",
      user,
      "-d",
      database,
    ],
    dump
  );
  return { database, original_database_modified: false };
}
export function options(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    const value = argv[i + 1];
    if (
      !key?.startsWith("--") ||
      !value ||
      value.startsWith("--") ||
      Object.hasOwn(result, key.slice(2))
    )
      throw new Error("BACKUP_ARGUMENTS_INVALID");
    result[key.slice(2)] = value;
  }
  return result;
}
