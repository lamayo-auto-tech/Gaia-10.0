CREATE SCHEMA gaia_m0 AUTHORIZATION gaia_owner;
SET LOCAL ROLE gaia_owner;

CREATE TABLE gaia_m0.schema_migrations (
  version text PRIMARY KEY,
  checksum text NOT NULL CHECK (length(checksum) = 64),
  queue_schema_version integer NOT NULL CHECK (queue_schema_version > 0),
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE gaia_m0.installation_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  global_kill_switch boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
INSERT INTO gaia_m0.installation_settings (id) VALUES (1);
CREATE TABLE gaia_m0.process_heartbeats (
  role text NOT NULL CHECK (role IN ('worker', 'scheduler')),
  instance text NOT NULL CHECK (length(instance) BETWEEN 1 AND 128),
  seen_at timestamptz NOT NULL,
  PRIMARY KEY (role, instance)
);
REVOKE ALL ON SCHEMA gaia_m0 FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA gaia_m0 FROM PUBLIC;
GRANT USAGE ON SCHEMA gaia_m0 TO gaia_app;
GRANT SELECT ON gaia_m0.schema_migrations, gaia_m0.installation_settings TO gaia_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON gaia_m0.process_heartbeats TO gaia_app;
RESET ROLE;
