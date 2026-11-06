import { execFileSync } from "node:child_process";
const python = process.platform === "win32" ? "python" : "python3";
for (const file of ["download-assets.py", "extract-assets.py"])
  execFileSync(python, ["desktop/" + file], { stdio: "inherit" });
