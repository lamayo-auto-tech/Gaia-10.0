import { open, readFile, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join, win32 } from "node:path";

const stages = new Set(["init", "status", "start", "stop"]);
/** Bind the authenticated server to this live postmaster and installation.
 * Binary reads avoid Windows codepage/short-path transformations in SQL text.
 */
export async function sameNativeCluster(data, clusterId, port, observation) {
  try {
    if (
      !/^[a-f0-9-]{36}$/.test(clusterId) ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    )
      return false;
    const file = join(data, "postmaster.pid");
    if ((await stat(file)).size > 65536) return false;
    const local = await readFile(file),
      lines = local.toString("latin1").split(/\r?\n/);
    if (
      !local.length ||
      local.length > 65536 ||
      lines.length < 4 ||
      !/^[1-9]\d{0,9}$/.test(lines[0]) ||
      !/^\d{1,5}$/.test(lines[3]) ||
      Number(lines[3]) !== port
    )
      return false;
    return (
      observation?.pid_file_hex === local.toString("hex") &&
      observation?.cluster_id_hex ===
        Buffer.from(clusterId, "utf8").toString("hex")
    );
  } catch {
    return false;
  }
}
const hintRules = [
  ["PORT_IN_USE", /address already in use|could not bind.*address/i],
  [
    "ACCESS_DENIED",
    /permission denied|access is denied|access denied|error code 5\b/i,
  ],
  ["DISK_FULL", /no space left on device|disk full|not enough space/i],
  [
    "DATA_RECOVERY_REQUIRED",
    /database files are incompatible|incompatible with server|invalid.*checkpoint|could not locate.*checkpoint/i,
  ],
  [
    "INSTANCE_ALREADY_RUNNING",
    /lock file.*already exists|another server.*running|another postmaster/i,
  ],
  [
    "CONFIGURATION_INVALID",
    /unrecognized configuration parameter|could not open configuration|syntax error.*configuration/i,
  ],
];
export async function readStartupHints(file) {
  if (!file) return [];
  let handle;
  try {
    handle = await open(file, "r");
    const stat = await handle.stat();
    const size = Math.min(stat.size, 16384),
      buffer = Buffer.alloc(size);
    const result = await handle.read(buffer, 0, size, stat.size - size);
    const text = buffer.subarray(0, result.bytesRead).toString("utf8");
    return hintRules
      .filter(([, pattern]) => pattern.test(text))
      .map(([hint]) => hint);
  } catch {
    return [];
  } finally {
    await handle?.close().catch(() => {});
  }
}
const reasons = new Set([
  "MISSING_BINARY",
  "ACCESS_DENIED",
  "MISSING_RUNTIME",
  "INVALID_BINARY",
  "TIMEOUT",
  "SIGNAL",
  "EXIT",
  "SPAWN_FAILED",
]);
export function nativeEnvironment(
  source = process.env,
  platform = process.platform
) {
  const environment = Object.fromEntries(
    Object.entries(source).filter(([name]) => !/^PG[A-Z_]*$/i.test(name))
  );
  if (platform === "win32") {
    const root = Object.entries(environment).find(
      ([name]) => name.toLowerCase() === "systemroot"
    )?.[1];
    if (root && win32.isAbsolute(root)) {
      for (const name of Object.keys(environment))
        if (name.toLowerCase() === "comspec") delete environment[name];
      environment.ComSpec = win32.join(root, "System32", "cmd.exe");
    }
  }
  return environment;
}
export class NativeCommandError extends Error {
  constructor(step, reason, exitCode = null) {
    const stage = stages.has(step) ? step : "start";
    super("DESKTOP_POSTGRES_" + stage.toUpperCase() + "_FAILED");
    this.name = "NativeCommandError";
    this.startupHints = [];
    this.diagnostic = Object.freeze({
      stage,
      reason: reasons.has(reason) ? reason : "SPAWN_FAILED",
      exitCode: Number.isInteger(exitCode) ? exitCode : null,
      windowsStatus:
        Number.isInteger(exitCode) && exitCode >>> 0 >= 0x80000000
          ? "0x" + (exitCode >>> 0).toString(16).toUpperCase().padStart(8, "0")
          : null,
    });
  }
}
function exitReason(code) {
  const status = code >>> 0;
  if (status === 0xc0000135) return "MISSING_RUNTIME";
  if (status === 0xc000007b || status === 0xc000012f) return "INVALID_BINARY";
  return "EXIT";
}
/** pg_ctl may leave a server descendant running: never wait on inherited pipes. */
export function nativeCommand(
  file,
  args,
  { step, allowed = [0], timeoutMs = 90000, platform = process.platform } = {}
) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    const finish = (error, code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(code);
    };
    let child;
    try {
      child = spawn(file, args, {
        cwd: dirname(file),
        env: nativeEnvironment(process.env, platform),
        windowsHide: true,
        shell: false,
        stdio: "ignore",
      });
    } catch {
      finish(new NativeCommandError(step, "SPAWN_FAILED"));
      return;
    }
    child.once("error", error =>
      finish(
        new NativeCommandError(
          step,
          error.code === "ENOENT"
            ? "MISSING_BINARY"
            : ["EACCES", "EPERM"].includes(error.code)
              ? "ACCESS_DENIED"
              : "SPAWN_FAILED"
        )
      )
    );
    child.once("exit", (code, signal) => {
      if (signal) finish(new NativeCommandError(step, "SIGNAL"));
      else if (Number.isInteger(code) && allowed.includes(code))
        finish(null, code);
      else finish(new NativeCommandError(step, exitReason(code), code));
    });
    timer = setTimeout(() => {
      finish(new NativeCommandError(step, "TIMEOUT"));
      try {
        child.kill();
      } catch {
        /* A denied termination must not hide the timeout diagnosis. */
      }
    }, timeoutMs);
    if (settled) clearTimeout(timer);
  });
}
// Report only fixed diagnostic identifiers; never copy private error text.
const startupStages = new Set([
  "preferences", "loading_view", "secure_storage", "backend_import",
  "db_credentials", "db_init", "db_version", "db_start",
  "db_connect", "db_migrate", "services", "web_server",
  "interface_loading", "ready", "unknown",
]);
const databaseOperations = new Set([
  "profile_selection", "admin_pool_open", "cluster_identity_read",
  "cluster_identity_verify", "database_lookup", "database_create",
  "profile_pool_open", "schema_probe", "security_profile",
]);
// Never include arbitrary driver codes, SQL text, paths or credentials in a diagnostic.
const safeSqlStates = new Set([
  "08001", "08003", "08006", "08P01", "28P01", "28000",
  "42501", "42P01", "42703", "3D000", "57P03", "58P01",
  "53300", "XX000",
]);
const startupFailureKinds = new Set([
  "FILE_MISSING", "ACCESS_DENIED", "DISK_FULL", "PORT_IN_USE",
  "SERVICE_UNREACHABLE", "PACKAGE_INCOMPLETE",
  "DATABASE_AUTH_REJECTED", "DATABASE_SCHEMA_ERROR",
  "DATABASE_ACCESS_DENIED", "DATABASE_MISSING", "DATABASE_INTERNAL_ERROR",
  "UNCLASSIFIED",
]);
// Explicit public error vocabulary: a dependency error that merely starts
// with DESKTOP_ is not trusted diagnostic content.
const publicStartupCodes = new Set([
  "DESKTOP_START_FAILED",
  "DESKTOP_PROFILE_PATH_INVALID",
  "DESKTOP_SECURE_STORAGE_UNAVAILABLE",
  "DESKTOP_CREDENTIALS_REQUIRE_RECOVERY",
  "DESKTOP_DATABASE_REQUIRES_RECOVERY",
  "DESKTOP_DATABASE_VERSION_OR_OWNER_MISMATCH",
  "DESKTOP_SECURITY_CONFIGURATION_REQUIRES_RECOVERY",
  "DESKTOP_BACKUP_COMMAND_FAILED",
  "DESKTOP_BACKUP_TOO_LARGE",
  "DESKTOP_BACKUP_CONFIGURATION_INVALID",
  "DESKTOP_BACKUP_VERIFY_FAILED",
  "DESKTOP_PORTABLE_BACKUP_INVALID",
  "DESKTOP_POSTGRES_INIT_FAILED",
  "DESKTOP_POSTGRES_STATUS_FAILED",
  "DESKTOP_POSTGRES_START_FAILED",
  "DESKTOP_POSTGRES_STOP_FAILED",
]);
export function startupErrorCode(error) {
  return error instanceof Error && publicStartupCodes.has(error.message)
    ? error.message
    : "DESKTOP_START_FAILED";
}
export function classifyStartupFailure(error) {
  if (!error || typeof error !== "object") return "UNCLASSIFIED";
  const code = typeof error.code === "string" ? error.code : "";
  const known = {
    ENOENT: "FILE_MISSING",
    EACCES: "ACCESS_DENIED",
    EPERM: "ACCESS_DENIED",
    ENOSPC: "DISK_FULL",
    EADDRINUSE: "PORT_IN_USE",
    ECONNREFUSED: "SERVICE_UNREACHABLE",
    ETIMEDOUT: "SERVICE_UNREACHABLE",
    ECONNRESET: "SERVICE_UNREACHABLE",
    EPIPE: "SERVICE_UNREACHABLE",
    ENETUNREACH: "SERVICE_UNREACHABLE",
    EHOSTUNREACH: "SERVICE_UNREACHABLE",
    ERR_MODULE_NOT_FOUND: "PACKAGE_INCOMPLETE",
    MODULE_NOT_FOUND: "PACKAGE_INCOMPLETE",
    "28P01": "DATABASE_AUTH_REJECTED",
    "28000": "DATABASE_AUTH_REJECTED",
    "42501": "DATABASE_ACCESS_DENIED",
    "3D000": "DATABASE_MISSING",
    "58P01": "FILE_MISSING",
    "57P03": "SERVICE_UNREACHABLE",
    "53300": "SERVICE_UNREACHABLE",
    "XX000": "DATABASE_INTERNAL_ERROR",
    "42P01": "DATABASE_SCHEMA_ERROR",
    "42703": "DATABASE_SCHEMA_ERROR",
  };
  if (Object.hasOwn(known, code)) return known[code];
  return code.startsWith("08") && /^[A-Z0-9]{5}$/.test(code)
    ? "SERVICE_UNREACHABLE" : "UNCLASSIFIED";
}
export function safeStartupDiagnostic(
  error,
  version,
  platform = process.platform,
  architecture = process.arch,
  stage = "unknown"
) {
  const code = startupErrorCode(error);
  const command = error instanceof NativeCommandError ? error.diagnostic : null;
  return {
    format: "gaia-startup-diagnostic-1",
    version,
    platform,
    architecture,
    code,
    stage: startupStages.has(stage) ? stage : "unknown",
    operation: stage === "db_connect" && databaseOperations.has(error?.dbOperation)
      ? error.dbOperation : null,
    sqlState: stage === "db_connect" && safeSqlStates.has(error?.sqlState)
      ? error.sqlState : null,
    failureKind: startupFailureKinds.has(error?.failureKind)
      ? error.failureKind
      : classifyStartupFailure(error),
    command,
    hints:
      error instanceof NativeCommandError
        ? hintRules
            .map(([hint]) => hint)
            .filter(hint => error.startupHints.includes(hint))
        : [],
  };
}
export function startupGuidance(report) {
  const phase = {
    preferences: "ler as preferencias",
    loading_view: "preparar a tela inicial",
    secure_storage: "verificar a protecao local das senhas",
    backend_import: "carregar os arquivos do aplicativo",
    db_credentials: "verificar credenciais do banco local",
    db_init: "criar a estrutura inicial do banco local",
    db_version: "verificar a versao e a integridade do banco",
    db_start: "iniciar o PostgreSQL local",
    db_connect: "conectar com seguranca ao banco",
    db_migrate: "preparar a estrutura e atualizar tabelas",
    services: "iniciar os servicos de campanhas",
    web_server: "ativar a interface local",
    interface_loading: "abrir a interface do GAIA",
  }[report.stage];
  const type = {
    FILE_MISSING: "O sistema nao encontrou um arquivo necessario. Verifique a instalacao, sem apagar os seus dados.",
    ACCESS_DENIED: "O Windows negou acesso a um arquivo ou pasta. Confira as permissoes do usuario atual.",
    DISK_FULL: "Nao ha espaco livre suficiente. Libere espaco no disco e tente novamente.",
    PORT_IN_USE: "Uma porta de comunicacao local esta ocupada. Feche outras instancias do GAIA.",
    SERVICE_UNREACHABLE: "Um servico local nao respondeu. Feche o GAIA antes de tentar novamente.",
    PACKAGE_INCOMPLETE: "Um modulo do aplicativo nao foi encontrado no pacote instalado.",
    DATABASE_AUTH_REJECTED: "O banco local recusou a autenticacao. Preserve os arquivos de recuperacao.",
    DATABASE_SCHEMA_ERROR: "O banco informou uma inconsistencia de estrutura. Preserve os dados para diagnostico.",
    DATABASE_ACCESS_DENIED: "O banco recusou uma operacao por falta de permissao. Preserve os dados.",
    DATABASE_MISSING: "O banco de dados solicitado nao existe. Preserve os dados para diagnostico.",
    DATABASE_INTERNAL_ERROR: "O PostgreSQL informou erro interno. Preserve os dados e copie o diagnostico.",
  }[report.failureKind];
  const operation = {
    profile_selection: "selecionar o perfil local",
    admin_pool_open: "preparar a conexao administrativa",
    cluster_identity_read: "consultar a identidade do servidor",
    cluster_identity_verify: "validar a identidade do banco",
    database_lookup: "consultar a existencia do banco de dados",
    database_create: "criar o banco de dados inicial",
    profile_pool_open: "preparar a conexao do perfil",
    schema_probe: "consultar o esquema de seguranca",
    security_profile: "abrir o cofre seguro do perfil",
  }[report.operation];
  const step = {
    init: "criar o banco local",
    status: "verificar o banco local",
    start: "iniciar o banco local",
    stop: "encerrar o banco local",
  }[report.command?.stage];
  const reason = {
    MISSING_BINARY:
      "Um arquivo necessário do programa não foi encontrado. Feche o GAIA e reinstale o pacote completo.",
    ACCESS_DENIED:
      "O Windows recusou o acesso a um arquivo necessário. Confira o acesso à pasta de instalação e as notificações de bloqueio do Windows.",
    MISSING_RUNTIME:
      "O Windows não conseguiu carregar uma biblioteca necessária do programa. Reinstale o pacote completo.",
    INVALID_BINARY:
      "O Windows recusou o formato de um arquivo do programa. Reinstale o pacote para Windows de 64 bits.",
    TIMEOUT:
      "O banco não confirmou a inicialização dentro do prazo. Feche o GAIA e aguarde o encerramento antes de tentar novamente.",
  }[report.command?.reason];
  const hintMessage = {
    PORT_IN_USE:
      "A porta local ficou ocupada. Aguarde o encerramento e abra o GAIA novamente.",
    ACCESS_DENIED:
      "O Windows recusou o acesso a um arquivo do banco. Copie o diagnóstico para verificar as permissões sem apagar dados.",
    DISK_FULL:
      "O PostgreSQL informou falta de espaço. Libere espaço no disco e tente novamente.",
    DATA_RECOVERY_REQUIRED:
      "O PostgreSQL informou incompatibilidade ou necessidade de recuperação. Preserve a pasta de dados e copie o diagnóstico.",
    INSTANCE_ALREADY_RUNNING:
      "O PostgreSQL informou outra instância em execução. Feche as janelas do GAIA e aguarde o encerramento.",
    CONFIGURATION_INVALID:
      "O PostgreSQL recusou uma configuração local. Copie o diagnóstico; a pasta de dados deve ser preservada.",
  }[report.hints?.[0]];
  return (
    (step
      ? "Falha ao " + step + ".\n\n"
      : phase ? "Falha ao " + phase + ".\n\n" : "Não foi possível concluir a inicialização.\n\n") +
    (operation ? "Operacao: " + operation + ".\n\n" : "") +
    (hintMessage ??
      reason ??
      type ??
      "Use Copiar diagnóstico para informar o código e a etapa exatos desta tentativa.") +
    "\n\nSeus dados foram preservados. Não apague a pasta de dados."
  );
}
