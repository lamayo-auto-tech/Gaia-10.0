-- Helpers SECURITY DEFINER estritos para descoberta multi-tenant segura e fila de worker sob FORCE RLS
BEGIN;

CREATE OR REPLACE FUNCTION gaia_tax.list_user_orgs(p_subject uuid)
RETURNS TABLE (
    org_id uuid,
    name text,
    kind text,
    uf char(2),
    pilot_enabled boolean,
    org_status text,
    role text,
    membership_status text,
    version integer,
    valid_until timestamptz
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = gaia_tax, pg_temp
AS $$
    SELECT o.id, o.name, o.kind, o.uf, o.pilot_enabled, o.status,
           m.role, m.status, m.version, m.valid_until
    FROM gaia_tax.memberships m
    JOIN gaia_tax.organizations o ON o.id = m.org_id
    WHERE m.subject_ref = p_subject
      AND m.status = 'active'
      AND (m.valid_until IS NULL OR m.valid_until > now())
    ORDER BY o.created_at ASC;
$$;

CREATE OR REPLACE FUNCTION gaia_tax.resolve_order_org(
    p_environment text,
    p_provider_id text,
    p_external_reference text
)
RETURNS TABLE (org_id uuid, order_id uuid)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = gaia_tax, pg_temp
AS $$
    SELECT om.org_id, om.id
    FROM gaia_tax.order_map om
    WHERE om.environment = p_environment
      AND (
          (p_provider_id IS NOT NULL AND om.provider_id = p_provider_id)
          OR (p_external_reference IS NOT NULL AND om.external_reference = p_external_reference)
      )
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION gaia_tax.peek_queued_run()
RETURNS TABLE (org_id uuid, run_id uuid)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = gaia_tax, pg_temp
AS $$
    SELECT r.org_id, r.id
    FROM gaia_tax.runs r
    WHERE r.state = 'queued'
    ORDER BY r.created_at ASC
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION gaia_tax.list_user_orgs(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION gaia_tax.resolve_order_org(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION gaia_tax.peek_queued_run() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION gaia_tax.list_user_orgs(uuid) TO gaia_tax_app;
GRANT EXECUTE ON FUNCTION gaia_tax.resolve_order_org(text, text, text) TO gaia_tax_app;
GRANT EXECUTE ON FUNCTION gaia_tax.peek_queued_run() TO gaia_tax_app;

INSERT INTO gaia_tax.schema_migrations(version) VALUES ('003_gaia_tax_rls_helpers') ON CONFLICT DO NOTHING;

COMMIT;
