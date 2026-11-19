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


## Compatibilidade Stripe Billing 2026 e vínculo do checkout (continuação)

Confirmada uma mudança da API Stripe: a partir do modelo Basil de 2025,
`Invoice.payment_intent` e `Invoice.paid` deixam de ser garantidos na
representação moderna da fatura. O modelo de cobrança atual expõe a ligação
por `invoice_payments` (consulta `GetInvoicePayments`, filtro por invoice).
A versão anterior de `windows-stripe-subscription-ledger.mjs` retornava
`payment_unconfirmed` para toda fatura recente sem o campo antigo, mesmo
quando a cobrança estivesse liquidada.

Correções versionadas na branch 1.6:
- `services/licensing/windows-stripe-subscription.mjs`: valida a fatura
  paga pela condição `status=paid`, saldo zero, valor/moeda e identidade
  consistentes; aceita o caminho legado somente quando os identificadores
  correspondem; no Stripe 2026 exige InvoicePayment único com estado pago,
  modo TEST, valor e PaymentIntent coincidentes. Falha fechada em pagamentos
  parciais, duplicados, divergentes ou não capturados.
- `services/licensing/windows-stripe-subscription-ledger.mjs`: busca
  `stripe.invoicePayments.list({invoice,limit:2})` no servidor e confirma
  Stripe PaymentIntent + Charge; nunca usa o redirect para emitir licença.
- Método `associateCompletedCheckout(orderId)`: resolve por GET no Stripe
  a sessão reservada no PostgreSQL, valida metadados tenant/comprador/plano,
  modo TEST, assinatura ativa e titular do customer. Vincula IDs
  subscription/customer em transação com lock e pré-condições, sem criar
  outro checkout nem liberar Premium.
- `tests/functional/windows-stripe-subscription.test.mjs` cobre o formato
  moderno e alterações maliciosas. `windows-stripe-checkout-binding.test.mjs`
  cobre vínculo correto, metadata inválida, modo live, corrida de transação
  e flag desligada. Mocks da suíte de ledger atualizados.
- Testes registrados em `desktop/build.mjs` e workflows Windows.

**Validação realizada:** o PostgreSQL aceitou `EXPLAIN (COSTS OFF)` para
o UPDATE de vínculo `subscription_id` / `customer_id` com filtro por
ambiente TEST e estado pendente. Nenhum UPDATE foi executado; nenhum
pagamento foi criado; as suítes Node **ainda dependem de runner Windows**.

**Próximo elo necessário:** consumidor autenticado da inbox de webhook
que invoque `associateCompletedCheckout`, depois `reconcile`, gerencie
falhas, expiração e eventos de revogação e por fim permita o desafio de
licença TEST. Este componente ainda não está implantado. Nenhuma licença
Premium comercial pode ser ativada pelo caminho atual.


## Consumidor TEST de Checkout (nova etapa)

O componente `gaia-stripe-160-test-worker` foi versionado e implantado
como Supabase Edge Function (ACTIVE, v1). Processa **somente**
`checkout.session.completed` previamente recebido e persistido na inbox.

O processamento utiliza lease curta e `FOR UPDATE SKIP LOCKED` para
evitar que duas instâncias consumam o mesmo evento, revalida Session e
Subscription diretamente na API Stripe TEST e verifica o vínculo
entre pedido, cliente, tenant, plano e Price no PostgreSQL.
O resultado legítimo associa `stripe_subscription_id` e
`stripe_customer_id` ao pedido já reservado. Não cria uma nova
sessão, não captura pagamento, não marca fatura liquidada, não emite
licença e não habilita Premium.

**A função está desligada por padrão.** Condições necessárias para
um teste controlado em staging, todas definidas em segredo no servidor:

- `SUPABASE_DB_URL` fornecida pelo runtime do projeto.
- `GAIA_STRIPE_160_WORKER_SECRET` com valor aleatório forte,
  fornecido somente ao agendador/operador confiável.
- `GAIA_STRIPE_TEST_SECRET_KEY` como chave Stripe TEST com permissão
  limitada de leitura de Checkout Sessions e Subscriptions.
- `GAIA_STRIPE_160_TEST_WORKER_ENABLED=true` apenas quando webhook
  estiver assinando e gravando eventos de teste reais.

O acesso POST exige `Authorization: Bearer <worker-secret>` por HTTPS.
A configuração `verify_jwt=false` no gateway só é apropriada porque
a função exige seu próprio segredo de operador antes de consultar
eventos e o banco; não deve aceitar JWT anônimo ou origem de frontend.
Nenhum token é exposto nos arquivos versionados.

O endpoint está disponível em
`https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-stripe-160-test-worker`.

**Limitações:** o deploy ACTIVE não comprova chamadas HTTP, pagamento
Stripe TEST, idempotência sob concorrência real ou execução de job
agendado. A worker ainda não consome `invoice.paid`,
`invoice.payment_failed`, estorno, disputa e cancelamento. Esses
eventos continuam apenas na inbox e exigem outro processador de
conciliação/revogação antes de ativar cobranças.

Nenhum segredo foi adicionado nesta etapa, nenhum worker foi habilitado
e nenhuma licença foi concedida.


## Novo conciliador de faturas Stripe TEST (19/11/2026)

A função `gaia-stripe-160-test-invoice-worker` foi adicionada ao GitHub
(`supabase/functions/gaia-stripe-160-test-invoice-worker/index.ts`) e
implantada no Supabase **GAIA-Licensing-Sandbox** em sua versão 1, reportada
como **ACTIVE**, sem dependência do Vercel.

A rotina processará somente `invoice.paid` armazenado na inbox após
webhook assinado. Para cada evento, ela retoma a operação com lease
(`FOR UPDATE SKIP LOCKED`), lê novamente via API Stripe TEST a fatura,
`invoice_payments`, Subscription, PaymentIntent, Charge, Price e Checkout
Session e cruza identificadores do pedido, tenant, comprador e plano.

Somente se os campos forem consistentes, fará uma transação PostgreSQL
que registra a fatura de forma idempotente e atualiza o pagamento
`last_reconciled_at` e `paid_through`. A resposta retorna
`licenseIssued:false` e `premiumActivated:false`.
Ela **não emite licenças, não captura dinheiro, não cria assinaturas**
e não substitui a etapa P-256/Ed25519 de emissão validada.

**Ativação está fechada por padrão** e exige segredos privados no
Supabase: `GAIA_STRIPE_160_INVOICE_WORKER_ENABLED=true`,
`GAIA_STRIPE_160_INVOICE_WORKER_SECRET`,
`GAIA_STRIPE_TEST_SECRET_KEY` (somente TEST e permissões necessárias)
e `SUPABASE_DB_URL`. POST exige Bearer de operador confiável e o
endpoint não deve ser invocado por frontend ou pelo EXE Windows.
Nenhuma chave foi gravada em arquivos de código, no site ou no cliente.

Validações desta etapa: PostgreSQL aceitou **EXPLAIN sem execução**
para o claim de `invoice.paid` e para o INSERT idempotente em
`windows_stripe_paid_invoices`. O conector Supabase confirmou
`ACTIVE` v1. Não foi possível concluir um GET externo real porque
a rede de execução não conseguiu resolver o hostname; **não afirmar
teste de endpoint ou pagamento E2E**.

Ainda pendentes: ativação segura da configuração TEST, worker de
cancelamento/estorno/contestação e revogação, cron de consumo,
preços aprovados no Stripe TEST, desafio P-256 contra dispositivo
atestado e emissão assinada efetiva, testes Windows e EXE 1.6.
Manter PR DRAFT e o download público 1.5 inalterado.
