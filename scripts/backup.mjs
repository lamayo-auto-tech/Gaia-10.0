import { backup, options } from "./backup-lib.mjs";
try {
  const args = options(process.argv.slice(2));
  if (
    Object.keys(args).sort().join(",") !==
    "container,database,destination,key-file,user"
  )
    throw new Error();
  console.log(
    JSON.stringify(
      await backup({
        container: args.container,
        database: args.database,
        user: args.user,
        destination: args.destination,
        keyFile: args["key-file"],
      })
    )
  );
} catch {
  console.error(
    "BACKUP_FAILED: check arguments, private key, destination and database access; no credentials were printed."
  );
  process.exitCode = 1;
}
