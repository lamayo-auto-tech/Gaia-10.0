#!/bin/bash
set -euo pipefail

PENDING=$(/usr/bin/psql -X -A -t \
  -v ON_ERROR_STOP=1 \
  -h /var/run/postgresql \
  -U ubuntu \
  -d gaia_nemisis \
  -c "SELECT EXISTS (
      SELECT 1 FROM nemisis_lab.queue
      WHERE status = 'pending' OR (status = 'running' AND result_id IS NULL AND (started_at IS NULL OR started_at < NOW() - INTERVAL '10 minutes'))
  );")

if [ "$PENDING" = "t" ]; then
    exec "$1" orchestrator.mjs run
fi
