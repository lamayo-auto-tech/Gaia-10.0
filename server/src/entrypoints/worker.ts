import { runProcess } from "../adapters/queue/process.js";
import { log } from "../adapters/observability/logger.js";
runProcess("worker").catch(() => {
  log("worker_bootstrap_failed", {}, "error");
  process.exitCode = 1;
});
