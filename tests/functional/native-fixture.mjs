import {
  randomBytes,
  randomUUID,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { migrate } from "../../scripts/migrate.mjs";

export function testSecretStore() {
  const key = randomBytes(32);
  return {
    encrypt(value) {
      const iv = randomBytes(12),
        cipher = createCipheriv("aes-256-gcm", key, iv);
      return Buffer.concat([
        iv,
        cipher.update(value, "utf8"),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
    },
    decrypt(value) {
      const cipher = createDecipheriv(
        "aes-256-gcm",
        key,
        value.subarray(0, 12)
      );
      cipher.setAuthTag(value.subarray(-16));
      return Buffer.concat([
        cipher.update(value.subarray(12, -16)),
        cipher.final(),
      ]).toString("utf8");
    },
  };
}
export async function legacyInstallation() {
  const root = await mkdtemp(join(tmpdir(), "gaia-functional-"));
  const dataRoot = join(root, "Dados do usuário");
  await mkdir(dataRoot, { mode: 0o700 });
  const postgresRoot = resolve(
    ".local/desktop-downloads/postgres-" +
      (process.platform === "win32" ? "windows" : "linux")
  );
  const binary = name =>
    join(
      postgresRoot,
      "bin",
      name + (process.platform === "win32" ? ".exe" : "")
    );
  const data = join(dataRoot, "postgres");
  const secretStore = testSecretStore();
  const credentials = {
    version: 1,
    cluster: randomUUID(),
    admin: randomBytes(32).toString("hex"),
    app: randomBytes(32).toString("hex"),
  };
  await writeFile(
    join(dataRoot, "credentials.dpapi"),
    secretStore.encrypt(JSON.stringify(credentials)),
    { mode: 0o600 }
  );
  const pw = join(root, "initial-password");
  await writeFile(pw, credentials.admin, { mode: 0o600 });
  execFileSync(
    binary("initdb"),
    [
      "-D",
      data,
      "-U",
      "gaia_migrator",
      "--encoding=UTF8",
      "--locale=C",
      "--auth=scram-sha-256",
      "--pwfile=" + pw,
    ],
    { stdio: "ignore", timeout: 60000 }
  );
  await rm(pw);
  await writeFile(join(data, "gaia-cluster-id"), credentials.cluster, {
    mode: 0o600,
  });
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise(done => listener.close(done));
  await writeFile(
    join(data, "postgresql.auto.conf"),
    "listen_addresses='127.0.0.1'\nport=" +
      port +
      "\nunix_socket_directories=''\nlog_min_error_statement='panic'\n",
    { mode: 0o600 }
  );
  execFileSync(
    binary("pg_ctl"),
    ["start", "-D", data, "-l", join(root, "startup.log"), "-w", "-t", "30"],
    { stdio: "ignore", timeout: 45000 }
  );
  const uri = new URL("postgresql://127.0.0.1:" + port + "/postgres");
  uri.username = "gaia_migrator";
  uri.password = credentials.admin;
  const { default: pg } = await import("pg");
  const admin = new pg.Pool({ connectionString: uri.href });
  await admin.query("CREATE DATABASE gaia_m0");
  await admin.end();
  uri.pathname = "/gaia_m0";
  await migrate(uri.href, credentials.app);
  const adminUrl = uri.href;
  uri.username = "gaia_app";
  uri.password = credentials.app;
  return {
    root,
    dataRoot,
    postgresRoot,
    binary,
    secretStore,
    credentials,
    adminUrl,
    appUrl: uri.href,
    async stopPostgres() {
      try {
        execFileSync(
          binary("pg_ctl"),
          ["stop", "-D", data, "-m", "fast", "-w", "-t", "30"],
          { stdio: "ignore", timeout: 45000 }
        );
      } catch (error) {
        if (error.status !== 1) throw error;
      }
    },
    async cleanup() {
      await this.stopPostgres();
      await rm(root, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    },
  };
}
