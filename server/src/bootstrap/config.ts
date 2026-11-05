export interface Config {
  databaseUrl: string;
  port: number;
  poolMax: number;
  dbTimeoutMs: number;
  shutdownMs: number;
  logLevel: "info" | "error";
}

/** Validate operational inputs without exposing contents in exceptions. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error("CONFIG_DATABASE_URL_REQUIRED");
  try {
    const parsed = new URL(databaseUrl);
    if (!["postgres:", "postgresql:"].includes(parsed.protocol))
      throw new Error();
    if (!parsed.hostname || parsed.pathname.length < 2 || parsed.search)
      throw new Error();
    if (
      !["postgres", "localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)
    )
      throw new Error();
  } catch {
    throw new Error("CONFIG_DATABASE_URL_INVALID");
  }
  if (env.DB_TLS_MODE && env.DB_TLS_MODE !== "disable")
    throw new Error("CONFIG_M0_LOCAL_DATABASE_TLS_MODE_UNSUPPORTED");
  const number = (name: string, fallback: number, min: number, max: number) => {
    const value = env[name] === undefined ? fallback : Number(env[name]);
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`CONFIG_${name}_INVALID`);
    return value;
  };
  const logLevel = env.LOG_LEVEL ?? "info";
  if (logLevel !== "info" && logLevel !== "error")
    throw new Error("CONFIG_LOG_LEVEL_INVALID");
  return {
    databaseUrl,
    port: number("PORT", 3001, 1, 65535),
    poolMax: number("DB_POOL_MAX", 3, 1, 20),
    dbTimeoutMs: number("DB_TIMEOUT_MS", 2500, 100, 10000),
    shutdownMs: number("SHUTDOWN_TIMEOUT_MS", 10000, 1000, 30000),
    logLevel,
  };
}
