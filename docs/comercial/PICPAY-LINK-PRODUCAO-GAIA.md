# GAIA | Cobrança real via PicPay Link de Pagamento (17/11/2026)

> **STATUS: CÓDIGO PREPARADO, NÃO ATIVADO.**
> Nenhum pagamento real foi iniciado nem recebido.
> A integração PicPay Link de Pagamento é diferente de Checkout
> Recorrência e de Wallet Ecommerce. Nunca reutilizar chaves entre
> produtos sem confirmação do próprio PicPay.

## Caminho para cobrança real

O PicPay Link de Pagamento API oferece links de checkout para PIX,
cartão e carteira PicPay. O endpoint de **produção** é
`POST https://ecommerce-api.svc.picpay.com/v1/paymentlink/create`.
O OAuth real é
`POST https://ecommerce-api.svc.picpay.com/oauth2/token`.
O ambiente de teste desse **produto** utiliza
`https://api.ms.qa.limbo.work`. A API Checkout de Recorrência utiliza
outro host e credenciais próprias.

O código está em:
- `services/licensing/picpay-payment-link.mjs`: cliente servidor
  sandbox/produção, OAuth com cache e concorrência, valores fixados no
  catálogo, verificação do link da resposta e bloqueio de escrita sem
  aprovação explícita. **Não emite licenças**.
- `supabase/functions/gaia-picpay-link-gateway/index.ts`:
  gateway HTTPS com autenticação Supabase, e-mail confirmado, vínculo
  tenant/owner/billing_admin, confirmação dos termos, limite por tenant,
  registro privado no Postgres **antes** de chamar a API do PicPay.
  Requisição ambígua nunca é repetida automaticamente. Falha incerta
  exige reconciliação humana, evitando cobrança duplicada.
- `services/licensing/migrations/20261117_picpay_paymentlink_production_gate.sql`:
  pedidos privados `gaia_licensing.picpay_link_orders`, chave de
  idempotência por comprador, índice de um pagamento aberto por tenant,
  RLS ligado e nenhum acesso público.
- `client/src/features/CommerceAccount.tsx`:
  fluxo de pagamento **avulso**, com aviso de que não há renovação
  automática, aceite explícito e redirecionamento para
  `https://link.picpay.com/p/...` somente se o servidor aprovar.

## Variáveis secretas e chaves de ativação

Essas configurações são lidas SOMENTE no Supabase Edge, não no
executável e não no site. Não enviar seus valores pelo chat.

- `SUPABASE_URL` e `SUPABASE_ANON_KEY`: identidade do usuário no
  Supabase Auth; `SUPABASE_DB_URL`: conexão privada para Postgres.
- `GAIA_PICPAY_LINK_PRODUCTION_CLIENT_ID` e
  `GAIA_PICPAY_LINK_PRODUCTION_CLIENT_SECRET`: credenciais
  **Link de Pagamento - API** (produção), separadas de Wallet e Checkout.
- `GAIA_PICPAY_LINK_TERMS_VERSION` e
  `GAIA_PICPAY_LINK_PRIVACY_VERSION`: versões oficiais aprovadas
  e apresentadas no executável.
- `GAIA_PICPAY_LINK_PRICES_APPROVED=true`: aprovação expressa da
  lista de preços do GAIA.
- `GAIA_PICPAY_LINK_OAUTH_DIAGNOSTIC_ENABLED=true`: permite a um
  titular comercial autenticado verificar OAuth de produção sem criar
  cobrança, em `POST /v1/paymentlink/verify-oauth`.
- **Apenas após homologação**:
  `GAIA_PICPAY_LINK_PAYMENT_MODE=production` e
  `GAIA_PICPAY_LINK_PRODUCTION_CHARGES_ENABLED=true`.
  Até lá a função retorna `paymentsEnabled=false` e pedidos de
  cobrança são recusados, mesmo que as chaves já estejam presentes.

### Pontos de segurança ainda a homologar

1. Validar autenticação OAuth com a credencial existente **do produto
   Link de Pagamento**. A existência da função Edge e de variáveis
   declaradas no código não prova credenciais presentes ou corretas.
2. Confirmar com o PicPay se `max_payment_quantity=1` no request
   é aceito e **aplicado** pelo gateway. O código exige que o campo
   `maxPaymentQuantity` retornado seja igual a 1. Se a API não suportar
   pagamento único dessa maneira, a aplicação bloqueia a entrega do
   link e a modalidade deve ser ajustada antes de produção.
3. Homologar retorno seguro de link Pix, cartão e carteira, com
   documentos/condições legais do negócio e preço do plano.
4. **Webhook específico de Link de Pagamento criado, publicado e
   DESATIVADO por padrão:** `gaia-picpay-link-webhook` em
   `https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-picpay-link-webhook`.
   A função verifica o token exclusivo do PicPay no cabeçalho
   `authorization`, exige `event-type: TransactionPaymentMessage`,
   valida status `PAYED/REFUNDED/PARTREFUNDED`, vincula a um pedido
   conhecido por `paymentLinkId` e registra eventos deduplicados na
   tabela privada `gaia_licensing.picpay_link_webhook_inbox`.
   Exige `GAIA_PICPAY_LINK_PAYMENT_MODE=production`,
   `GAIA_PICPAY_LINK_WEBHOOK_ENABLED=true` e
   `GAIA_PICPAY_LINK_WEBHOOK_TOKEN` gerado pelo PicPay.
   Falta homologar evento PicPay REAL e a consulta independente da
   transação/estorno para decidir licença ou revogação. Um webhook
   isolado **nunca** ativa licença.
5. Implementar vigência de licença, reembolso, contestação,
   expiração e cancelamento/transferência de dispositivo. Cobrança
   avulsa NÃO renova sozinha.
6. Alterar a configuração de build do GAIA Windows para apontar ao
   novo gateway, por meio de `VITE_GAIA_LICENSING_API_URL`, habilitar
   `VITE_GAIA_COMMERCE_ENABLED` e `VITE_GAIA_COMMERCE_CHECKOUT_ENABLED`
   **somente após aprovação**, incluir URL e versões dos termos:
   `VITE_GAIA_APPROVED_TERMS_VERSION`,
   `VITE_GAIA_APPROVED_PRIVACY_VERSION`,
   `VITE_GAIA_APPROVED_LEGAL_URL`.
   O exe ainda exige homologação nativa e assinatura.
7. Se o banco for usado para produção, separar operação/segredos/
   observabilidade do sandbox para não confundir pedidos reais
   com testes. Não ativar a chave real no projeto de sandbox sem
   essa separação e um plano de recuperação operacional.
8. Abrir o checkout apenas por clique do cliente na interface.
   Não autorizar cobrança silenciosa, não gerar transação no
   simples login e não armazenar cartões no GAIA.

## Fonte oficial

- OAuth Link: https://developers-business.picpay.com/payment-link/docs/authentication
- Criar link: https://developers-business.picpay.com/payment-link/docs/api/create-charge
- Webhook Link: https://developers-business.picpay.com/payment-link/docs/webhook
- Sandbox Link: https://developers-business.picpay.com/payment-link/docs/sandbox/setting_up
- Checkout Recorrência: https://developers-business.picpay.com/checkout/docs/api/recurrency

**Fato de homologação:** Nenhum OAuth de produção, cobrança real, callback
PicPay, assinatura ou emissão de licença foi confirmado por esta entrega.
