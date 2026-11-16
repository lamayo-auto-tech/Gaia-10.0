# GAIA: Carteira PicPay E-commerce (integração direta)

Checkpoint 2026-11-16. Esta modalidade é DISTINTA de Link de Pagamento API, Pix Gateway/Checkout e Contestações.

## Estado verificado
- Carteira E-commerce habilitada pelo operador no PicPay Empresas; três segredos informados como cadastrados em Supabase Edge Secrets, sem acesso de leitura dos valores.
- Nomes usados exclusivamente para carteira: `GAIA_PICPAY_WALLET_CLIENT_ID`, `GAIA_PICPAY_WALLET_CLIENT_SECRET`, `GAIA_PICPAY_WALLET_SELLER_TOKEN`.
- Projeto Supabase dedicado `GAIA-Licensing-Sandbox` (`mcyazcafcjefpqawepcy`).
- Função `gaia-wallet-oauth-probe` implantada, ACTIVE, com `verify_jwt=false` na configuração atual. Seu controle de acesso depende da chave operacional forte `x-gaia-probe-key`, mantida apenas no cofre; o endpoint não fornece tokens em suas respostas. Código em `supabase/functions/gaia-wallet-oauth-probe/index.ts`.
- Autenticação real AINDA NÃO VERIFICADA. Ferramentas de gestão do Supabase não expõem valores dos Edge Secrets nem endpoint para invocar a função com credenciais.
- O verificador é estritamente OAuth, sem pagamentos, callbacks, persistência de tokens ou liberação de licenças. Exige operador com `x-gaia-probe-key` correspondente ao segredo separado `GAIA_WALLET_OAUTH_PROBE_KEY`, `GAIA_COMMERCE_MODE=sandbox`, `GAIA_WALLET_OAUTH_PROBE_ENABLED=true` e autorização adicional `GAIA_WALLET_OAUTH_PRODUCTION_ENDPOINT_APPROVED=true`. Essas flags NÃO são credenciais do PicPay; não usar o segredo de Contestações.
- A autenticação Wallet pode atingir endpoint de PRODUÇÃO para o OAuth, mas não cria pedidos. A documentação Wallet informa que não há sandbox de testes de integração; qualquer teste transacional deve ser planejado separadamente com aprovação explícita e controle financeiro.

## Fluxo planejado, ainda inativo
1. Backend privado obtém Bearer via POST `https://api.picpay.com/oauth2/token` (client_credentials); tokens nunca vão para web/desktop.
2. Após compradores autenticados e planos aprovados, persistir pedido/valor/plano/tenant/período/idempotência ANTES de criar cobrança; criar pedido Wallet com referenceId exclusivo e callbackUrl HTTPS.
3. Callback Wallet recebe `x-seller-token` e corpo `referenceId` + `authorizationId`. Comparar token em tempo constante, validar entrada, deduplicar e enfileirar reconciliação. Não confiar no callback nem emitir licença nesse ponto.
4. Backend consulta GET `https://api.picpay.com/ecommerce/v2/payments/{referenceId}/status` com token Bearer. Apenas após conferir pagamento final, valor, cliente e referência persistida, efetuar transição idempotente no ledger e emissão de licença.
5. `created`, `analysis`, `authorized` ou estados desconhecidos NÃO liberam licença. `refunded` e `chargeback` suspendem novas emissões. Revogação de licenças offline tem atraso até expiração do token.
6. Planos Free, Starter, Pro e Studio aparecem apenas no desktop; contratação paga fica desabilitada até autorização, integração completa e testes. Não modificar release Windows 1.4.0 ou publicar instalador não homologado.
7. Site Wix distribui o arquivo executável real após publicação do binário em storage/CDN. Não distribuir a partir do repo privado como link público.

## Teste manual da autenticação sem expor segredos
- Somente após aprovação específica para consultar o endpoint OAuth real, configurar temporariamente `GAIA_WALLET_OAUTH_PROBE_ENABLED=true` e `GAIA_WALLET_OAUTH_PRODUCTION_ENDPOINT_APPROVED=true` diretamente em Supabase Edge Secrets. `GAIA_COMMERCE_MODE=sandbox` sozinho **não** isola esse endpoint.
- No Supabase, abra Edge Functions > gaia-wallet-oauth-probe > Test.
- Método POST; corpo `{}`; header `x-gaia-probe-key` com a chave operacional Wallet EXISTENTE, inserida diretamente no painel. Não compartilhar o segredo por chat. A versão atual da função não exige JWT na plataforma, mas exige essa chave de operador; isso deve ser revisto antes de uma eventual homologação comercial.
- Esperado `OAUTH_CONFIRMED` com 200 apenas se a API aceitar credenciais. Se `SECRETS_NOT_CONFIGURED`, conferir nomes no painel. Se `OAUTH_NOT_CONFIRMED`, investigar logs classificados e permissão do PicPay sem publicar detalhes.
- **Não** é necessário renovar qualquer chave. O teste de autenticação não cria cobrança nem emite licença, mas contata uma API **real** do PicPay. Ao concluir, desativar ambas as flags de diagnóstico (`false`). Não habilitar operações transacionais.

## Segurança e bloqueios
- **Não implementado:** callback Wallet público, reconciliação transacional Wallet, compra pública, vínculo ao usuário, provisionamento de licenças pagas, renovação, cancelamento, distribuição desktop atualizada.
- O fluxo Pix sandbox existente em `services/licensing` NÃO usa estas credenciais Wallet. Nunca substituir `GAIA_PICPAY_SANDBOX_*` pelos segredos Wallet nem compartilhar o `x-seller-token` no executável.
- Supabase Edge Secrets são visíveis a código backend das funções; nunca retornar valores ou tokens e jamais enviar ao chat.
- Antes de autorizar compras, testar recuperação, webhooks duplicados, mudanças de status, estornos, desligamento de rede, autenticação e auditoria completa.

Fontes oficiais:
- https://developers-business.picpay.com/wallet/checkout/authentication
- https://developers-business.picpay.com/wallet/checkout/guides/notifications
- https://developers-business.picpay.com/wallet/checkout/guides/order-status
- https://developers-business.picpay.com/wallet/checkout/resources/api-reference
