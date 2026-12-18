# Production baseline snapshot: post-v29

Captured: 2026-12-18 UTC, during the route-alias audit.

## Public request path
- `gaia.lamayoai.com` is terminated through the Pandora 3 Nginx TLS stream proxy.
- Nginx forwards the TLS stream to the API Gateway custom-domain target `d-074ys01plb.execute-api.us-east-1.amazonaws.com`.
- The mapped HTTP API is `gaia-nemisis-payment-ingress` (`igmixxbch2`).
- `GET /api/client/admin/users` already exists in API Gateway (route ID `cz77mac`) and targets the customer-portal Lambda integration `92ome7c`.
- The integration invokes `gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ`.

## Deployed customer-portal Lambda snapshot
- Last modified: `2026-12-18T05:24:58Z`.
- AWS CodeSha256: `0tIrVqsTSULOe1bY4deGEztBBC9vWdqpHz/71SXuSig=`.
- Extracted deployed `index.py` SHA-256: `19067212a0085b75b1e2fe36759eb1a9f84691f7faf8788d9820f43e98607a60`.
- Extracted `index.py` size: 491,293 UTF-8 bytes.
- The deployed ZIP contains `index.py`, `fix17.js`, `fix18.js`, and `fix19.js`. All three JavaScript assets match this repository snapshot byte-for-byte.
- The live Lambda ZIP backup is stored on Pandora 3 at `/root/backup-gaia-portal-lambda-pre-route-fix-20261218T062331Z/function.zip`.
- ZIP SHA-256: `d2d22b56ab134942ce7b56d8e1d786133b41042f6f59daa91f3ffbd525ee4a28`.
- Sanitized configuration and checksums are stored beside the ZIP. Environment values were not copied into this repository.

## Confirmed route defect
- The Lambda's deployed `EXTRA_ROUTES` does not include `GET /api/client/admin/users`.
- Its query allowlist only recognizes `GET /api/admin/users`.
- The portal API backend already dispatches both paths to `_handle_admin_users_list`, which calls `_require_admin()` before querying user data.
- Before correction, public unauthenticated probes returned `404` for the alias and `401` for the canonical admin route.

## EC2 baseline
- Pandora 3 remains running.
- The live local TLS gateway file SHA-256 is `957763bdca10a33f55e2c5caea9073e2db9b84706786e8709539a87a27ff06ff`.
- No local gateway, Nginx, systemd, or API Gateway configuration change is part of this baseline correction.

This snapshot is scoped to the component involved in the admin-users alias. It is not a claim that every other production component has been synchronized.
