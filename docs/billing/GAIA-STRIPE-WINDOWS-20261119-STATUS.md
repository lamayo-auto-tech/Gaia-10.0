# GAIA Windows | Stripe mensal: implementação e bloqueios (19/11/2026)

## Escopo real, sem antecipar lançamento

Branch: `feature/gaia-windows-stripe-checkout-test-20261119` a partir da distribuição Windows 1.5.0.
Objetivo: pagamento mensal por cartão via Stripe Checkout hospedado no navegador externo, com
Free padrão, confirmação financeira independente e liberação Premium exclusivamente por
licença assinada e vinculada ao usuário/dispositivo.

**Estado: integração em desenvolvimento / NO-GO comercial.** Nenhum cartão foi cobrado,
nenhuma assinatura Stripe foi criada e nenhuma licença foi emitida nesta etapa.

## Código versionado

- `desktop/checkout-url.mjs`, `desktop/main.mjs`: allowlist exata de
  `https://checkout.stripe.com/c/pay/...` para abrir o sistema de pagamento
  no navegador. A UI não coleta números de cartão.
- `client/src/features/StripeWindowsCheckout.tsx` e
  `client/src/features/PlanBenefits.tsx`: painel de contratação mensal Stripe
  adicionado, com flag **desligada por padrão**, aceite de termos, seleção
  Starter / Pro / Studio, tentativa idempotente e recusa de URL não confiável.
  Se o servidor TEST não confirmar `checkoutEnabled=true`, nenhum checkout abre.
- `client/src/features/guestWalletSession.ts`: a sessão de teste Stripe é
  segregada da permissão de novas cobranças PicPay. Um usuário do GAIA só é
  inscrito durante intenção explícita de compra.
- `services/licensing/windows-stripe-subscription.mjs`: contrato de Checkout
  `mode=subscription`, preço mensal BRL obtido de Price TEST, webhook RAW
  assinado, leitura independente de Session, Subscription, Invoice, Price,
  PaymentIntent, Charge e line items. Faturas canceladas, pendentes, divergentes,
  estornadas ou disputadas são rejeitadas.
- `services/licensing/windows-stripe-subscription-ledger.mjs`: preparação de
  inbox durável idempotente de webhooks e reconciliação independente de faturas
  em transação PostgreSQL. Por segurança, `enabled=false` por padrão;
  **não contém rota HTTP de produção nem libera licenças.**
- `services/licensing/windows-stripe-subscription-orders.mjs`: reserva de pedidos
  TEST por tenant com `pg_advisory_xact_lock` compartilhado com PicPay,
  membership `owner/billing_admin`, verificação independente do Price no
  Stripe TEST, consentimento legal, idempotência, recusa de pedidos legados
  pendentes e estado `needs_review` após falha incerta. O módulo não está
  exposto por rota HTTP pública; flag `checkoutEnabled=false` por padrão.
- `tests/functional/windows-stripe-order-gates.test.mjs`: casos negativos
  contra criação sem autorização, Price em modo live, consentimento ausente,
  ausência de configuração e tentativa de chamar Stripe/banco quando a
  feature está desativada. Adicionado ao portão pré-build Windows,
  **sem afirmar execução de CI** enquanto a quota permanecer bloqueada.
- `tests/functional/windows-stripe-subscription.test.mjs`: regressões
  para preço, ambiente TEST, autenticação, URL, webhook e fatura.
  `desktop/build.mjs` passa a exigir essa suíte no pré-build.
- `scripts/build-and-publish-windows-blob.mjs`: flags Stripe TEST
  explicitamente desligadas no Candidate público.

## Supabase: migration realmente aplicada em TEST

Projeto `GAIA-Licensing-Sandbox` (`mcyazcafcjefpqawepcy`), Postgres 17.
Migration versionada em
`migrations/20261119_windows_stripe_subscriptions_test.sql`,
aplicada via Supabase com sucesso como
`gaia_windows_stripe_subscriptions_test_20261119`.

Tabelas privadas aditivas:
1. `gaia_licensing.windows_stripe_subscription_orders`
2. `gaia_licensing.windows_stripe_webhook_inbox`
3. `gaia_licensing.windows_stripe_paid_invoices`
4. `gaia_licensing.windows_stripe_signed_entitlements`

Quatro RLS habilitados, sem políticas diretas para usuários anônimos ou
autenticados e com privilégios revogados. O aviso `rls_enabled_no_policy`
é **intencional** para tabelas de backend que não devem ser lidas
diretamente pelo cliente. Verificação posterior: **0** pedidos Stripe,
**0** faturas, **4** pedidos legados PicPay preservados e **0** licenças legadas.
Nenhuma tabela financeira histórica foi apagada.

## Impedimentos externos efetivamente verificados

1. **Stripe TEST não disponível nesta conexão.** A conta conectada
   `Lamayo Publi` só é apresentada como `livemode=true`. Não utilizar credenciais
   de produção para testes; o conector não expôs uma identidade test-mode.
   Sem credenciais TEST, Price recorrente em TEST, webhook TEST assinado
   e transação de teste, não existe homologação financeira.
2. **Backend HTTP de assinaturas ainda não implantado.** A UI espera
   `/v1/stripe/test-subscription/status` e
   `/v1/stripe/test-subscription/checkout` numa API autenticada.
   A existência de contratos e tabelas NÃO torna essas rotas disponíveis.
   É necessário ligar Auth/membership, reserva idempotente, criação de sessão,
   worker durável da inbox e reconciliação de assinaturas.
3. **Emissão real de licença Premium não ligada.** O ledger de faturas
   não é uma licença. Falta executar desafio P-256 com hardware atestado,
   armazenar token assinado por emissor privado, verificar no desktop,
   renovar/revogar assinaturas e nunca habilitar pelo redirect do navegador.
4. **Novo executável do HEAD não compilado.** A tentativa de novo deployment
   do projeto `gaia-win15-artifact-build` em Vercel retornou HTTP **402**
   com `api-deployments-free-per-day` e prazo informado pela API
   `retryAfter=86400`. O assistente não modificou billing nem criou projeto
   alternativo para contornar o limite.
5. **GitHub Actions ainda falha com 0 steps** nas verificações anteriores.
   Sem smoke Windows 10/11 nativo, assinatura Authenticode ou aprovação de
   distribuição comercial.

## Binários e site: não confundir versões

- **Candidate oficial atual**: commit fonte `4acc0c40601c502d97b6a6a235f4e1301342e95d`,
  `gaia-1.5.0-candidate-4acc0c40601c-windows-x64.exe`,
  SHA-256 `49abc33b7603ebbd32c9eb0df15cd5b8020d06f74978a7f4d4962a1e42ab5e8c`,
  disponível em `https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/baixar.html`.
  Stripe não operacional nesse binário.
- **Compilação intermediária verificada no Vercel**: commit `8efd2c15ff78e3e13f2a018551c93689646398b2`,
  EXE `gaia-1.5.0-candidate-8efd2c15ff78-windows-x64.exe`,
  156886546 bytes, SHA-256
  `b4523228364b0c644504b42f919431f5a2e43201d577b5d995a2cd0d65ae831c`.
  Apenas a alteração de URL permitida no Electron; não substitui a
  versão oficial nem contém todos os novos arquivos da branch.
- **Nenhum EXE gerado do HEAD desta branch** no momento desta auditoria.
  O site Wix **não foi alterado** para evitar anunciar funcionalidades
  não testadas ou substituir arquivo validado por um inexistente.

## Critérios de aceite para liberar cobrança e site

- Conectar Stripe **TEST** ao GAIA com segredos protegidos e registrar
  três Prices recorrentes oficiais BRL; não colocar chaves Stripe no
  GitHub, Vite, navegador, logs ou instalador.
- Publicar rotas autenticadas e webhook com validação RAW; aplicar travas
  de compra duplicada, verificar preço/planos e idempotência com Postgres;
  inspecionar chaves e domínio de origem/retorno.
- Executar E2E real com cartões de teste, 3DS, falha, webhook repetido,
  renovação, estorno, disputa, cancelamento e acesso Free sem compra.
- Unir recibo confirmado ao emissor de licença assinado com prova
  de dispositivo, expiração, renovação e revogação. Testar o cliente Windows.
- Depois que Vercel e/ou GitHub Actions estiverem liberados, gerar EXE
  do commit final, executar testes nativos, obter SHA-256 e assinatura,
  verificar GET integral por HTTPS e SOMENTE ENTÃO atualizar
  `website/download-channel.json` e a página Wix sem trocar sua URL.

Este documento é estado técnico auditável, não promessa de cobrança ativa.
