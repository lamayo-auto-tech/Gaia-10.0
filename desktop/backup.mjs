import { createHash, hkdfSync, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";
import pg from "pg";
import { encryptDump, decryptDump } from "../scripts/backup-lib.mjs";

function capture(binary, args, env, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      env,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const chunks = [];
    let size = 0;
    let large = false;
    const timeout = setTimeout(() => child.kill("SIGTERM"), 120000);
    child.stdout.on("data", chunk => {
      size += chunk.length;
      if (size > 128 * 1024 * 1024) {
        large = true;
        child.kill("SIGTERM");
      } else chunks.push(chunk);
    });
    child.stderr.resume();
    child.on("error", () => {
      clearTimeout(timeout);
      reject(new Error("DESKTOP_BACKUP_COMMAND_FAILED"));
    });
    child.on("close", code => {
      clearTimeout(timeout);
      if (code === 0 && !large) resolve(Buffer.concat(chunks));
      else
        reject(
          new Error(
            large ? "DESKTOP_BACKUP_TOO_LARGE" : "DESKTOP_BACKUP_COMMAND_FAILED"
          )
        );
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
function pgEnvironment(url, database) {
  const env = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: database,
    PGSSLMODE: "disable",
  };
  for (const key of ["PGSERVICE", "PGSERVICEFILE", "PGPASSFILE", "PGOPTIONS"])
    delete env[key];
  return env;
}
async function inventory(connectionString) {
  const pool = new pg.Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
    query_timeout: 30000,
  });
  try {
    const tables = (
      await pool.query(
        "SELECT schemaname,tablename FROM pg_tables WHERE schemaname IN ('gaia_m0','gaia_identity','gaia_business','pgboss') ORDER BY schemaname,tablename"
      )
    ).rows;
    const counts = {};
    for (const table of tables) {
      const relation =
        pg.escapeIdentifier(table.schemaname) +
        "." +
        pg.escapeIdentifier(table.tablename);
      counts[table.schemaname + "." + table.tablename] = (
        await pool.query("SELECT count(*)::text AS count FROM " + relation)
      ).rows[0].count;
    }
    const ledger = (
      await pool.query(
        "SELECT version,checksum,queue_schema_version FROM gaia_m0.schema_migrations ORDER BY version"
      )
    ).rows;
    const constraints = (
      await pool.query(
        "SELECT n.nspname AS schema,c.relname AS name,k.conname,k.contype,k.condeferrable,k.convalidated FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('gaia_m0','gaia_identity','gaia_business','pgboss') ORDER BY n.nspname,c.relname,k.conname"
      )
    ).rows;
    return { counts, ledger, constraints };
  } finally {
    await pool.end();
  }
}

/** Authenticate and restore a pre-upgrade snapshot into a new database only. */
export async function backupBeforeUpgrade({
  connectionString,
  binaryRoot,
  backupRoot,
  security,
  from,
  to,
}) {
  const url = new URL(connectionString);
  const database = decodeURIComponent(url.pathname.slice(1));
  if (
    !/^[a-zA-Z0-9_]+$/.test(database) ||
    !["127.0.0.1", "localhost", "postgres"].includes(url.hostname)
  )
    throw new Error("DESKTOP_BACKUP_CONFIGURATION_INVALID");
  const binary = name =>
    join(binaryRoot, name + (process.platform === "win32" ? ".exe" : ""));
  const source = await inventory(url.href);
  const dump = await capture(
    binary("pg_dump"),
    ["--format=custom", "--no-owner", "--no-privileges"],
    pgEnvironment(url, database)
  );
  const key = Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(security.keys[security.activeKeyId], "base64"),
      Buffer.alloc(0),
      "gaia/native-backup",
      32
    )
  );
  const encrypted = encryptDump(dump, key);
  await mkdir(backupRoot, { recursive: true, mode: 0o700 });
  const file = join(
    backupRoot,
    "before-" + to + "-" + randomUUID() + ".gaia-backup"
  );
  await writeFile(file, encrypted, { mode: 0o600, flag: "wx" });
  const persisted = await readFile(file);
  const sha256 = createHash("sha256").update(encrypted).digest("hex");
  if (createHash("sha256").update(persisted).digest("hex") !== sha256)
    throw new Error("DESKTOP_BACKUP_VERIFY_FAILED");
  const authenticated = decryptDump(persisted, key);
  const restoreName = "gaia_verify_" + randomUUID().replaceAll("-", "");
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const admin = new pg.Pool({
    connectionString: adminUrl.href,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  let verified = false;
  try {
    await admin.query("CREATE DATABASE " + pg.escapeIdentifier(restoreName));
    await capture(
      binary("pg_restore"),
      [
        "--exit-on-error",
        "--no-owner",
        "--no-privileges",
        "--dbname=" + restoreName,
      ],
      pgEnvironment(url, restoreName),
      authenticated
    );
    const restoredUrl = new URL(url);
    restoredUrl.pathname = "/" + restoreName;
    const restored = await inventory(restoredUrl.href);
    if (JSON.stringify(source) !== JSON.stringify(restored))
      throw new Error("DESKTOP_BACKUP_VERIFY_FAILED");
    await admin.query("DROP DATABASE " + pg.escapeIdentifier(restoreName));
    verified = true;
  } finally {
    await admin.end();
    await writeFile(
      file + ".manifest.json",
      JSON.stringify(
        {
          format: "gaia-backup-1",
          keyId: security.activeKeyId,
          fromVersion: from,
          toVersion: to,
          createdAt: new Date().toISOString(),
          bytes: encrypted.length,
          sha256,
          restoreVerified: verified,
          originalDatabaseModified: false,
          restoredDatabase: verified ? null : restoreName,
        },
        null,
        2
      ) + "\n",
      { mode: 0o600, flag: "wx" }
    );
  }
  return { file, restoreVerified: verified };
}
