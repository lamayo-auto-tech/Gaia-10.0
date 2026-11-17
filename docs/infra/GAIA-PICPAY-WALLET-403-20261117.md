# Incidente GAIA PicPay Wallet: HTTP 403 na consulta de pedidos

Data: 2026-11-17. Backend Supabase project mcyazcafcjefpqawepcy, Edge Function gaia-wallet-live-gateway.

## Evidência verificada

- Cadastro comercial: POST /v1/account/enroll, HTTP 201.
- Consulta de assinatura: GET /v1/wallet/my-subscription, HTTP 200.
- Tentativa de criação de pedido: POST /v1/wallet/checkout, HTTP 503 (causa original do POST no provedor não documentada nos logs dessa versão).
- Banco: dois pedidos Starter com estado uncertain, ambos sem payment_url ou provider_intent_created_at, sem paid_at ou reconciled_at.
- Banco: zero wallet_entitlements, zero wallet_provider_status_observations, zero wallet_callback_inbox até esta inspeção.
- Supabase Function logs em 20:13-20:14 UTC: **GAIA_WALLET_RECONCILE_PROVIDER_HTTP status 403** e **details 403**. Houve resposta HTTP Forbidden da API PicPay tanto na consulta de status quanto nos detalhes. OAuth havia sido configurado e a solicitação chegou ao provedor, mas o acesso ao recurso foi recusado.
- O registro interno wallet_oauth_state=confirmed apenas comprova teste de token prévio. **Não** comprova acesso aos recursos de pagamento nem sucesso de cobrança.

## Proteções necessárias

- **Não remover o bloqueio antidupla cobrança no cliente** por causa de 403. Um pedido uncertain pode ter sido criado remotamente mesmo sem confirmação HTTP e só pode ser encerrado após verificação autenticada e inequívoca.
- Não alterar manualmente wallet_orders para paid/expired e não criar wallet_entitlements sem recibo real.
- Não emitir licença ligada a TPM nem liberar Premium por estado inserido manualmente.
- Não efetuar novo checkout com a mesma conta/tenant enquanto houver pedido uncertain.

## Alterações desta rodada

- Gateway v7: caso a API PicPay responda 401/403 durante GET do pedido, retorna exclusivamente o código estático PROVIDER_AUTHORIZATION_DENIED ao comprador autenticado, com HTTP 503, mantendo o pedido e a regra de reconciliação. Logs continuam sem URLs, CPF, tokens e payloads.
- UI: botão permanece bloqueado por pedido existente e, ao clicar em Atualizar status, a tela mostra aviso claro da recusa 403 e recomenda ao suporte revisar habilitação da Carteira PicPay Ecommerce e as credenciais do servidor.
- Teste estático de regressão protege o mapeamento, a não alteração dos pedidos e a proibição de retry automático.
- Nova compilação Windows Candidate pelo Render iniciada com o commit e15fe3a049e0dd23955522ac64c8086e054d198f. **A compilação e a homologação nativa precisam ser confirmadas separadamente.**

## Próxima intervenção dependente do PicPay

1. No Painel Lojista do PicPay, conferir se a modalidade **Carteira PicPay Ecommerce** para integração direta está habilitada e homologada para a conta correta. A variante **Plug-ins e Plataformas**, o **Checkout** e o **Link de Pagamento** exigem credenciais diferentes.
2. Verificar correspondência exata da integração Wallet a client_id, client_secret e x-seller-token guardados apenas em Supabase Edge Secrets. Não revelar valores em prints, mensagens, repositórios ou executáveis.
3. Se já estiver habilitada, solicitar ao suporte PicPay que explique HTTP 403 nos recursos GET /ecommerce/v2/payments/{referenceId} e /status sob OAuth da mesma conta, citando horários em UTC (20:13-20:14 em 17/11/2026), sem compartilhar tokens ou dados de compradores.
4. Com permissões corrigidas, consultar os **dois** referenceId antigos via provedor e verificar que não há cobrança/pagamento, ou conciliar status real. Só depois avaliar desbloqueio para novas tentativas, com aprovação explícita do proprietário.
5. Em teste financeiro controlado autorizado, comprovar pedido, paymentUrl, pagamento efetivo, callback assinado, verificação do valor, entitlement pago, reversão/estorno e vínculo de dispositivo com TPM hardware atestado e licença assinada. Testes mock não substituem o ciclo real.

Documentação de referência:
- https://developers-business.picpay.com/wallet/checkout/authentication
- https://developers-business.picpay.com/wallet/checkout/guides/order-status
- https://developers-business.picpay.com/wallet/checkout/guides/notifications

**Status comercial: BLOQUEADO**, aguardando autorização do provedor e validação de ponta a ponta. A versão Candidate pública serve só para avaliação; checkout real não está homologado.
