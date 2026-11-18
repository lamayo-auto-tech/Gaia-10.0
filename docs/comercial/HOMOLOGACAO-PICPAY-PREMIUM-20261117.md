# GAIA | Homologação de pagamento PicPay e acesso Premium
**Data de auditoria:** 17/11/2026 (horário de Brasília)  
**Branch:** `feature/gaia-0.7-reconstrucao`  
**Estado da homologação integral:** **PENDENTE DE TRANSAÇÃO REAL E ENSAIO WINDOWS**.

## Resultados confirmados

- O gateway `gaia-wallet-live-gateway` **v16 ACTIVE**, com código publicado igual ao código desta branch na data da auditoria, e a função callback `gaia-wallet-live-callback` **v7 ACTIVE**.
- Política privada: `charges_enabled=true`, `prices_approved=true`, termos `gaia-wallet-2026.11.17` e privacidade `gaia-privacy-2026.11.17`.
- Planos pré-pagos e sem recorrência automática: Free R$0, Starter R$39,90/30 dias, Pro R$79,90/30 dias e Studio R$159,90/30 dias.
- Banco em leitura: **3 pedidos incertos sem URL**, **1 pedido expirado**, **0 pedidos com binding de licença validado**, **0 direitos Premium ativos**; há **1 callback enfileirado, 0 tentativas de processamento**, e apenas observações do provedor `created` e `expired`.
- Não há usuários anônimos em `auth.users`, portanto **a compra real sem conta comercial ainda não foi demonstrada**. A ativação do sinalizador de novas compras no servidor também não foi confirmada por teste remoto.
- As quatro referências foram preservadas; nada foi excluído, refeito, marcado pago ou estornado automaticamente.

## Correções efetivamente implementadas

1. O GAIA oferece a contratação no Windows sem exigir e-mail/senha de empresa. A sessão anônima do comprador usa a identidade Supabase, persistida por DPAPI. A recuperação de compras **não depende** de novas vendas continuarem habilitadas.
2. Nome e CPF são verificados antes de reservar uma intenção financeira; o CPF usa formato e dígitos verificadores, tanto no Windows quanto no gateway. Essa validação **não confirma a identidade civil**.
3. O retorno externo PicPay é aberto com URL HTTPS validada e guarda para navegador. Pedidos abertos e incertos bloqueiam nova tentativa para o mesmo tenant.
4. Abertura do GAIA reconsulta **apenas** uma referência já pendente, sem criar nova cobrança, no máximo a cada cinco minutos por processo; erros mantêm o acesso Free.
5. `verifyDesktopPremium` consulta recibo do servidor por token e, somente após recusa 401 da rota de conta confirmada, tenta a rota de identidade anônima. Exige `status=active`, prazo futuro e plano suficiente.
6. `reconcile` somente marca como pago após duas leituras coerentes do PicPay (status + detalhes), mesmo referenceId, valor exato em centavos, zero estorno e status pago. Referências 403/404 não são tratadas como pagamento confirmado.
7. O callback só reconhece `x-seller-token` validado e aciona reconciliação com credencial interna; **não considera o corpo recebido prova de pagamento**.

## Testes executados nesta revisão (isolados, sem chamadas de cobrança)

| Cobertura | Resultado | Evidência |
| --- | ---: | --- |
| Autorização online Premium (mock HTTP) | **9/9** | Código real de `server/src/http/desktop-freemium.ts` exercitado |
| Leitura consistente do recibo PicPay (mock HTTP) | **8/8** | Código real do gateway v16 exercitado |
| CPF válido, inválido e dígitos trocados | **9/9** | Código de `validCpf.ts` exercitado |
| Publicação de função financeira | **Conferida** | Supabase v16 ativo e igual ao fonte |
| Build e teste instalado Windows | **Não executados** | GitHub Actions sem execução de etapas em `run 44213291197` |
| Compra real + callback + Premium Starter/Pro/Studio | **Não comprovados** | Sem recebimento/entitlement real na base |

Os testes automáticos adicionados à branch ficam em `tests/unit/cpf.test.ts`, `tests/functional/wallet-provider-receipts.test.mjs` e `tests/functional/wallet-live-production.test.mjs`. A **execução completa do CI não está comprovada** enquanto os runners GitHub Actions não iniciarem.

## Critérios para marcar a homologação de ponta a ponta como aprovada

1. **Windows:** instalar um build cujo SHA-256 corresponda ao commit revisado; abrir, reiniciar e preservar a identidade DPAPI. Não usar um Candidate antigo.
2. **Comprador:** testar sign-in anônimo Supabase com uma sessão nova controlada e CPF de teste permitido pelo provedor; comprovar `guestCheckoutEnabled=true` apenas em ambiente controlado.
3. **Transação real consentida:** o titular aprova expressamente uma cobrança de um plano (Starter R$ 39,90) com valores e comprador reais, usando a página hospedada PicPay. Não simular sucesso no banco.
4. **Recibo:** consultar `GET /ecommerce/v2/payments/{referenceId}/status` e os detalhes independentes; confirmar `paid` e valor exato. Um callback sozinho nunca autoriza Premium.
5. **Persistência e licença:** verificar no banco `wallet_orders.status=paid`, `binding_verified_at` preenchido e `wallet_entitlements.state=active` com `active_until` futuro.
6. **Autorização:** Starter deve liberar apenas endpoints Starter; Pro/Studio devem continuar bloqueados. Expirado, estornado, chargeback, referência errada ou serviço de licenciamento indisponível **não** liberam acesso.
7. **Resiliência:** reiniciar GAIA e reconfirmar acesso; reconciliar duplicadamente a mesma referência sem estender o período de 30 dias duas vezes.
8. **Retentativa de callbacks:** tratar a entrada atualmente `queued` e comprovar processamento do lote sem criar cobranças extras. Sem um worker/reprocessamento comprovado, a aprovação operacional fica suspensa.
9. **Distribuição:** somente depois dos testes, disponibilizar um executável aprovado por HTTPS no site e registrar checksum, commit, assinatura e aprovação. O site atual não declara venda homologada.

## Impedimentos e segurança

O gateway possui credenciais do provedor somente no Supabase, não no frontend. Não registrar respostas sensíveis nem credenciais. Não ativar licenças por atualização manual de banco. Não apagar pedidos incertos até conciliação financeira. O registro de `charges_enabled=true` **não é** evidência de transação, licença ou operação de Pix/cartão disponível para todos os clientes.

O PicPay distingue o produto Wallet de outras APIs de Checkout; usar contratos da Carteira:
- [Aceitando pagamentos na Wallet](https://developers-business.picpay.com/wallet/checkout/guides/accepting-payments)
- [Consulta do status de pagamento](https://developers-business.picpay.com/wallet/checkout/guides/order-status)
- [Autenticação Wallet](https://developers-business.picpay.com/wallet/checkout/authentication)

**Decisão de release:** sem acesso Premium pago confirmado nem instalador Windows testado, **não publicar versão comercial homologada nem afirmar que já está vendendo**.
