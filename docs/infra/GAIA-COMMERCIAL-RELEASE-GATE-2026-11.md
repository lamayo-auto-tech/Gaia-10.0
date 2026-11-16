# GAIA — release gate commercial / candidacy (16 Nov 2026)

## Implemented on feature/gaia-0.7-reconstrucao
- Supabase Auth buyer verification, email confirmation requirement and private tenant membership.
- Transactional first-tenant self-enrollment with no caller-supplied role or tenant ID; dedicated Supabase account_memberships schema.
- Desktop account signup, login, email recovery OTP and optional PicPay checkout form, behind deployment flags.
- PicPay Wallet OAuth token, creation of payment intent, callback inbox, authenticated status and full-detail reconciliation, partial refund/chargeback handling, scheduled sweeps.
- Private, audited-by-schema customer/device binding; max one computer per commerce tenant.
- Ed25519 license signing, pay-period check and offline token bounded at 72h.
- Dedicated CI security tests and a Windows candidate build workflow. Candidate is **not a released Windows installer**.
- Electron permits only official `https://app.picpay.com/checkout/` links in system browser.
- All payment/commerce flags remain **off** by default.

## Verified this session
- SQL migration for unique verified buyer self-enrollment applied.
- Database unique partial index present and no customer/payment records manufactured.
- Pure business-logic checks: accepted matching payment, rejected bad amount, wrong reference, refunded amount and missing buyer.
- GitHub files have been read back. Automated CI runs **not confirmed**; GitHub commit status exposed only Vercel, and those checks do NOT prove Windows installer or financial integrations.
- Vercel team access forbidden until its owner approves connector permission.
- Container cannot clone the private repository from Github (no DNS/network). A Windows exe cannot be built or verified in that container.

## Blocking release criteria (MUST complete before payment enablement)
1. Confirm Supabase Auth email confirmation, SMTP and recovery OTP template with actual messages, URL redirects and device recovery. Do not send signup emails automatically to real customers for testing without controlled test accounts.
2. Validate all three PicPay Wallet secrets server-side with OAuth (read-only); verify endpoints and provider contract. No live charges without explicit activation and safe test amount approvals. Wallet E-commerce exposes a production API rather than isolated sandbox.
3. Provision an HTTPS public backend with TLS, authentication, CORS allowlist for the actual desktop runtime, trusted rate limiting, durable Postgres connection, secrets manager, monitoring, audit and maintenance plans.
4. Validate all CI tests, lint, typecheck, browser UI, real Windows installer functionality and mandatory smoke installation/uninstallation; verify SHA-256 and code signing, and plan rollback.
5. Harden the one-device claim with OS-protected device key / anti-clone proof and reviewed device-transfer procedure. Database unique binding alone cannot prevent a copied device identifier from being reused on another machine.
6. Verify plan renewal semantics; PicPay Wallet individual payment does not by itself provide guaranteed automatic recurring billing; implement renewal reminders or explicit recurring product contract. Manual payments should be labeled as manual.
7. Test authorization, callbacks, payment detail mismatch, partial refunds, chargebacks, concurrent activations, idempotency, DB migrations and replays.
8. Compile candidate `.exe` from a tagged, reviewed source snapshot, sign and validate on Windows, then publish **the actual executable file** on the official GAIA website, never a link to the private repository.
9. Only after criteria 1-8 pass, and the owner explicitly approves commercial activation, set backend flags for checkout/payment + frontend build flags. The existing GAIA 1.4.0 remains unchanged until a new version is verified.

## Currently disabled flags
```env
GAIA_COMMERCE_IDENTITY_ENABLED=false
GAIA_COMMERCE_ACCOUNT_ENABLED=false
GAIA_WALLET_CALLBACK_ENABLED=false
GAIA_WALLET_LIVE_APPROVED=false
GAIA_WALLET_CHECKOUT_ENABLED=false
GAIA_WALLET_LICENSE_ENABLED=false
VITE_GAIA_COMMERCE_ENABLED=false
VITE_GAIA_COMMERCE_RECOVERY_OTP_ENABLED=false
VITE_GAIA_COMMERCE_CHECKOUT_ENABLED=false
```

## Security / privacy
- Never put a PicPay client secret, seller token, Supabase service_role, JWT signing private key, or DB URL with password in the client, code, or logs.
- Validate actual ownership from Supabase authenticated user and private memberships, never from editable user_metadata.
- A paid status alone never grants a license.
- Do not trust the user's machine clock to determine financial validity.
- Existing offline licenses may remain usable until the signed token expires, even after refund or revocation.

## Nova verificação de infraestrutura e código — 16/11/2026
- Acesso administrativo ao projeto Vercel `gaia-10-0` (`prj_6FdnCVPS4tgEm03fe3cPmfIGhmYW`) restabelecido neste conector. Deployment de preview de commit `9dd0d966e267cecd9be25aa60a1176dbb138fa45` no status `READY`, **não** um backend seguro de licenças e **não** produção comercial.
- Projeto Vercel é `vite`, possui domínio verificado `gaia10vercel.app` e consulta não descriptografada de environment variables retornou coleção vazia. Nenhuma credencial deve ser copiada para a interface web.
- GitHub Actions: arquivos de workflow de segurança e instalador candidato existentes, porém o conector forneceu `workflow_runs: []` para os commits consultados (consulta do conector limitada a runs de PR). Isso **não comprova aprovação de testes** nem build do Windows.
- `wallet-create-payment.mjs` reforçado: o `paymentUrl` recebido deve pertencer ao host `app.picpay.com`, usar HTTPS e caminho `/checkout/`. Outros links são rejeitados.
- `tests/functional/wallet-checkout-url.test.mjs` cobre domínio falso, caminhos incorretos, HTTP e credenciais embutidas em URL. Teste adicionado ao workflow por wildcard, mas falta resultado de execução.
- `client/src/features/CommerceAccount.tsx` inclui botão de atualização da assinatura do servidor e exige autenticação, sem ativar licença só pelo retorno do checkout.
- Checagem Supabase isolado: `wallet_orders=0`, `wallet_callback_inbox=0`, `account_memberships=0`, `wallet_device_bindings=0`. Não há pagamentos ou compradores reais criados neste processo.
- Pendente: deploy HTTPS para serviço de licenças com credenciais no servidor, configuração SMTP e callback, validação real PicPay (sem cobrança), homologação funcional end-to-end e geração/publicação de EXE verdadeiro. Não habilitar as flags até conclusão.
