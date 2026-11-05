import { restore, options } from "./backup-lib.mjs";
try {
  const args = options(process.argv.slice(2));
  if (Object.keys(args).sort().join(",") !== "container,file,key-file,user")
    throw new Error();
  console.log(
    JSON.stringify(
      await restore({
        container: args.container,
        user: args.user,
        file: args.file,
        keyFile: args["key-file"],
      })
    )
  );
} catch {
  console.error(
    "RESTORE_FAILED: no original database is selected by this command; inspect the recovery runbook."
  );
  process.exitCode = 1;
}
