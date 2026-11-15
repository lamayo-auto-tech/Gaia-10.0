# GAIA: PicPay Empresas, integração sandbox e licenciamento

Atualizado em 2026-11-15. A decisão comercial é **PicPay Empresas para Pix e cartão**, não Stripe nesta fase. Fonte principal: prompt mestre do projeto e [API Pix PicPay](https://developers-business.picpay.com/pix/docs/api/charge-pix).

## Estado implementado
- `picpay-pix-sandbox.ts`: credenciais OAuth client_credentials em memória de backend; criação de **cobrança Pix em sandbox somente** via `POST /sandbox/v1/charge/pix`; consulta autenticada via `GET /sandbox/v1/charge/{merchantChargeId}`; validação de estorno, valor e identidade de transação Pix no resultado da consulta.
- `picpay-webhook.ts`: valida token de notificação e extrai apenas a referência da cobrança. Não marca nenhuma assinatura como paga.
- Testes de transporte simulado: Pix de teste, validação de dados, resultado ambíguo sem repetição automática e recusa de liberação por respostas incompatíveis.
- A primeira publicação de site Wix é **estática** e não recebe credenciais, CPFs, dados de cartão nem webhooks. O GAIA Windows está com informação sobre os meios pretendidos, não com checkout ativo.

## Contratos e limites oficiais
- Para uma cobrança Pix individual, o PicPay documenta `paymentSource=GATEWAY`, `merchantChargeId` único, dados de comprador e dispositivo, `transactions[].amount` em centavos e `pix.expiration`. A resposta contém a string de QR Code, mas **não prova pagamento**.
- A renovação recorrente documentada em [Checkout/Recorrência](https://developers-business.picpay.com/checkout/docs/features/recurrency) usa **cartão de crédito**. O fluxo Pix individual por QR Code **não** equivale a débito mensal automático.
- A documentação de [webhook](https://developers-business.picpay.com/pix/docs/webhook) exige URL HTTPS sem query parameters e token de autenticação secreto. Mesmo webhook autenticado não é suficiente: o backend deve consultar a cobrança e reconciliar seu lançamento.

## Bloqueios antes de venda real
1. Aprovação comercial dos nomes, valores e limites de Free, Starter, Pro e Studio; os preços da vitrine são **estimativas**, não contratos ativos.
2. Confirmar habilitação do produto de recorrência por cartão na conta PicPay Empresas. Adotar checkout oficial sem manusear número/CVV do cartão no GAIA.
3. Provisionar serviço de pagamentos/licenças remoto (não a hospedagem estática Wix). Guardar Client ID/Secret e token de webhook em gestor seguro de segredos do ambiente.
4. Criar tabelas e contratos de API para ledger financeiro, workspace, plano, período, idempotência e eventos; persistir referência **antes** de chamar POST de cobrança. Nenhum cliente do browser pode definir preço livremente.
5. Configurar HTTPS para webhook e conferir autenticação, origem, status final e possíveis reentregas; consultar PicPay via API e conciliar com valor, referência, cliente e período antes de ativar entitlement.
6. Testar cancelamento, atraso, expiração, estorno, chargeback, duplicidade, sem rede, versão Windows offline e migração sem perder dados.
7. Validar credenciais reais **do sandbox** apenas por mecanismo de segredos. Não enviar chaves ou documentos pelo chat nem versioná-los.
8. Publicar produção e liberar cobrança **somente após homologação e autorização expressa**.

**Segurança:** não houve solicitação real nem homologação de transação nesta alteração. Os testes são simulados localmente, sem dados de cliente reais.
