# GAIA Windows — PicPay Wallet de produção: ciclo de compra e acesso pré-pago

Data: 17/11/2026. Somente branch `feature/gaia-0.7-reconstrucao`.

## Entrega técnica

O par de credenciais PicPay **Wallet de produção** estava presente no
Supabase e um OAuth verdadeiro concluiu com sucesso no teste anterior.
Isso **não** homologa uma transação financeira, nem permite usar o mesmo
par para PicPay Link ou Checkout Recorrência.

A função HTTPS `gaia-wallet-live-gateway` (Supabase project
`mcyazcafcjefpqawepcy`) foi publicada. Implementação:
`supabase/functions/gaia-wallet-live-gateway/index.ts`.

- Login Supabase Auth verificado pelo backend; cadastro comercial cria
  vínculo privado com tenant somente para e-mail confirmado.
- Plano e valor são definidos EXCLUSIVAMENTE no servidor:
  Starter R$ 39,90, Pro R$ 79,90, Studio R$ 159,90
  por **30 dias pré-pagos**. NÃO há débito mensal automático.
- POST `/v1/wallet/checkout` exige consentimento explícito, termos,
  identificação do comprador, chave de idempotência UUID.
  O pedido é gravado em `wallet_orders` ANTES de qualquer POST ao
  PicPay; 1 tentativa por chave e 1 pedido pendente por tenant.
- O pagamento ocorre no checkout hospedado no PicPay.
- Callback `gaia-wallet-live-callback` valida `x-seller-token`,
  enfileira apenas pedidos conhecidos e solicita reconciliação ao
  gateway via chamada interna autenticada.
- GET do PicPay Wallet `/ecommerce/v2/payments/:referenceId/status` e
  `/ecommerce/v2/payments/:referenceId` são consultados com OAuth
  no backend. IDs, status, valores pagos e devolvidos devem concordar;
  pagamento não integral, recusa, estorno e chargeback NÃO ativam acesso.
- Reconciliação positiva grava `wallet_orders.status=paid`,
  `binding_verified_at`, observações imutáveis e cria/renova
  `wallet_entitlements` por 30 dias. Nova confirmação da mesma
  referência não estende prazo duas vezes. Reversão suspende o
  entitlement da referência correspondente.
- GET `/v1/wallet/my-subscription` retorna estado e validade do
  **entitlement online** ao comprador autenticado. A tela Windows
  mostra o plano e oferece `Verificar pagamento` para reconciliação.
- Uma autorização de acesso no servidor **NÃO é**, por si só,
  um token Ed25519 emitido para dispositivo TPM. A emissão
  criptograficamente vinculada a uma chave de hardware continua
  dependendo de atestado de dispositivo e do serviço de assinatura.
  Não afirmar que isso já está concluído.

## Termos e limites legais

Termos públicos no Wix:
https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/termos-contratacao.html

Identificadores declarados e registrados em `wallet_live_payment_controls`:
`gaia-wallet-2026.11.17` e `gaia-privacy-2026.11.17`.

Os valores de catálogo foram marcados como `prices_approved=true`,
mas `charges_enabled=false` foi mantido. Não existe conta de
comprador cadastrada nem transação real de pagamento, portanto não
há confirmação de liquidação, rollback ou ciclo completo ao vivo.
Antes de habilitar a cobrança comercial, completar a identificação
do fornecedor no contrato, testar com conta verificada e consumidor
consciente, confirmar callbacks e concessão real da licença, e garantir
suporte a reembolso, devoluções, chargeback e dispositivo.

## Novo Candidate Windows (distribuição de avaliação, sem assinatura)

A UI comercial é compilada somente se:
`GAIA_WINDOWS_BUILD_CHANNEL=candidate` e
`GAIA_CANDIDATE_COMMERCE_PREVIEW=true`, com
`GAIA_CANDIDATE_SUPABASE_PUBLISHABLE_KEY` do Supabase.
Nenhuma credencial privada do PicPay é embutida.
O app usa `https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway`
e Supabase Auth. Ele continua sem autorização de cobrar enquanto
`wallet_live_payment_controls.charges_enabled=false`.

O instalador Candidate é compilado no Render em Linux, não
assinado nem testado nativamente no Windows. Deve ser oferecido
somente como **avaliação** com nota de segurança; não deve
substituir o manifesto de versão assinada `website/release.json`,
nem sugerir homologação comercial já concluída.

## Testes e pendências finais

Staging Render passou inicialmente com 171 testes automatizados e
zero falhas, incluindo HTTP real do gateway para checagem de saúde,
negação de pedido anônimo e negação do conciliador sem service role.
Esses testes não incluem pagamento, cobrança ou licença real de
um cliente. O build Windows passou inicialmente por 38 testes de
contrato/TypeScript, com geração do NSIS em curso.

Para produção completa falta: validação da assinatura digital feita
pelo usuário, instalação nativa, teste de compra paga pelo usuário,
verificação PicPay e estorno, privacidade e identificação fiscal do
vendedor, emissão de token de licença assinado por dispositivo com
prova não exportável, monitoramento periódico de reversões e suporte.

Nenhuma cobrança foi criada no ambiente da conta no curso desta tarefa.
