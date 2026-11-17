# GAIA Carteira PicPay: validação segura após rotação das credenciais

Data: 17/11/2026. Incidente anterior: PicPay Wallet Ecommerce recusou GET dos pedidos antigos com HTTP 403, enquanto duas tentativas de cobrança permaneceram incertas. O operador substituiu os três segredos em Supabase Edge Secrets. **O simples salvamento dos segredos não comprova que a API os aceitou**.

## Diagnóstico implementado, sem criar cobranças

A partir do código [a31f3211e4de6ebce3e6bbeb2023c109a7dae46e](https://github.com/keday49c/Gaia-10.0/commit/a31f3211e4de6ebce3e6bbeb2023c109a7dae46e), a tela Conta de assinatura GAIA oferece **Testar conexão PicPay (sem cobrança)**.

1. Exige login comercial com e-mail confirmado e associação como owner ou billing_admin do tenant.
2. Aceita **GET /v1/wallet/connection-test**, sem dados de pagamento no corpo.
3. Desconsidera o token OAuth anterior, faz uma troca nova client_credentials com os valores atuais do servidor.
4. Procura por consulta SQL somente leitura a referência da última cobrança pertencente ao mesmo comprador e tenant.
5. Executa apenas **GET /ecommerce/v2/payments/{referenceId}/status** e **GET /ecommerce/v2/payments/{referenceId}**. Não devolve resposta do provedor, CPF, tokens, referência do pedido ou informações pessoais.
6. Retorna códigos estáticos de resultado; no máximo uma tentativa por tenant a cada 60 segundos por instância. Nunca executa POST de checkout, altera ledger ou emite licença.

## Interpretação dos resultados

- `WALLET_OAUTH_NOT_CONFIRMED`: o OAuth não confirmou as novas credenciais. Conferir client ID e client secret na Carteira E-commerce direta.
- `WALLET_API_ACCESS_DENIED`: OAuth aceito, mas GET da Carteira foi negado (401/403). Conferir homologação e autorização da modalidade para essa credencial.
- `WALLET_OLD_REFERENCE_NOT_VISIBLE`: OAuth aceito, mas uma consulta antiga retornou 404; **não** prova ausência de cobrança, nem autorização para criar outra.
- `WALLET_API_READ_CONFIRMED`: as duas consultas GET responderam 200. **Não** prova pagamento, status final, ou ativação.
- `WALLET_OAUTH_CONFIRMED_NO_ORDER`: autenticado, sem pedido do comprador para testar GET.
- `DIAGNOSTIC_RATE_LIMIT`: repetir após 60 segundos.

**Não testado aqui:** recebimento de callback com o `x-seller-token` novo, confirmação financeira real, crédito, reconciliação definitiva de pedidos incertos, licença assinada/vínculo TPM. Não envie segredos em prints, repositórios ou chat.

## Operação segura

1. Baixar novo Candidate com o botão de diagnóstico, conferir SHA-256 e instalar em Windows 11.
2. Entrar na conta comercial (não apenas conta local).
3. Clicar uma vez em **Testar conexão PicPay (sem cobrança)**, aguardar resposta, anotar somente código/mensagem.
4. **Não** pressionar Prosseguir para o PicPay nem gerar novo pedido antes de reconciliar as duas referências incertas.
5. Se OAuth falhar ou API negar GET, escalar ao PicPay com os horários e o código HTTP, nunca credenciais.
6. Somente depois de autorização de acesso e confirmação do estado dos pedidos, fazer uma homologação transacional separada, autorizada pelo proprietário, incluindo webhook, entitlement, dispositivo e licença.

Código servidor: `supabase/functions/gaia-wallet-live-gateway/index.ts`. Interface: `client/src/features/CommerceAccount.tsx`. Testes: `tests/functional/wallet-live-production.test.mjs`.

**Gate de lançamento:** Candidate ≠ versão comercial homologada. Não liberar Premium manualmente ou alterar estado financeiro por SQL sem comprovante externo autenticado.
