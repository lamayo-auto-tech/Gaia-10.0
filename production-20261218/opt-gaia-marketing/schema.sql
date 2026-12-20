-- GAIA Marketing / Azure Email + Mautic Expansion Schema (Onda 3 - 2026-12-20)
CREATE SCHEMA IF NOT EXISTS gaia_marketing;

CREATE TABLE IF NOT EXISTS gaia_marketing.suppression (
  email_hash TEXT PRIMARY KEY,
  reason TEXT NOT NULL DEFAULT 'opt_out',
  source TEXT NOT NULL DEFAULT 'legacy',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_marketing.leads (
  id BIGSERIAL PRIMARY KEY,
  email_hash TEXT NOT NULL,
  email_masked TEXT,
  email_enc TEXT,
  organization TEXT,
  uf TEXT,
  locale TEXT NOT NULL CHECK (locale IN ('pt-BR', 'en')),
  country TEXT NOT NULL DEFAULT 'BR',
  arm TEXT NOT NULL CHECK (arm IN ('gaia_nemesis', 'gaia_tax', 'pandora_one')),
  source_channel TEXT NOT NULL,
  source_url TEXT,
  consent_basis TEXT NOT NULL DEFAULT 'public_b2b_legitimate_interest',
  quality_score INT NOT NULL DEFAULT 0,
  email_status TEXT NOT NULL DEFAULT 'pending_verify',
  opt_out_at TIMESTAMPTZ,
  bounce_reason TEXT,
  mautic_contact_id BIGINT,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (email_hash, arm)
);

-- Enforce rule: GAIA TAX is ALWAYS pt-BR / Brazil
ALTER TABLE gaia_marketing.leads DROP CONSTRAINT IF EXISTS chk_gaia_tax_pt;
ALTER TABLE gaia_marketing.leads ADD CONSTRAINT chk_gaia_tax_pt
  CHECK (arm <> 'gaia_tax' OR locale = 'pt-BR');

CREATE TABLE IF NOT EXISTS gaia_marketing.daily_targets (
  locale TEXT NOT NULL CHECK (locale IN ('pt-BR', 'en')),
  arm TEXT NOT NULL CHECK (arm IN ('gaia_nemesis', 'gaia_tax', 'pandora_one')),
  target_captured INT NOT NULL DEFAULT 250,
  target_qualified INT NOT NULL DEFAULT 100,
  target_mautic_synced INT NOT NULL DEFAULT 100,
  target_emails_sent INT NOT NULL DEFAULT 80,
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (locale, arm)
);

INSERT INTO gaia_marketing.daily_targets (locale, arm, target_captured, target_qualified, target_mautic_synced, target_emails_sent)
VALUES
  ('pt-BR', 'gaia_tax',     300, 120, 120, 80),
  ('pt-BR', 'gaia_nemesis', 250, 100, 100, 60),
  ('pt-BR', 'pandora_one',  200,  80,  80, 60),
  ('en',    'gaia_nemesis', 250, 100, 100, 60),
  ('en',    'pandora_one',  200,  80,  80, 60)
ON CONFLICT (locale, arm) DO NOTHING;

CREATE TABLE IF NOT EXISTS gaia_marketing.azure_email_limits (
  id INT PRIMARY KEY CHECK (id = 1),
  provider TEXT NOT NULL DEFAULT 'azure_communication_services',
  domain TEXT NOT NULL DEFAULT 'mail.lamayoai.com',
  azure_limit_per_min INT NOT NULL DEFAULT 30,
  azure_limit_per_hour INT NOT NULL DEFAULT 100,
  throttle_per_min INT NOT NULL DEFAULT 25,
  throttle_per_hour INT NOT NULL DEFAULT 80,
  warmup_day INT NOT NULL DEFAULT 1,
  daily_cap INT NOT NULL DEFAULT 400,
  quota_upgrade_threshold_pct INT NOT NULL DEFAULT 80,
  legacy_gmail_cap_replaced INT NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO gaia_marketing.azure_email_limits (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS gaia_marketing.events (
  id BIGSERIAL PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  event_type TEXT NOT NULL,
  email_hash TEXT,
  locale TEXT NOT NULL DEFAULT 'pt-BR',
  arm TEXT NOT NULL DEFAULT 'gaia_nemesis',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_marketing.send_log (
  id BIGSERIAL PRIMARY KEY,
  email_hash TEXT NOT NULL,
  locale TEXT NOT NULL,
  arm TEXT NOT NULL,
  segment TEXT NOT NULL,
  campaign TEXT,
  provider TEXT NOT NULL DEFAULT 'azure_email',
  message_id TEXT,
  status TEXT NOT NULL,
  bounced_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  clicked_at TIMESTAMPTZ,
  unsubscribed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_marketing.daily_reports (
  report_date DATE NOT NULL,
  locale TEXT NOT NULL,
  arm TEXT NOT NULL,
  captured INT NOT NULL DEFAULT 0,
  qualified INT NOT NULL DEFAULT 0,
  mautic_synced INT NOT NULL DEFAULT 0,
  sent INT NOT NULL DEFAULT 0,
  delivered INT NOT NULL DEFAULT 0,
  bounced INT NOT NULL DEFAULT 0,
  opened INT NOT NULL DEFAULT 0,
  clicked INT NOT NULL DEFAULT 0,
  replied INT NOT NULL DEFAULT 0,
  unsubscribed INT NOT NULL DEFAULT 0,
  converted INT NOT NULL DEFAULT 0,
  target_captured INT NOT NULL DEFAULT 0,
  target_sent INT NOT NULL DEFAULT 0,
  bottleneck_code TEXT NOT NULL DEFAULT 'nenhum',
  bottleneck_detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (report_date, locale, arm)
);

CREATE INDEX IF NOT EXISTS idx_gm_leads_arm_locale ON gaia_marketing.leads(arm, locale, email_status);
CREATE INDEX IF NOT EXISTS idx_gm_events_type ON gaia_marketing.events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gm_send_log_created ON gaia_marketing.send_log(created_at DESC);
