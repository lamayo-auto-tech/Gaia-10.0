-- Migração 004: Prospecção Nacional Autônoma, Envios B2B Auditáveis (0..1) e Helpers SECURITY DEFINER para Reconciliador MP Live
BEGIN;

-- 1. Permite exatamente 0 ou 1 envio externo por rascunho em gaia_tax.outreach_drafts (antes CHECK (external_sends = 0))
ALTER TABLE gaia_tax.outreach_drafts
    DROP CONSTRAINT IF EXISTS outreach_drafts_external_sends_check;

DO $$
DECLARE
    cname text;
BEGIN
    FOR cname IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'gaia_tax'
          AND rel.relname = 'outreach_drafts'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) ILIKE '%external_sends%'
    LOOP
        EXECUTE format('ALTER TABLE gaia_tax.outreach_drafts DROP CONSTRAINT %I', cname);
    END LOOP;
END$$;

ALTER TABLE gaia_tax.outreach_drafts
    ADD CONSTRAINT outreach_drafts_external_sends_check CHECK (external_sends BETWEEN 0 AND 1);

-- 2. Campos estendidos de prospecção B2B pública (sem XML/NF-e de clientes)
ALTER TABLE gaia_tax.prospecting_leads
    ADD COLUMN IF NOT EXISTS cnae text,
    ADD COLUMN IF NOT EXISTS city text,
    ADD COLUMN IF NOT EXISTS website text,
    ADD COLUMN IF NOT EXISTS contact_email_hash text,
    ADD COLUMN IF NOT EXISTS contact_email_masked text,
    ADD COLUMN IF NOT EXISTS contact_whatsapp_url text,
    ADD COLUMN IF NOT EXISTS source_kind text,
    ADD COLUMN IF NOT EXISTS metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_tax_prospecting_email_hash
    ON gaia_tax.prospecting_leads (contact_email_hash)
    WHERE contact_email_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tax_prospecting_stage_score
    ON gaia_tax.prospecting_leads (is_test_isolation, opt_out, stage, fit_score DESC, created_at DESC);

-- 3. Campos de despacho auditável via canal autorizado (Gmail OAuth) em gaia_tax.outreach_drafts
ALTER TABLE gaia_tax.outreach_drafts
    ADD COLUMN IF NOT EXISTS html_body text,
    ADD COLUMN IF NOT EXISTS contact_email_hash text,
    ADD COLUMN IF NOT EXISTS target_email text,
    ADD COLUMN IF NOT EXISTS dispatched_at timestamptz,
    ADD COLUMN IF NOT EXISTS gmail_message_id text,
    ADD COLUMN IF NOT EXISTS dispatch_status text NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS personalization_model text,
    ADD COLUMN IF NOT EXISTS last_dispatch_error text;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'outreach_drafts_dispatch_status_check'
    ) THEN
        ALTER TABLE gaia_tax.outreach_drafts
            ADD CONSTRAINT outreach_drafts_dispatch_status_check
            CHECK (dispatch_status IN ('pending','reserved','sent','skipped_optout','skipped_duplicate','failed'));
    END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_tax_outreach_dispatch
    ON gaia_tax.outreach_drafts (authorizer_state, dispatch_status, external_sends, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_tax_outreach_email_hash
    ON gaia_tax.outreach_drafts (contact_email_hash)
    WHERE contact_email_hash IS NOT NULL;

-- 4. Helper SECURITY DEFINER de supressão e dedup sem expor tabela nemisis_lab.customers ao papel gaia_tax_app
CREATE OR REPLACE FUNCTION gaia_tax.is_email_suppressed(p_email_sha256 text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = gaia_tax, nemisis_lab, pg_temp
AS $$
    SELECT (
        EXISTS (
            SELECT 1 FROM nemisis_lab.customers c
            WHERE encode(sha256(convert_to(lower(btrim(c.email)), 'UTF8')), 'hex') = lower(p_email_sha256)
              AND c.do_not_contact IS TRUE
        )
        OR EXISTS (
            SELECT 1 FROM gaia_tax.prospecting_leads l
            WHERE l.contact_email_hash = lower(p_email_sha256)
              AND l.opt_out IS TRUE
        )
        OR EXISTS (
            SELECT 1 FROM gaia_tax.outreach_drafts d
            WHERE d.contact_email_hash = lower(p_email_sha256)
              AND d.external_sends > 0
              AND d.is_test_isolation IS FALSE
        )
    );
$$;

REVOKE ALL ON FUNCTION gaia_tax.is_email_suppressed(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_tax.is_email_suppressed(text) TO gaia_tax_app;

-- 5. Helper SECURITY DEFINER para reconciliação autônoma de pedidos live em aberto sob FORCE RLS
CREATE OR REPLACE FUNCTION gaia_tax.peek_open_live_orders(p_limit integer DEFAULT 25)
RETURNS TABLE (
    org_id uuid,
    order_id uuid,
    sku text,
    environment text,
    provider_id text,
    external_reference text,
    collector_id text,
    amount_cents bigint,
    currency text,
    status text,
    created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = gaia_tax, pg_temp
AS $$
    SELECT om.org_id, om.id, om.sku, om.environment, om.provider_id,
           om.external_reference, om.collector_id, om.amount_cents,
           om.currency, om.status, om.created_at
    FROM gaia_tax.order_map om
    WHERE om.is_test_isolation IS FALSE
      AND om.environment = 'live'
      AND om.status IN ('pending_payment', 'unknown', 'authorized')
      AND om.created_at > now() - interval '30 days'
    ORDER BY om.updated_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 100));
$$;

REVOKE ALL ON FUNCTION gaia_tax.peek_open_live_orders(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_tax.peek_open_live_orders(integer) TO gaia_tax_app;

-- 6. Leitura estritamente somente-leitura das oportunidades B2B privadas existentes na GAIA (sem PII pessoal)
GRANT USAGE ON SCHEMA nemisis_lab TO gaia_tax_app;
GRANT SELECT ON nemisis_lab.private_opportunities TO gaia_tax_app;

-- Garantir permissões atualizadas em prospecting_leads / outreach_drafts
GRANT SELECT, INSERT, UPDATE ON gaia_tax.prospecting_leads, gaia_tax.outreach_drafts TO gaia_tax_app;

INSERT INTO gaia_tax.schema_migrations(version) VALUES ('004_gaia_tax_live_outreach') ON CONFLICT DO NOTHING;

COMMIT;
