import { log } from "../adapters/observability/logger.js";

export function installShutdown(close: () => Promise<void>, timeoutMs: number) {
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    const timeout = setTimeout(() => {
      log("shutdown_timeout", {}, "error");
      process.exit(1);
    }, timeoutMs);
    try {
      await close();
      clearTimeout(timeout);
      process.exitCode = 0;
    } catch {
      clearTimeout(timeout);
      log("shutdown_failed", {}, "error");
      process.exitCode = 1;
    }
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
