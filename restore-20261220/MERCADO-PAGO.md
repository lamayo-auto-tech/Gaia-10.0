# Mercado Pago — arquitetura e restauração prioritária

Data da verificação em leitura: 2026-12-20. Nenhuma configuração, preço, webhook ou pagamento foi alterado nesta sincronização.

## Regra comercial

- Português/Brasil: BRL via Mercado Pago.
- Inglês/internacional: USD via Stripe.
- Nunca exibir Mercado Pago no checkout EN e nunca Stripe no checkout PT.
- Não liberar acesso só pelo retorno do navegador. A liberação depende de confirmação/reconciliação no backend.

## Planos e SKUs PT/BRL

### Gaia Nemesis / Pandora One

| SKU | Plano | Preço PT | Cota principal |
|---|---|---:|---:|
| `free` | Free | R$ 0 | 10 chamadas no total |
| `starter` | Starter | R$ 39,90/mês | 50 chamadas/dia |
| `pro` | Pro | R$ 79,90/mês | 150 chamadas/dia |
| `studio` | Studio | R$ 149,90/mês | 400 chamadas/dia |

### Gaia Tax

| SKU interno | Plano | Preço PT | Cota principal |
|---|---|---:|---:|
| `tax_individual` | Individual | R$ 49,90/mês | 300 chamadas/dia |
| `tax_contador` | Contador | R$ 99,90/mês | 300 chamadas/dia |
| `tax_advocacia` | Advocacia | R$ 149,90/mês | 300 chamadas/dia |
| `tax_escritorio` | Escritório | R$ 299,90/mês | 300 chamadas/dia |
| `tax_empresarial` | Empresarial | R$ 599,90/mês | 300 chamadas/dia |

### Serviços avulsos PT encontrados no catálogo

`legendas20`, `calendario30`, `auditoria`, `relatorio`, `site_profissional`, `landing_page`, `loja_virtual`, `sistema_personalizado`, `ebook_profissional`, `documentos_pdf`, `planilhas_inteligentes`, `identidade_visual`, `automacao_processos`, `redacao_comercial` e `configuracao`.

Preços canônicos PT registrados: legendas R$ 19,90; calendário R$ 39,90; auditoria R$ 49,90; relatório R$ 29,90; site R$ 997; landing R$ 497; loja R$ 2.497; sistema R$ 3.500; e-book R$ 197; PDF R$ 97; planilhas R$ 197; design R$ 197; automação R$ 797; redação R$ 147; campanha R$ 99,90.

## Fluxo Nemesis/catálogo

1. Catálogo/checkout público é servido pelas Lambdas `gaia-nemisis-public-catalog` e `gaia-nemisis-public-checkout`.
2. O formulário cria solicitação com SKU, valor em centavos e versão do catálogo. O navegador não define preço livremente.
3. A oferta individual é persistida na tabela DynamoDB `gaia-nemisis-ofertas-v1`, localizada por hash SHA-256 do token da oferta.
4. Rotas públicas relevantes:
   - `GET /planos`
   - `GET /assinaturas`
   - `GET /contratar`
   - `POST /contratacao`
   - `GET /oferta/{token}`
   - `POST /oferta/{token}`
   - `GET /contratacao/{token}`
   - `GET /pagamentos/retorno`
5. Quando a oferta está pronta e paga, a página direciona para URL HTTPS do Mercado Pago gerada pelo backend/Pandora.
6. `/pagamentos/retorno` é apenas página informativa. Ela não concede entitlement.

## Webhooks Mercado Pago

Rotas no API Gateway:

- `POST /webhooks/mercadopago/live`
- `POST /webhooks/mercadopago/test`

Lambda: `gaia-nemisis-payment-ingress`.

Comportamento verificado no código:

- Valida formato do ID do recurso.
- Lê `x-signature` e `x-request-id`.
- Busca a chave de assinatura no SSM Parameter Store usando o nome indicado por `WEBHOOK_LIVE_PARAMETER` ou `WEBHOOK_TEST_PARAMETER`.
- Valida HMAC/assinatura antes de aceitar.
- Aceita tópicos `order`, `payment`, `subscription_preapproval` e `subscription_authorized_payment`.
- Ignora tópico não suportado com resposta controlada.
- Gera fingerprint idempotente por ambiente, tópico e manifesto.
- Envia evento para SQS FIFO usando `LIVE_QUEUE` ou `TEST_QUEUE`, `MessageGroupId` do recurso e `MessageDeduplicationId` do fingerprint.
- Marca verificação como `pending_provider_reconciliation`. Ou seja, webhook enfileira; reconciliador confirma no provedor antes do entitlement final.

## Fluxo Gaia Tax

Código principal já presente em `production-20261218/opt-gaia-tax-app/tax/`:

- `billing/mp_reconciler.py`: adaptador Mercado Pago, autenticação de webhook, conferência de collector e reconciliação.
- `billing/price_service.py`: preços, ofertas, idempotência e ordem dos planos Tax.
- `workers/mp_sync.py`: ciclo de reconciliação.
- `http/views.py` e `http/server.py`: páginas, workspace e entrada de assinatura.

API Mercado Pago usada pelo Tax:

- `https://api.mercadopago.com/preapproval`
- `https://api.mercadopago.com/preapproval/{pid}`

Variáveis necessárias, sem valores neste repositório:

- `GAIA_MP_ENV_FILE`
- `GAIA_TAX_MP_APP_ID`
- `GAIA_TAX_MP_COLLECTOR_ID`
- `GAIA_TAX_MP_WEBHOOK_SECRET`
- `GAIA_TAX_MP_WEBHOOK_SECRET_TEST`
- `MERCADO_PAGO_ACCESS_TOKEN`
- `MERCADO_PAGO_USER_ID` quando usado como fallback de collector no arquivo de ambiente.

Arquivo de ambiente esperado pelo código Tax: `/etc/gaia/secrets/mercadopago.env`. Recriar fora do Git, com permissão restrita, a partir do painel oficial Mercado Pago/cofre.

## Entitlement e cota

- Pagamento aprovado/reconciliado deve atualizar assinatura, plano, período, status e entitlement no banco.
- Cota é aplicada no backend por usuário/plano/assinatura, não só escondendo botão na interface.
- Free não reseta diariamente: 10 chamadas no total.
- Starter, Pro, Studio e Tax pago resetam por dia conforme tabela acima.
- Serviços avulsos precisam de pedido/entrega e limite próprios; não presumir cota ilimitada.
- Cancelamento, falha, chargeback, expiração ou preapproval pausado/cancelado devem revogar/rebaixar entitlement conforme regra do produto e registrar auditoria.
- Reprocessamento de webhook precisa ser idempotente: mesmo evento não pode duplicar assinatura, crédito, cota ou entrega.

## Reconfiguração em restauração

1. Restaurar domínio HTTPS e API Gateway/Lambdas antes de apontar webhook.
2. Recriar DynamoDB `gaia-nemisis-ofertas-v1`, filas SQS live/test e permissões IAM mínimas.
3. Recriar parâmetros SSM de assinatura live/test com valores obtidos no painel Mercado Pago. Não copiar valor para Git, chat ou log.
4. Configurar variáveis da Lambda somente com nomes/URLs de fila e nomes de parâmetros.
5. No painel Mercado Pago, apontar notificações live para `https://gaia.lamayoai.com/webhooks/mercadopago/live` e test para `https://gaia.lamayoai.com/webhooks/mercadopago/test`, se esse continuar sendo o desenho aprovado.
6. Configurar retorno para `https://gaia.lamayoai.com/pagamentos/retorno` somente como página informativa.
7. Restaurar `/etc/gaia/secrets/mercadopago.env` fora do Git e conferir collector/app sem imprimir segredo.
8. Subir reconciliadores Tax/Nemesis em modo leitura/teste primeiro.
9. Testar webhook test com assinatura válida e inválida, duplicidade, tópico ignorado e fila.
10. Testar compra test, retorno, reconciliação, entitlement, cota, cancelamento e reprocessamento.
11. Só então habilitar live. Não fazer cobrança real sem autorização explícita do proprietário.

## Reconciliação de pagamentos e assinaturas

- Reconciliar por ID de order/payment/preapproval, collector, SKU, valor, moeda, status, período e usuário/organização.
- Divergência de valor, moeda, collector ou SKU deve bloquear liberação automática e gerar alerta.
- Evento fora de ordem não pode rebaixar assinatura mais nova sem comparar timestamps/estado do provedor.
- Manter trilha: evento recebido, fingerprint, fila, consulta ao provedor, decisão, entitlement antes/depois e erro.
- Em desastre, exportar do Mercado Pago assinaturas/pagamentos e cruzar com banco restaurado antes de reabrir checkout.

## Lacunas

- Token, webhook secret, collector real e credenciais não estão neste repositório por segurança.
- Banco de usuários/assinaturas/entitlements e DynamoDB de ofertas precisam backup externo; Git não substitui.
- Configuração exata do painel Mercado Pago precisa ser conferida no painel oficial durante restauração.
- A primeira entrega real e o comportamento completo de todos os SKUs devem ser retestados após restauração.
