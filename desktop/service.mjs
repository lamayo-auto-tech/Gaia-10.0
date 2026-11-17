import { randomBytes, randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile,
  access,
  rm,
  mkdtemp,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  nativeCommand,
  NativeCommandError,
  readStartupHints,
  sameNativeCluster,
  classifyStartupFailure,
} from "./native-process.mjs";
import { createServer } from "node:net";
import { once } from "node:events";
import pg from "pg";
import { migrateAll } from "../scripts/migrate-all.mjs";
import { nativeSecurity } from "./security.mjs";
import { activeProfile, portableRecovery } from "./portable-backup.mjs";
import { backupBeforeUpgrade } from "./backup.mjs";
import { createProduct } from "../server/dist/bootstrap/product.js";
import { loadConfig } from "../server/dist/bootstrap/config.js";
import { createDatabase } from "../server/dist/adapters/postgres/database.js";
import { createApp } from "../server/dist/http/app.js";
import { startProcess } from "../server/dist/adapters/queue/process.js";

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
function execute(file, args, allowed = [0]) {
  const step =
    args[0] === "status"
      ? "status"
      : args[0] === "start"
        ? "start"
        : args[0] === "stop"
          ? "stop"
          : "init";
  return nativeCommand(file, args, { step, allowed });
}
async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolvePromise, reject) =>
    server.close(error => (error ? reject(error) : resolvePromise()))
  );
  return port;
}
function connection(user, password, port, database) {
  const url = new URL(`postgresql://127.0.0.1:${port}/${database}`);
  url.username = user;
  url.password = password;
  return url.href;
}

/** Native PostgreSQL lifecycle; never adopts or resets an unrelated database. */
export async function startDesktop({
  onStage = () => {},
  dataRoot,
  postgresRoot,
  staticRoot,
  secretStore,
  postgresToolsRoot,
  transport,
}) {
  const root = resolve(dataRoot);
  const data = join(root, "postgres");
  const configFile = join(root, "credentials.dpapi");
  const binary = name =>
    join(
      postgresRoot,
      "bin",
      name + (process.platform === "win32" ? ".exe" : "")
    );
  onStage("db_credentials");
  await mkdir(root, { recursive: true, mode: 0o700 });
  let credentials;
  if (await exists(configFile)) {
    try {
      credentials = JSON.parse(
        await secretStore.decrypt(await readFile(configFile))
      );
    } catch {
      throw new Error("DESKTOP_CREDENTIALS_REQUIRE_RECOVERY");
    }
  } else {
    if (await exists(data))
      throw new Error("DESKTOP_DATABASE_REQUIRES_RECOVERY");
    credentials = {
      version: 1,
      cluster: randomUUID(),
      admin: randomBytes(32).toString("hex"),
      app: randomBytes(32).toString("hex"),
    };
    const encrypted = await secretStore.encrypt(JSON.stringify(credentials));
    await writeFile(configFile, encrypted, { flag: "wx", mode: 0o600 });
  }
  if (
    credentials.version !== 1 ||
    !/^[a-f0-9-]{36}$/.test(credentials.cluster) ||
    !/^[a-f0-9]{64}$/.test(credentials.admin) ||
    !/^[a-f0-9]{64}$/.test(credentials.app)
  ) {
    throw new Error("DESKTOP_CREDENTIALS_REQUIRE_RECOVERY");
  }
  if (!(await exists(data))) {
    onStage("db_init");
    const temporary = await mkdtemp(join(root, ".init-"));
    try {
      const passwordFile = join(temporary, "password");
      await writeFile(passwordFile, credentials.admin, {
        mode: 0o600,
        flag: "wx",
      });
      await execute(binary("initdb"), [
        "-D",
        data,
        "-U",
        "gaia_migrator",
        "--encoding=UTF8",
        "--locale=C",
        "--auth=scram-sha-256",
        `--pwfile=${passwordFile}`,
      ]);
      await writeFile(join(data, "gaia-cluster-id"), credentials.cluster, {
        mode: 0o600,
        flag: "wx",
      });
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }
  onStage("db_version");
  if (
    !(await exists(join(data, "PG_VERSION"))) ||
    !(await exists(join(data, "gaia-cluster-id")))
  )
    throw new Error("DESKTOP_DATABASE_REQUIRES_RECOVERY");
  if (
    (await readFile(join(data, "PG_VERSION"), "utf8")).trim() !== "15" ||
    (await readFile(join(data, "gaia-cluster-id"), "utf8")) !==
      credentials.cluster
  ) {
    throw new Error("DESKTOP_DATABASE_VERSION_OR_OWNER_MISMATCH");
  }

  let managed = false;
  let database;
  let product;
  let server;
  const stopProcesses = [];
  let closing;
  let startupLog;
  // Fixed operation identifiers only. Never persist raw SQL errors or credentials.
  let dbOperation = null;
  let backupTimer,
    backupRunning,
    backupsStopped = false;
  const stopBackups = async () => {
    backupsStopped = true;
    if (backupTimer) clearTimeout(backupTimer);
    await backupRunning;
  };
  const stop = () =>
    (closing ??= (async () => {
      if (server) {
        server.closeIdleConnections();
        await new Promise(resolvePromise => {
          const timer = setTimeout(() => {
            server.closeAllConnections();
            resolvePromise();
          }, 5000);
          server.close(() => {
            clearTimeout(timer);
            resolvePromise();
          });
        });
      }
      await stopBackups();
      await Promise.allSettled(stopProcesses.map(close => close()));
      if (product) await product.close();
      if (database) await database.close();
      if (
        managed &&
        (await execute(binary("pg_ctl"), ["status", "-D", data], [0, 3])) === 0
      )
        await execute(binary("pg_ctl"), [
          "stop",
          "-D",
          data,
          "-m",
          "fast",
          "-w",
          "-t",
          "30",
        ]);
    })());
  try {
    onStage("db_start");
    let port;
    const status = await execute(
      binary("pg_ctl"),
      ["status", "-D", data],
      [0, 3]
    );
    if (status === 0) {
      const lines = (
        await readFile(join(data, "postmaster.pid"), "utf8")
      ).split(/\r?\n/);
      port = Number(lines[3]);
      if (
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535 ||
        !/^[1-9]\d{0,9}$/.test(lines[0] ?? "") ||
        !/^\d{1,5}$/.test(lines[3] ?? "")
      )
        throw new Error("DESKTOP_DATABASE_REQUIRES_RECOVERY");
      // Ownership is proved below using the live server's PID file and cluster
      // tag. A Windows path in this file may use the native codepage, not UTF-8.
    } else {
      port = await freePort();
      await writeFile(
        join(data, "postgresql.auto.conf"),
        `listen_addresses='127.0.0.1'\nport=${port}\nunix_socket_directories=''\npassword_encryption='scram-sha-256'\nlogging_collector=on\nlog_directory='log'\nlog_filename='postgresql-%a.log'\nlog_rotation_age='1d'\nlog_rotation_size='5MB'\nlog_truncate_on_rotation=on\nlog_statement='none'\nlog_min_error_statement='panic'\n`,
        { mode: 0o600 }
      );
      managed = true;
      startupLog = join(data, "startup-" + randomUUID() + ".log");
      await execute(binary("pg_ctl"), [
        "start",
        "-D",
        data,
        "-l",
        startupLog,
        "-w",
        "-t",
        "30",
      ]);
    }
    onStage("db_connect");
    dbOperation = "profile_selection";
    const active = await activeProfile(root);
    dbOperation = "admin_pool_open";
    const admin = new pg.Pool({
      connectionString: connection(
        "gaia_migrator",
        credentials.admin,
        port,
        "postgres"
      ),
      max: 1,
      connectionTimeoutMillis: 5000,
      query_timeout: 30000,
    });
    try {
      dbOperation = "cluster_identity_read";
      const identity = await admin.query(
        "SELECT encode(pg_read_binary_file('postmaster.pid'),'hex') AS pid_file_hex, encode(pg_read_binary_file('gaia-cluster-id'),'hex') AS cluster_id_hex"
      );
      dbOperation = "cluster_identity_verify";
      if (
        !(await sameNativeCluster(
          data,
          credentials.cluster,
          port,
          identity.rows[0]
        ))
      ) {
        throw new Error("DESKTOP_DATABASE_VERSION_OR_OWNER_MISMATCH");
      }
      managed = true;
      dbOperation = "database_lookup";
      const present = await admin.query(
        "SELECT 1 FROM pg_database WHERE datname=$1",
        [active.database]
      );
      if (!present.rowCount) {
        if (active.database !== "gaia_m0")
          throw new Error("DESKTOP_DATABASE_REQUIRES_RECOVERY");
        dbOperation = "database_create";
        await admin.query("CREATE DATABASE gaia_m0");
      }
    } finally {
      dbOperation = "admin_pool_close";
      await admin.end();
    }
    dbOperation = "profile_pool_open";
    const adminUrl = connection(
      "gaia_migrator",
      credentials.admin,
      port,
      active.database
    );
    const inspection = new pg.Pool({
      connectionString: adminUrl,
      max: 1,
      connectionTimeoutMillis: 5000,
    });
    let security;
    try {
      dbOperation = "schema_probe";
      const present = (
        await inspection.query(
          "SELECT to_regclass('gaia_identity.installation') AS name"
        )
      ).rows[0].name;
      dbOperation = "security_profile";
      security = await nativeSecurity(
        active.profileRoot,
        secretStore,
        Boolean(present)
      );
    } finally {
      dbOperation = "profile_pool_close";
      await inspection.end();
    }
    dbOperation = null;
    onStage("db_migrate");
    await migrateAll(adminUrl, credentials.app, security.authPassword, range =>
      backupBeforeUpgrade({
        connectionString: adminUrl,
        binaryRoot: join(postgresToolsRoot, "bin"),
        backupRoot: join(root, "backups"),
        security,
        ...range,
      })
    );
    onStage("services");
    const config = loadConfig({
      DATABASE_URL: connection(
        "gaia_app",
        credentials.app,
        port,
        active.database
      ),
      DB_TLS_MODE: "disable",
    });
    database = createDatabase(config, true);
    const recovery = portableRecovery({
      connectionString: adminUrl,
      root,
      profileRoot: active.profileRoot,
      security,
      secretStore,
      appPassword: credentials.app,
      beforeActivate: async () => {
        await stopBackups();
        await product.nativeWorker.stop();
        await product.inventoryWorker.stop();
        await product.worker.stop();
      },
    });
    product = await createProduct(
      database.pool,
      connection("gaia_auth", security.authPassword, port, active.database),
      security,
      transport,
      join(active.profileRoot, "media"),
      recovery
    );
    await database.readiness();
    for (const role of ["worker", "scheduler"])
      stopProcesses.push(await startProcess(role, config, true));
    onStage("web_server");
    server = createApp(
      database,
      {
        staticDirectory: resolve(staticRoot),
      },
      product
    ).listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = `http://127.0.0.1:${server.address().port}`;
    const scheduleBackup = delay => {
      if (backupsStopped) return;
      backupTimer = setTimeout(() => {
        backupRunning = (async () => {
          if (!(await product.auth.needsBootstrap()))
            await recovery.automatic();
        })()
          .catch(() => {
            /* Keep the last verified copies and retry later; never terminate the application. */
          })
          .finally(() => {
            backupRunning = undefined;
            scheduleBackup(3600000);
          });
      }, delay);
      backupTimer.unref();
    };
    scheduleBackup(5000);
    return {
      origin,
      stop,
      dataRoot: root,
      bootstrapToken: (await product.auth.needsBootstrap())
        ? security.bootstrapToken
        : undefined,
    };
  } catch (error) {
    await stop().catch(() => {});
    if (error instanceof NativeCommandError) {
      error.startupHints = await readStartupHints(startupLog);
      throw error;
    }
    const safe =
      error instanceof Error && /^DESKTOP_[A-Z_]+$/.test(error.message)
        ? error.message
        : "DESKTOP_START_FAILED";
    // Native database errors may contain credentials, SQL or filesystem
    // paths. Preserve only the allowlisted category for troubleshooting.
    const sanitized = new Error(safe);
    sanitized.failureKind = classifyStartupFailure(error);
    sanitized.dbOperation = dbOperation;
    sanitized.sqlState = typeof error?.code === "string" ? error.code : null;
    // eslint-disable-next-line preserve-caught-error -- raw native errors are intentionally scrubbed.
    throw sanitized;
  }
}
