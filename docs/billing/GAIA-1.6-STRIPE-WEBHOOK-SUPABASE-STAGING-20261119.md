# GAIA Windows 1.6: Stripe TEST webhook and licence proof audit
Date: 2026-11-19. Status: STAGING only, NO-GO commercial.

## Deployment completed without Vercel

A new isolated Supabase Edge Function was deployed to the existing
GAIA-Licensing-Sandbox project (`mcyazcafcjefpqawepcy`).

- Function: `gaia-stripe-160-test-webhook`
- Deployed version: 1
- Reported status: `ACTIVE`
- Endpoint: `https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-stripe-160-test-webhook`
- Health route: `/functions/v1/gaia-stripe-160-test-webhook/health`
- Repository source:
  `supabase/functions/gaia-stripe-160-test-webhook/index.ts`
- Function's gateway JWT verification: off only because Stripe webhook
  deliveries are not accompanied by a GAIA user JWT. Authentication is
  mandatory *inside* the handler: signature HMAC-SHA256 over
  `timestamp.raw_body`, five-minute freshness limit, TEST-only events.
- A valid signed event is inserted idempotently into the existing private
  `gaia_licensing.windows_stripe_webhook_inbox` ledger. Duplicate IDs are
  matched against the original payload SHA-256. Unknown types are ignored.
  The handler never issues a licence, changes plans or activates Premium.
- Missing signing secret / disabled flag / DB connection: HTTP **503**
  with no persistence or acceptance. Database failure: HTTP **503**
  rather than acknowledging an unpersisted event.

Activation controls, server-only:
`GAIA_STRIPE_160_TEST_WEBHOOK_ENABLED=true` and
`GAIA_STRIPE_TEST_WEBHOOK_SECRET=whsec_...`.
The Supabase runtime provides `SUPABASE_DB_URL` automatically.
**Do not enable webhook ingestion or register a Stripe destination until a
worker for safe TEST reconciliation is deployed and the secret is managed
in Supabase Secrets. Never put these values in GitHub, Wix or the EXE.**
The connected Stripe TEST account has not been configured with an
event destination or Price. There is no evidence of any live charge.

Deployment `ACTIVE` only proves Supabase accepted the function. It is
**not** a successful HTTP, HMAC or payment E2E test: outbound network
tools in this session could not reach the project URL. Confirm through
the Supabase Function logs and an independently signed Stripe TEST
delivery when secrets and the worker are prepared.

## Financial reconciliation bug found and fixed in source

`services/licensing/windows-stripe-subscription-ledger.mjs` previously
inserted `windows_stripe_paid_invoices` once and did not update
`last_reconciled_at` on subsequent valid provider reconciliations. The
device-licence issuer refuses proof older than fifteen minutes. This
meant a paid invoice could fail the freshness gate indefinitely.

Fix: after fresh Stripe field verification, and *inside* the existing
receipt/order transaction, update `last_reconciled_at=now()` on the
matching SETTLED TEST invoice. Failed update aborts and ROLLBACKs.
Never refresh an invoice based only on a browser redirect or webhook
payload. Automated positive/duplicate/rollback cases were added at
`tests/functional/windows-stripe-ledger-freshness.test.mjs`,
required by `desktop/build.mjs` and both Windows candidate workflows.

These new Node tests are **not reported as passed**, because the GitHub
Windows runner has not executed steps.

## Schema validation without writes

The existing SQL for the TEST challenge SELECT, challenge INSERT, and
signed-license online guard SELECT was checked in PostgreSQL via
`EXPLAIN (COSTS OFF)`. PostgreSQL planned all three successfully,
**without INSERT execution**. No test orders, invoices or licences
were fabricated.

The Supabase security advisor notes `rls_enabled_no_policy` on
private `gaia_licensing` tables. This is deliberate: consumer
accounts cannot read financial rows directly; private services use
authorized server credentials. Advisor separately flagged leaked
password protection as disabled, which should be reviewed in the
dashboard before opening authenticated sales.

## Outstanding release gates

1. Confirm taxes/legal pricing and register TEST recurring Prices for
   Starter/Pro/Studio in BRL. Stripe Tax API currently rejects this
   account's jurisdiction as unsupported; do not invent tax behavior.
2. Authenticate the buyer and verify active tenant billing membership
   on the server; connect the desktop checkout to private order creation.
3. Implement durable signed-webhook consumer, Stripe API independent
   reconciliation, event leases and scheduled retry, cancellation,
   refund, dispute and revocation paths.
4. Configure test-only signing key outside source; attest a real
   hardware-protected P-256 key; issue and verify a TEST Ed25519 token
   and assert replay and revocation behavior. Never ship private keys.
5. GitHub Windows runner/Actions: self-hosted run
   `44604193969` remains QUEUED waiting for matching `gaia-build`
   runner. GitHub-hosted runs still fail with zero steps.
6. Generate 1.6.0 EXE, run native Windows smoke, verify Authenticode,
   exact source commit, hash, installation and DB integrity.
7. Publish a real verified EXE and metadata to a stable download URL,
   then update the Wix download manifest/page; keep evaluation
   GAIA 1.5 intact until all tests pass.

No licence has been issued, Stripe subscriptions remain off and there
is **no released or downloaded Windows 1.6 executable**.
