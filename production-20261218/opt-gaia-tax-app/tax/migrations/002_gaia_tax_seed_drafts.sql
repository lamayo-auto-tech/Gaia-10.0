BEGIN;

INSERT INTO gaia_tax.price_product(sku, display_name, benefit_summary, sale_enabled)
VALUES
    ('tax_individual',  'GAIA TAX Individual',  'Calculo manual, conferencia de NF-e, historico e PDF rastreavel para 1 CNPJ e 1 usuario.', false),
    ('tax_contador',    'GAIA TAX Contador',    'Inclui carteira multi-CNPJs (ate 10 empresas), 3 usuarios e fila compartilhada com historico e PDF.', false),
    ('tax_advocacia',   'GAIA TAX Advocacia',   'Carteira ate 15 CNPJs, 5 usuarios, dossie tecnico com fundamentacao legal e anotacoes por caso.', false),
    ('tax_escritorio',  'GAIA TAX Escritorio',  'Ate 50 CNPJs, 10 usuarios, conferencia em lote, dossie e fluxo de revisao por segundo usuario.', false),
    ('tax_empresarial', 'GAIA TAX Empresarial', 'Ate 150 CNPJs, 25 usuarios, gestao por equipes, revisao e consolidacao multi-unidades.', false)
ON CONFLICT (sku) DO UPDATE
   SET display_name = EXCLUDED.display_name,
       benefit_summary = EXCLUDED.benefit_summary;

INSERT INTO gaia_tax.price_draft(id, sku, cents, currency, months, limits_json, reason, status, created_by)
SELECT
    v.id::uuid, v.sku, v.cents, 'BRL', 1, v.limits_json::jsonb,
    'Proposta inicial de rascunho GAIA TAX (nao publicada / venda desativada por padrao)',
    'draft',
    'seed_migration_002'
FROM (VALUES
    ('10000000-0000-4000-8000-000000000001', 'tax_individual',  4990,  '{"cnpjs":1,"usuarios":1,"xml_ciclo":100,"manuais_ciclo":100}'),
    ('10000000-0000-4000-8000-000000000002', 'tax_contador',    9990,  '{"cnpjs":10,"usuarios":3,"xml_ciclo":1000,"manuais_ciclo":500}'),
    ('10000000-0000-4000-8000-000000000003', 'tax_advocacia',   14990, '{"cnpjs":15,"usuarios":5,"xml_ciclo":1500,"manuais_ciclo":1000}'),
    ('10000000-0000-4000-8000-000000000004', 'tax_escritorio',  29990, '{"cnpjs":50,"usuarios":10,"xml_ciclo":5000,"manuais_ciclo":2500}'),
    ('10000000-0000-4000-8000-000000000005', 'tax_empresarial', 59990, '{"cnpjs":150,"usuarios":25,"xml_ciclo":15000,"manuais_ciclo":7500}')
) AS v(id, sku, cents, limits_json)
ON CONFLICT (id) DO NOTHING;

INSERT INTO gaia_tax.schema_migrations(version) VALUES ('002_gaia_tax_seed_drafts') ON CONFLICT DO NOTHING;

COMMIT;
