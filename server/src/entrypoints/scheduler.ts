import { runProcess } from "../adapters/queue/process.js";
import { log } from "../adapters/observability/logger.js";
runProcess("scheduler").catch(() => {
  log("scheduler_bootstrap_failed", {}, "error");
  process.exitCode = 1;
});
