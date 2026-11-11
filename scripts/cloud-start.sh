#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export npm_config_cache=/workspace/.npm-cache

# Inicia o laboratório Docker M0; o produto desktop usa sua composição própria.
npm run local:init
docker compose --env-file .local/runtime.env up -d --no-build --wait --wait-timeout 120
docker compose --env-file .local/runtime.env cp \
  frontend:/data/caddy/pki/authorities/local/root.crt .local/ca.crt

# A CA pública local é usada somente neste processo de readiness.
NODE_EXTRA_CA_CERTS="$PWD/.local/ca.crt" node --input-type=module <<'NODE'
import assert from 'node:assert/strict';
const root = 'https://localhost:8443';
const ready = await fetch(root + '/api/v1/health/ready');
assert.equal(ready.status, 200);
assert.equal((await ready.json()).schema_version, '0001');
const ui = await fetch(root);
assert.equal(ui.status, 200);
assert.match(await ui.text(), /<div id="root">/);
console.log('Laboratório M0 pronto: banco real e interface compilada verificados.');
NODE
