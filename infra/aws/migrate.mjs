import { loadCloudConfig } from "../../server/dist/bootstrap/cloud.js";
import { migrateAll } from "../../scripts/migrate-all.mjs";

try {
  const cloud = loadCloudConfig();
  let master;
  try {
    master = JSON.parse(process.env.GAIA_DB_MASTER_SECRET ?? "");
  } catch {
    throw new Error("MIGRATION_MASTER_SECRET_INVALID");
  }
  if (
    master.username !== "gaia_migrator" ||
    typeof master.password !== "string" ||
    master.password.length < 16
  )
    throw new Error("MIGRATION_MASTER_SECRET_INVALID");
  const url = new URL(cloud.config.databaseUrl);
  url.username = master.username;
  url.password = master.password;
  const result = await migrateAll(
    url.href,
    cloud.appPassword,
    cloud.security.authPassword,
    async ({ from }) => {
      if (
        from !== "0001" &&
        !/^gaia-before-[a-z0-9-]{1,150}$/.test(
          process.env.GAIA_PRE_MIGRATION_SNAPSHOT ?? ""
        )
      )
        throw new Error("MIGRATION_BACKUP_REQUIRED");
    },
    { ssl: cloud.ssl }
  );
  console.log(
    JSON.stringify({
      event: "cloud_migration_complete",
      version: result.version,
      applied: result.applied,
    })
  );
} catch (error) {
  const code =
    error instanceof Error &&
    /^(CONFIG_|MIGRATION_|LEGACY_|UNRECOGNIZED_|AUTHENTICATION_ROLE_)[A-Z_]+$/.test(
      error.message
    )
      ? error.message
      : "MIGRATION_FAILED";
  console.error(JSON.stringify({ event: "cloud_migration_failed", code }));
  process.exitCode = 1;
}
