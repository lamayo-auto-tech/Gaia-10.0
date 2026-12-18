BEGIN;

CREATE SCHEMA IF NOT EXISTS gaia_tax;

CREATE TABLE IF NOT EXISTS gaia_tax.schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_tax.organizations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 160),
    kind text NOT NULL CHECK (kind IN ('escritorio_contabil','advocacia_tributaria','empresa','autonomo','interno')),
    uf char(2) CHECK (uf IS NULL OR uf ~ '^[A-Z]{2}$'),
    pilot_enabled boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_tax.memberships (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL REFERENCES gaia_tax.organizations(id) ON DELETE RESTRICT,
    subject_ref uuid NOT NULL,
    role text NOT NULL CHECK (role IN ('owner','gestor','revisor','analista','leitor','financeiro')),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
    valid_until timestamptz,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (org_id, subject_ref)
);

CREATE TABLE IF NOT EXISTS gaia_tax.companies (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL REFERENCES gaia_tax.organizations(id) ON DELETE RESTRICT,
    cnpj_hash text NOT NULL CHECK (cnpj_hash ~ '^[a-f0-9]{64}$'),
    cnpj_masked text NOT NULL,
    legal_name text NOT NULL CHECK (length(trim(legal_name)) BETWEEN 2 AND 180),
    default_regime text NOT NULL CHECK (default_regime IN ('regime_regular','simples_nacional_pendente')),
    uf char(2) NOT NULL CHECK (uf ~ '^[A-Z]{2}$'),
    municipio_ibge text NOT NULL CHECK (municipio_ibge ~ '^[0-9]{7}$'),
    responsible_subject uuid,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (org_id, id),
    UNIQUE (org_id, cnpj_hash)
);

CREATE TABLE IF NOT EXISTS gaia_tax.tax_profiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    company_id uuid NOT NULL,
    regime text NOT NULL CHECK (regime IN ('regime_regular','simples_nacional_pendente')),
    valid_from date NOT NULL,
    valid_to date,
    responsible_subject uuid,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (org_id, company_id) REFERENCES gaia_tax.companies(org_id, id) ON DELETE RESTRICT,
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);

CREATE TABLE IF NOT EXISTS gaia_tax.price_product (
    sku text PRIMARY KEY CHECK (sku ~ '^tax_[a-z0-9_]+$'),
    display_name text NOT NULL,
    benefit_summary text NOT NULL,
    sale_enabled boolean NOT NULL DEFAULT false,
    current_published_version integer NOT NULL DEFAULT 0 CHECK (current_published_version >= 0),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_tax.price_draft (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sku text NOT NULL REFERENCES gaia_tax.price_product(sku) ON DELETE RESTRICT,
    cents bigint NOT NULL CHECK (cents > 0),
    currency text NOT NULL DEFAULT 'BRL' CHECK (currency = 'BRL'),
    months smallint NOT NULL DEFAULT 1 CHECK (months = 1),
    limits_json jsonb NOT NULL CHECK (jsonb_typeof(limits_json) = 'object'),
    effective_at timestamptz,
    apply_policy text NOT NULL DEFAULT 'new_and_renewals_only' CHECK (apply_policy IN ('new_and_renewals_only')),
    reason text NOT NULL,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','discarded')),
    created_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz
);

CREATE TABLE IF NOT EXISTS gaia_tax.price_version (
    sku text NOT NULL CHECK (sku ~ '^tax_[a-z0-9_]+$') REFERENCES gaia_tax.price_product(sku) ON DELETE RESTRICT,
    version_no integer NOT NULL CHECK (version_no > 0),
    cents bigint NOT NULL CHECK (cents > 0),
    currency text NOT NULL CHECK (currency = 'BRL'),
    months smallint NOT NULL CHECK (months = 1),
    limits_json jsonb NOT NULL CHECK (jsonb_typeof(limits_json) = 'object'),
    effective_at timestamptz NOT NULL,
    published_at timestamptz NOT NULL DEFAULT now(),
    actor_ref text NOT NULL,
    reason text NOT NULL,
    PRIMARY KEY (sku, version_no),
    UNIQUE (sku, effective_at)
);

CREATE TABLE IF NOT EXISTS gaia_tax.offer (
    id uuid PRIMARY KEY,
    org_id uuid NOT NULL REFERENCES gaia_tax.organizations(id) ON DELETE RESTRICT,
    sku text NOT NULL,
    version_no integer NOT NULL,
    amount_cents bigint NOT NULL CHECK (amount_cents > 0),
    currency text NOT NULL CHECK (currency = 'BRL'),
    terms_hash text NOT NULL,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    idem_key text NOT NULL,
    body_hash text NOT NULL,
    is_test_isolation boolean NOT NULL DEFAULT false,
    UNIQUE (org_id, idem_key),
    CHECK (expires_at > created_at),
    FOREIGN KEY (sku, version_no) REFERENCES gaia_tax.price_version(sku, version_no) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS gaia_tax.order_map (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL REFERENCES gaia_tax.organizations(id) ON DELETE RESTRICT,
    offer_id uuid NOT NULL REFERENCES gaia_tax.offer(id) ON DELETE RESTRICT,
    sku text NOT NULL CHECK (sku ~ '^tax_[a-z0-9_]+$'),
    version_no integer NOT NULL,
    amount_cents bigint NOT NULL CHECK (amount_cents > 0),
    currency text NOT NULL CHECK (currency = 'BRL'),
    environment text NOT NULL CHECK (environment IN ('test','live')),
    provider text NOT NULL DEFAULT 'mercadopago' CHECK (provider = 'mercadopago'),
    collector_id text NOT NULL,
    external_reference text NOT NULL UNIQUE,
    provider_id text,
    provider_plan_id text,
    checkout_url text,
    terms_version text NOT NULL,
    terms_hash text NOT NULL,
    terms_accepted_at timestamptz NOT NULL,
    idem_key text NOT NULL,
    body_hash text NOT NULL,
    status text NOT NULL CHECK (status IN ('creating','unknown','pending_payment','authorized','active','cancelled','partial_refunded','refunded','chargeback','disputed','failed')),
    subscription_status text NOT NULL DEFAULT 'none' CHECK (subscription_status IN ('none','authorized','paused','cancelled')),
    current_cycle_key text,
    paid_until timestamptz,
    cancel_protocol text,
    net_cents bigint NOT NULL DEFAULT 0,
    refunded_cents bigint NOT NULL DEFAULT 0,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (org_id, idem_key),
    UNIQUE (environment, provider, provider_id)
);

CREATE TABLE IF NOT EXISTS gaia_tax.entitlements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL REFERENCES gaia_tax.organizations(id) ON DELETE RESTRICT,
    order_id uuid NOT NULL REFERENCES gaia_tax.order_map(id) ON DELETE RESTRICT,
    contract_ref text NOT NULL,
    sku text NOT NULL CHECK (sku ~ '^tax_[a-z0-9_]+$'),
    cycle_key text NOT NULL,
    limits_json jsonb NOT NULL CHECK (jsonb_typeof(limits_json) = 'object'),
    status text NOT NULL CHECK (status IN ('active','suspended_dispute','expired','cancelled')),
    valid_from timestamptz NOT NULL,
    valid_until timestamptz NOT NULL,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (org_id, contract_ref, sku, cycle_key)
);

CREATE TABLE IF NOT EXISTS gaia_tax.usage_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL REFERENCES gaia_tax.organizations(id) ON DELETE RESTRICT,
    entitlement_id uuid NOT NULL REFERENCES gaia_tax.entitlements(id) ON DELETE RESTRICT,
    cycle_key text NOT NULL,
    usage_kind text NOT NULL CHECK (usage_kind IN ('xml','manual')),
    units integer NOT NULL CHECK (units > 0),
    usage_idem_key text NOT NULL,
    status text NOT NULL CHECK (status IN ('reserved','confirmed','released')),
    run_id uuid,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (org_id, cycle_key, usage_kind, usage_idem_key)
);

CREATE TABLE IF NOT EXISTS gaia_tax.batches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    company_id uuid NOT NULL,
    status text NOT NULL CHECK (status IN ('queued','processing','completed','partial','paused_engine_unavailable','failed')),
    total_files integer NOT NULL DEFAULT 0,
    unique_files integer NOT NULL DEFAULT 0,
    rejected_files integer NOT NULL DEFAULT 0,
    created_by uuid NOT NULL,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (org_id, company_id) REFERENCES gaia_tax.companies(org_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS gaia_tax.documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    company_id uuid NOT NULL,
    batch_id uuid REFERENCES gaia_tax.batches(id) ON DELETE RESTRICT,
    doc_key_masked text,
    file_sha256 text NOT NULL CHECK (file_sha256 ~ '^[a-f0-9]{64}$'),
    norm_version text NOT NULL,
    storage_relpath text NOT NULL,
    byte_size integer NOT NULL CHECK (byte_size > 0),
    doc_type text NOT NULL CHECK (doc_type IN ('nfe55','manual')),
    state text NOT NULL CHECK (state IN ('quarantine','validated','processed','rejected')),
    rejection_reason text,
    expires_at timestamptz,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (org_id, company_id) REFERENCES gaia_tax.companies(org_id, id) ON DELETE RESTRICT,
    UNIQUE (org_id, company_id, file_sha256, norm_version)
);

CREATE TABLE IF NOT EXISTS gaia_tax.runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    company_id uuid NOT NULL,
    batch_id uuid REFERENCES gaia_tax.batches(id) ON DELETE RESTRICT,
    document_id uuid REFERENCES gaia_tax.documents(id) ON DELETE RESTRICT,
    revision_no integer NOT NULL DEFAULT 1 CHECK (revision_no > 0),
    parent_run_id uuid REFERENCES gaia_tax.runs(id) ON DELETE RESTRICT,
    mode text NOT NULL CHECK (mode IN ('observabilidade','integral')),
    state text NOT NULL CHECK (state IN ('queued','processing','completed','partial','paused_engine_unavailable','failed')),
    input_sha256 text NOT NULL,
    output_sha256 text,
    norm_version text NOT NULL,
    engine_commit text NOT NULL,
    engine_db_sha256 text NOT NULL,
    assumptions_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    totals_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    is_simulated boolean NOT NULL DEFAULT false,
    is_partial boolean NOT NULL DEFAULT false,
    coverage_ok integer NOT NULL DEFAULT 0,
    coverage_total integer NOT NULL DEFAULT 0,
    error_summary text,
    created_by uuid NOT NULL,
    entitlement_id uuid REFERENCES gaia_tax.entitlements(id) ON DELETE RESTRICT,
    usage_idem_key text,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (org_id, company_id) REFERENCES gaia_tax.companies(org_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS gaia_tax.run_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    run_id uuid NOT NULL REFERENCES gaia_tax.runs(id) ON DELETE CASCADE,
    n_obj integer NOT NULL,
    n_item text,
    estado_item text NOT NULL,
    source_provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
    declared_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    calculated_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    delta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    errors_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    legal_basis_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    is_test_isolation boolean NOT NULL DEFAULT false,
    UNIQUE (run_id, n_obj)
);

CREATE TABLE IF NOT EXISTS gaia_tax.findings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    run_id uuid NOT NULL REFERENCES gaia_tax.runs(id) ON DELETE CASCADE,
    n_obj integer NOT NULL,
    tax_field text NOT NULL,
    declared_val text,
    calculated_val text,
    delta_val text,
    status text NOT NULL CHECK (status IN ('conferido','com_diferenca','simulado','entrada_invalida','sem_suporte','falha_tecnica','nao_comparavel')),
    rule_source text,
    is_test_isolation boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS gaia_tax.reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    run_id uuid NOT NULL REFERENCES gaia_tax.runs(id) ON DELETE RESTRICT,
    run_output_sha256 text NOT NULL,
    reviewer_subject uuid NOT NULL,
    decision text NOT NULL CHECK (decision IN ('conferido','ressalva','pendente_cliente','recalculo_solicitado')),
    justification text NOT NULL CHECK (length(trim(justification)) >= 5),
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_tax.reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    run_id uuid NOT NULL REFERENCES gaia_tax.runs(id) ON DELETE RESTRICT,
    revision_no integer NOT NULL,
    scope text NOT NULL,
    template_version text NOT NULL,
    pdf_relpath text NOT NULL,
    pdf_sha256 text NOT NULL CHECK (pdf_sha256 ~ '^[a-f0-9]{64}$'),
    author_subject uuid NOT NULL,
    is_simulated boolean NOT NULL,
    is_partial boolean NOT NULL,
    state text NOT NULL DEFAULT 'ready' CHECK (state IN ('ready','superseded','revoked')),
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_tax.report_downloads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid NOT NULL,
    report_id uuid NOT NULL REFERENCES gaia_tax.reports(id) ON DELETE RESTRICT,
    subject_ref uuid NOT NULL,
    is_test_isolation boolean NOT NULL DEFAULT false,
    downloaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_tax.inbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    environment text NOT NULL CHECK (environment IN ('test','live')),
    provider text NOT NULL DEFAULT 'mercadopago',
    event_id text NOT NULL,
    topic text NOT NULL,
    resource_id text NOT NULL,
    signature_valid boolean NOT NULL,
    state text NOT NULL CHECK (state IN ('pending','processing','done','failed','review_required','ignored_test_mode')),
    last_error text,
    attempts integer NOT NULL DEFAULT 0,
    is_test_isolation boolean NOT NULL DEFAULT false,
    received_at timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz,
    UNIQUE (environment, provider, event_id)
);

CREATE TABLE IF NOT EXISTS gaia_tax.outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid,
    topic text NOT NULL,
    idem_key text NOT NULL UNIQUE,
    payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','dispatched','failed')),
    attempts integer NOT NULL DEFAULT 0,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    dispatched_at timestamptz
);

CREATE TABLE IF NOT EXISTS gaia_tax.audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id uuid,
    actor_subject text,
    action text NOT NULL,
    target_type text NOT NULL,
    target_id text,
    details_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- National Accounting/Tax Acquisition (strictly decoupled from customer NF-e/XML documents)
CREATE TABLE IF NOT EXISTS gaia_tax.prospecting_leads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_channel text NOT NULL,
    source_ref text NOT NULL,
    uf char(2) NOT NULL CHECK (uf IN ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
    region text NOT NULL CHECK (region IN ('Norte','Nordeste','Centro-Oeste','Sudeste','Sul')),
    entity_name text NOT NULL CHECK (length(trim(entity_name)) BETWEEN 2 AND 180),
    entity_kind text NOT NULL CHECK (entity_kind IN ('escritorio_contabil','advocacia_tributaria','empresa_privada','conselho_ou_associacao','entidade_b2b_publica')),
    segment text NOT NULL,
    estimated_cnpjs integer NOT NULL DEFAULT 1 CHECK (estimated_cnpjs >= 1),
    fit_score integer NOT NULL CHECK (fit_score BETWEEN 0 AND 100),
    recommended_sku text NOT NULL REFERENCES gaia_tax.price_product(sku),
    legal_basis text NOT NULL,
    opt_out boolean NOT NULL DEFAULT false,
    stage text NOT NULL DEFAULT 'HUNTER_QUALIFIED' CHECK (stage IN ('HUNTER_QUALIFIED','OUTREACH_DRAFTED','GUARDIAN_APPROVED','BLOCKED_OPTOUT_OR_UNAUTH','BLOCKED_GUARDIAN')),
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (source_channel, source_ref)
);

CREATE TABLE IF NOT EXISTS gaia_tax.outreach_drafts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id uuid NOT NULL REFERENCES gaia_tax.prospecting_leads(id) ON DELETE CASCADE,
    agent_pipeline text NOT NULL DEFAULT 'HUNTER->SALES->QUALITY->GUARDIAN+AUTHORIZER',
    sku text NOT NULL REFERENCES gaia_tax.price_product(sku),
    offer_summary text NOT NULL,
    subject text NOT NULL,
    body text NOT NULL,
    quality_passed boolean NOT NULL DEFAULT false,
    guardian_passed boolean NOT NULL DEFAULT false,
    guardian_notes jsonb NOT NULL DEFAULT '[]'::jsonb,
    authorizer_state text NOT NULL CHECK (authorizer_state IN ('draft_only_disabled','approved_for_authorized_channel','blocked_guardian','blocked_optout')),
    external_sends integer NOT NULL DEFAULT 0 CHECK (external_sends = 0),
    is_test_isolation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tax_runs_org_state ON gaia_tax.runs (org_id, state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_leads_uf_stage ON gaia_tax.prospecting_leads (uf, stage, fit_score DESC);
CREATE INDEX IF NOT EXISTS idx_tax_order_status ON gaia_tax.order_map (org_id, status, updated_at DESC);

-- Strict Tenant RLS (FORCE ROW LEVEL SECURITY + USING & WITH CHECK)
DO $$
DECLARE
    tbl text;
BEGIN
    FOR tbl IN SELECT unnest(ARRAY[
        'memberships','companies','tax_profiles','offer','order_map',
        'entitlements','usage_ledger','batches','documents','runs',
        'run_items','findings','reviews','reports','report_downloads'
    ])
    LOOP
        EXECUTE format('ALTER TABLE gaia_tax.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('ALTER TABLE gaia_tax.%I FORCE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tax_tenant_iso ON gaia_tax.%I;', tbl);
        EXECUTE format(
            'CREATE POLICY tax_tenant_iso ON gaia_tax.%I USING (org_id = NULLIF(current_setting(''app.current_org_id'', true), '''')::uuid) WITH CHECK (org_id = NULLIF(current_setting(''app.current_org_id'', true), '''')::uuid);',
            tbl
        );
    END LOOP;
END$$;

ALTER TABLE gaia_tax.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_tax.organizations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tax_org_iso ON gaia_tax.organizations;
CREATE POLICY tax_org_iso ON gaia_tax.organizations
    USING (id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
    WITH CHECK (id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);

-- Explicit least-privilege grants to gaia_tax_app
REVOKE ALL ON SCHEMA gaia_tax FROM PUBLIC;
GRANT USAGE ON SCHEMA gaia_tax TO gaia_tax_app;
GRANT SELECT, INSERT, UPDATE ON
    gaia_tax.organizations, gaia_tax.memberships, gaia_tax.companies, gaia_tax.tax_profiles,
    gaia_tax.price_product, gaia_tax.price_draft, gaia_tax.offer, gaia_tax.order_map,
    gaia_tax.entitlements, gaia_tax.usage_ledger, gaia_tax.batches, gaia_tax.documents,
    gaia_tax.runs, gaia_tax.run_items, gaia_tax.findings, gaia_tax.reviews, gaia_tax.reports,
    gaia_tax.report_downloads, gaia_tax.inbox, gaia_tax.outbox, gaia_tax.audit_log,
    gaia_tax.prospecting_leads, gaia_tax.outreach_drafts, gaia_tax.schema_migrations
TO gaia_tax_app;

-- Immutable published price table: INSERT + SELECT only!
REVOKE ALL ON gaia_tax.price_version FROM PUBLIC;
REVOKE UPDATE, DELETE ON gaia_tax.price_version FROM gaia_tax_app;
GRANT SELECT, INSERT ON gaia_tax.price_version TO gaia_tax_app;

-- Allow deleting test-isolated synthetic rows only during automated tests? Keep DELETE revoked cleanly for runtime; tests cleanup via postgres owner!
GRANT USAGE ON SCHEMA gaia_portal_v1 TO gaia_tax_app;
GRANT SELECT ON gaia_portal_v1.admin_principals TO gaia_tax_app;
GRANT EXECUTE ON FUNCTION gaia_portal_v1.is_session_revoked(text) TO gaia_tax_app;

INSERT INTO gaia_tax.schema_migrations(version) VALUES ('001_gaia_tax_schema') ON CONFLICT DO NOTHING;

COMMIT;
