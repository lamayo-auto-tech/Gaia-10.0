/** Remote migrations are limited to verified RDS TLS; local defaults stay unchanged. */
export function migrationDatabase(connectionString, cloud) {
  const url = new URL(connectionString);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    url.search ||
    url.hash ||
    !url.username ||
    !url.password ||
    url.pathname.length < 2
  )
    throw new Error("MIGRATION_DATABASE_URL_INVALID");
  const local = ["localhost", "127.0.0.1", "postgres", "[::1]"].includes(
    url.hostname
  );
  if (!cloud && local) return { ssl: false };
  if (
    local ||
    !/^[a-z0-9][a-z0-9.-]+\.[a-z0-9-]+\.rds\.amazonaws\.com$/.test(
      url.hostname
    ) ||
    url.username !== "gaia_migrator" ||
    cloud?.ssl?.rejectUnauthorized !== true ||
    typeof cloud.ssl.ca !== "string" ||
    !cloud.ssl.ca.includes("-----BEGIN CERTIFICATE-----")
  )
    throw new Error("MIGRATION_DATABASE_URL_INVALID");
  return { ssl: { ca: cloud.ssl.ca, rejectUnauthorized: true } };
}
