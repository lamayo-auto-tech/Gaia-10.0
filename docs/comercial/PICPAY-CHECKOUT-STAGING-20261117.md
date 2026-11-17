# GAIA | PicPay Checkout Recorrência: homologação de pagamento e licença

**Revisado em 17/11/2026.** Ambiente de trabalho estritamente SANDBOX.
Documentação técnica da branch `feature/gaia-0.7-reconstrucao`.
Não publicar esta página de engenharia no site comercial.

## Situação real

- Nenhum cliente de licenciamento, pagamento Wallet ou assinatura Checkout
  foi criado no Supabase GAIA-Licensing-Sandbox no levantamento de hoje.
- Não há evidência de autenticação OAuth com um par real de credenciais
  **PicPay Checkout Sandbox**. Os arquivos históricos de credenciais
  de contestações não comprovam acesso a essa modalidade.
- Não existe cobrança real, assinatura renovada ou licença concedida
  pelo PicPay nesta integração. Qualquer sucesso em testes automatizados
  usa respostas simuladas do provedor; não é homologação transacional.
- A página comercial pública não ativa checkout. As assinaturas devem
  ser oferecidas **no GAIA Windows** após homologação de licença/pagamento.

## Implementado na branch e no Supabase (sem cobranças)

1. Cliente `services/licensing/checkout-recurrence-sandbox.mjs`:
   OAuth `client_credentials` somente em
   `https://ecommerce-api.svcp.ppay.me/oauth2/token`, cache e lock
   para reduzir autenticação concorrente. Plano com preço fixado pelo
   servidor, leitura de assinatura, cancelamento e assinatura somente
   quando flags explícitas habilitarem mutações de sandbox. Dados de cartão
   devem ser tokenizados na interface oficial, sem PAN/CVV no backend.
2. `checkout-recurrence-workflow.mjs`:
   aceita somente titular validado com vínculo de tenant e termos legais
   aprovados, registra o intento ANTES do POST e nunca repete uma criação
   ambígua, evitando cobrança duplicada.
3. Banco privativo: tabelas `checkout_recurrence_subscriptions`,
   `checkout_recurrence_events`,
   `checkout_recurrence_webhook_inbox`,
   `checkout_recurrence_charge_observations` e
   `checkout_recurrence_charge_receipts` em `gaia_licensing`.
   RLS habilitado, sem políticas de leitura pública, revogação de privilégios
   anon/authenticated, sem CPF/cardholder/cvvs/segredos. Migrações aplicadas
   apenas ao projeto de sandbox GAIA.
4. Supabase Edge Function `gaia-checkout-webhook-sandbox`:
   `https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-checkout-webhook-sandbox`
   (HTTPS, sem query). `verify_jwt=false` proposital para
   notificações do PicPay sem JWT; compara em tempo constante o token
   próprio em `Authorization` antes de ler o corpo; exige
   `event-type: TransactionUpdateMessage`. Salva somente identificadores
   e status **não confiáveis** para reconciliação. Retorna 503
   `WEBHOOK_DISABLED` por padrão até segredos/flag de sandbox válidos.
5. `checkout-recurrence-reconciliation.mjs`: cruza dados de
   `GET /subscriptions/:id` com a assinatura/valor previamente salvos.
   `getChargeReceipt` consulta `GET /sandbox/v1/charge/:merchantChargeId`
   com OAuth e exige o mesmo identificador de charge, valor integral,
   `chargeStatus=PAID`, transação de crédito paga, zero devolução,
   sem status de chargeback/cancelamento/refund. Registra recibos como
   observações autenticadas e **mantém `licenseActivated=false`**.
   Uma captura inicialmente paga pode sofrer estorno, exigindo
   monitoramento e revogação posteriores.

## Para executar OAuth real, sem revelar as chaves no chat

No Painel Lojista PicPay, vá a **Integrações > Teste Checkout API**,
gere credenciais `client_id` / `client_secret` específicas da modalidade.
**Não use** credenciais de chargeback, Wallet ou produção como se fossem
Checkout sandbox.

No Supabase GAIA-Licensing-Sandbox > Edge Functions > Secrets, configurar:
- `GAIA_COMMERCE_MODE=sandbox`
- `GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_ID`
- `GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_SECRET`
- `GAIA_CHECKOUT_OAUTH_OPERATOR_KEY` (segredo aleatório 43–128 chars)
- `GAIA_CHECKOUT_OAUTH_SANDBOX_PROBE_ENABLED=true` somente para testes

A função `gaia-checkout-oauth-sandbox-probe` exige uma chamada POST
operadora com `x-gaia-probe-key` e somente informa `AUTH_CONFIRMED`
após uma resposta real do PicPay. O token OAuth não é devolvido.

## Configuração do webhook, somente DEPOIS do teste de OAuth

O PicPay documenta **Ajustes > Meu checkout > URL de notificação**.
A URL deve ser HTTPS, sem query parameters e não usar IPv4.
Ao configurar a URL, o PicPay gera um token único de webhook.

- Guardar esse token em
  `GAIA_PICPAY_CHECKOUT_SANDBOX_WEBHOOK_TOKEN` (cofre Supabase).
- **Somente após** confirmação do token, em ambiente de sandbox,
  definir `GAIA_CHECKOUT_WEBHOOK_ENABLED=true`.
- Verificar recebimento/duplicidade/erros na tabela privada,
  sem ativar licenças por webhook.
- **Não expor** qualquer segredo no repositório, executável Windows,
  site estático, documentação ou mensagens de chat.
- A função usa `SUPABASE_DB_URL` configurada pela plataforma para
  conexão SQL restrita a um pool e SSL, sem endpoint RPC público.

## Requisitos para cobrança e assinatura comercial

1. Credenciais Checkout de sandbox reais e OAuth confirmado.
2. Cadastro de planos homologados com preço, ciclo, tributos, parcelas,
   termos de recorrência e consentimento explícito.
3. Testes com assinaturas verdadeiras de **sandbox** e webhooks
   recebidos com o token configurado; casos de rejeição, reprocessamento,
   timeout, duplicidade, estorno total e parcial e chargeback.
4. Reconciliação automática/agenda, política de vencimento e tolerância,
   revogação de licenças por estorno e cancelamento, autenticação do
   cliente, histórico financeiro e exportação de comprovantes.
5. Emissão de licença assinada somente após recibo financeiro vinculante
   e estado vigente. O recebimento de evento `PAID` sozinho é
   **insuficiente**; o GET do Checkout pode reportar `PAID` com
   `refundedAmount>0`.
6. GAIA Windows assinado digitalmente, validado em execução nativa e com
   atualização comercial homologada antes de publicar o download.
7. Somente então configurar as credenciais **de produção** e habilitar
   cobranças reais mediante autorização e contrato com o PicPay.
   Não se deve trocar a URL de sandbox por uma URL de produção por engano.

## Fontes oficiais

- Checkout OAuth:
  https://developers-business.picpay.com/checkout/docs/authentication
- Recorrência:
  https://developers-business.picpay.com/checkout/docs/api/recurrency
- Assinatura específica e cobranças:
  https://developers-business.picpay.com/checkout/docs/api/find-subscription
- Buscar cobrança e reembolso parcial:
  https://developers-business.picpay.com/checkout/docs/api/find-charge
- Autenticação do webhook:
  https://developers-business.picpay.com/checkout/docs/webhook
- Supabase Edge DB:
  https://supabase.com/docs/guides/functions/connect-to-postgres

**Nenhuma credencial secreta consta deste documento.**
