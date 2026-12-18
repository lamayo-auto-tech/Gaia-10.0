# Gaia production sync 2026-12-18
Source: Pandora 3 production read-only export for Base44 correction branch.
Excluded: secrets, .env, keys, databases, users, sessions, logs, uploads, venv/node_modules, backups, old releases, models, jars.
Included: public portal, portal API, Nemesis client current release+preview, auth, Gaia Tax app, Pandora One current/ui/voice/creative, telegram/whatsapp/mailer/download, Stripe live endpoint code, nemisis-lab, systemd units (Environment redacted), nginx, Lambda code (8 functions, code only, no env vars).
Secret scan: regex AKIA/ghp/github_pat/sk_live/sk-/private key/xox/AIza/whsec/APP_USR = 0 hit files at export.
Canonical: PT BRL Mercado Pago only; EN USD Stripe only. Prices in prompt/checklist, do not change.
