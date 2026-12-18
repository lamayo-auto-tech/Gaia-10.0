# Production baseline snapshot: post-v29

Captured: 2026-12-18 UTC, during the protected admin-users route audit.

## Public request path and active integration
- `gaia.lamayoai.com` enters through the Pandora 3 Nginx TLS stream proxy.
- Nginx forwards the TLS stream to the API Gateway custom-domain target `d-074ys01plb.execute-api.us-east-1.amazonaws.com`.
- The custom domain maps to HTTP API `gaia-nemisis-payment-ingress` (`igmixxbch2`), stage `$default`, with automatic deployment enabled.
- API Gateway already has `GET /api/client/admin/users` (route ID `cz77mac`) and forwards it to integration `92ome7c`.
- Integration URI is the unqualified customer-portal Lambda ARN, so the active integration invokes `$LATEST`, not published version 41.

## Customer-portal Lambda baseline
- Function: `gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ`.
- The live `$LATEST` package was downloaded from AWS and mirrored into this branch.
- Last modified at baseline capture: `2026-12-18T05:24:58Z`.
- AWS CodeSha256 at baseline and after rollback: `0tIrVqsTSULOe1bY4deGEztBBC9vWdqpHz/71SXuSig=`.
- Extracted deployed `index.py` SHA-256: `19067212a0085b75b1e2fe36759eb1a9f84691f7faf8788d9820f43e98607a60`.
- Extracted `index.py` size: 491,293 UTF-8 bytes.
- ZIP entries: `index.py`, `fix17.js`, `fix18.js`, `fix19.js`. The JavaScript assets match the repository baseline byte-for-byte.
- The Lambda wrapper already intercepts `/api/client/admin/users` and forwards it to the private TLS listener at `172.31.14.15:8445`. No Lambda code change is required for this defect.
- The original Lambda ZIP backup is stored at `/root/backup-gaia-portal-lambda-pre-route-fix-20261218T062331Z/function.zip`.
- ZIP SHA-256: `d2d22b56ab134942ce7b56d8e1d786133b41042f6f59daa91f3ffbd525ee4a28`.
- Sanitized configuration and checksums are stored beside the ZIP. Environment values were not copied into this repository.
- A temporary non-public Lambda code update was rolled back; the original `CodeSha256` was re-read and confirmed. No Lambda code change remains active.

## Actual private backend path and root cause
- Systemd unit `gaia-portal-private-tls.service` runs `/opt/gaia-public-portal/private_tls.py` on `172.31.14.15:8445`.
- `private_tls.py` imports `Server, Handler` from `gateway.py`.
- Pre-fix `gateway.py` SHA-256: `957763bdca10a33f55e2c5caea9073e2db9b84706786e8709539a87a27ff06ff`.
- Its route dispatch already recognized both `/api/admin/users` and `/api/client/admin/users`, but `PRIVATE_GET` omitted the alias and its bounded query allowlist accepted only the canonical path. The request therefore returned 404 before reaching the backend handler.
- The portal API service runs `/opt/gaia-portal-api/server.py` on `127.0.0.1:8093`; its SHA-256 is `8e37b9ff5a6a00e288c8ecae0ccfa03e7463f3dffdd28ce689f06ce9407187f8`.
- The backend already dispatches both paths to `_handle_admin_users_list`, which calls `_require_admin()` before querying user data.
- Pre-fix direct unauthenticated TLS probes to port 8445: canonical path `401`, alias `404`. This isolated the defect to the private gateway allowlist/query guard.

## Applied production correction
- Source fix branch: `fix/gaia-private-tls-admin-alias-20261218`.
- Source commit deployed: `d618e2300579de82646b1a22678617d1ba17eeb9`.
- Merged into this baseline branch as commit: `98bcf15b6d92829e4cca18260de0a0e3d2ea6c8f`.
- Current deployed `gateway.py` SHA-256: `70248b91df3fc398cfecf3a083acef5a1e346e185b90aabc842469d7f324556e`.
- Exactly two gateway additions were applied: the alias in `PRIVATE_GET` and the alias in the existing bounded query validation. No other production source changed.
- Restarted only `gaia-portal-private-tls.service`: MainPID `363208` → `382591`. The portal API MainPID remained `363207`; `gaia-public-portal.service` remained active and was not restarted.
- Post-deploy private port 8445 and public endpoint results: canonical route `401`; alias `401`; alias with `?limit=10` `401`; alias with `?limit=1000` `400`. No user records were returned.
- Home remained `200` with unchanged HTML SHA-256 `64f2cd65e98dcf3ac7fd0f82f47ddff88765572c6aa96b3f7f70c3fa53aec507`.
- `gaia-portal-private-tls.service` had no recent warning-level journal entries after deployment.

## Validation and rollback
- Python syntax: PASS.
- Unit tests: 17 passed, 0 failed.
- `git diff --check`: PASS.
- Secret scan of added lines: PASS.
- GitHub Actions did not record steps, logs, or artifacts and is not claimed as passing; the same suite was run successfully on Pandora 3.
- Verified backup directory: `/root/backup-gaia-private-tls-admin-alias-20261218T064223Z`.
- Verified backup archive: `/root/backup-gaia-private-tls-admin-alias-20261218T064223Z.tar.gz`.
- Backup archive SHA-256: `0cd77c26caf6a743f6f7728ad80b8926e13b0c91fc1f8e87b2ce35e9e58439ce`.
- Rollback: restore `files/opt/gaia-public-portal/gateway.py` from that backup to `/opt/gaia-public-portal/gateway.py`, then restart only `gaia-portal-private-tls.service`.

This snapshot and correction are scoped to the active route and its dependencies. They do not claim that every other production component has been synchronized or that the complete 111-item checklist is closed.
