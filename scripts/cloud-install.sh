#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export npm_config_cache=/workspace/.npm-cache

# Use o checkout isolado existente; preserve arquivos e não crie worktrees.
# .npmrc exige as versões Node 24 e npm 11 declaradas pelo repositório.
test -x /usr/bin/chromium
npm ci --no-audit --no-fund
npm run functional:prepare
npm run build
npm run local:init
GAIA_BUILD_CA_FILE="${CODEX_PROXY_CERT:-/dev/null}" \
  docker compose --env-file .local/runtime.env build api frontend
