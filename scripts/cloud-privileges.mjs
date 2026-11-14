/**
 * RDS's migration owner is not a PostgreSQL superuser. Existing SECURITY DEFINER
 * functions deliberately run as gaia_migrator; give only that offline identity
 * an explicit RLS policy. Neither runtime role may assume it or gaia_owner.
 */
export async function configureCloudPrivileges(client) {
  const identity = (await client.query("SELECT current_user AS name")).rows[0];
  if (identity.name !== "gaia_migrator")
    throw new Error("MIGRATION_IDENTITY_INVALID");
  const roles = (
    await client.query(
      "SELECT rolname,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolcanlogin FROM pg_roles WHERE rolname IN ('gaia_app','gaia_auth','gaia_owner')"
    )
  ).rows;
  if (
    roles.length !== 3 ||
    roles.some(
      r =>
        r.rolsuper ||
        r.rolbypassrls ||
        r.rolcreaterole ||
        r.rolcreatedb ||
        (r.rolname === "gaia_owner" && r.rolcanlogin)
    )
  )
    throw new Error("MIGRATION_CLOUD_ROLES_UNSAFE");
  for (const role of ["gaia_app", "gaia_auth"]) {
    const membership = (
      await client.query(
        "SELECT pg_has_role($1,'gaia_migrator','MEMBER') OR pg_has_role($1,'gaia_owner','MEMBER') AS unsafe",
        [role]
      )
    ).rows[0];
    if (membership.unsafe) throw new Error("MIGRATION_CLOUD_ROLES_UNSAFE");
  }
  await client.query("GRANT gaia_owner TO gaia_migrator");
  const tables = (
    await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='gaia_business' AND rowsecurity ORDER BY tablename"
    )
  ).rows;
  await client.query("BEGIN");
  try {
    for (const { tablename } of tables) {
      if (!/^[a-z][a-z0-9_]+$/.test(tablename))
        throw new Error("MIGRATION_CLOUD_TABLE_INVALID");
      const existing = (
        await client.query(
          "SELECT roles::text[] AS roles,cmd,permissive,qual,with_check FROM pg_policies WHERE schemaname='gaia_business' AND tablename=$1 AND policyname='gaia_cloud_migrator'",
          [tablename]
        )
      ).rows;
      if (existing.length) {
        const p = existing[0];
        if (
          existing.length !== 1 ||
          p.roles.length !== 1 ||
          p.roles[0] !== "gaia_migrator" ||
          p.cmd !== "ALL" ||
          p.permissive !== "PERMISSIVE" ||
          p.qual !== "true" ||
          p.with_check !== "true"
        )
          throw new Error("MIGRATION_CLOUD_POLICY_DRIFT");
      } else
        await client.query(
          'CREATE POLICY gaia_cloud_migrator ON gaia_business."' +
            tablename +
            '" FOR ALL TO gaia_migrator USING (true) WITH CHECK (true)'
        );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
