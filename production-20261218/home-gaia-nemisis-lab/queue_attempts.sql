CREATE TABLE IF NOT EXISTS nemisis_lab.queue_attempts (
  id bigserial PRIMARY KEY,
  queue_id uuid NOT NULL REFERENCES nemisis_lab.queue(id) ON DELETE CASCADE,
  attempt_no smallint NOT NULL CHECK (attempt_no >= 1 AND attempt_no <= 3),
  outcome text NOT NULL DEFAULT 'running' CHECK (outcome IN ('running','completed','needs_review','failed','interrupted','blocked')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  error_code text,
  error_detail text,
  result_id uuid REFERENCES nemisis_lab.tasks(id),
  UNIQUE(queue_id, attempt_no)
);
CREATE INDEX IF NOT EXISTS queue_attempts_queue_started_idx ON nemisis_lab.queue_attempts(queue_id, started_at DESC);
