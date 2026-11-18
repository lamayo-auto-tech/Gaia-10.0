# GAIA Windows | Stripe e Pix por CNPJ: base técnica isolada

Data: 18/11/2026. Base: feature/gaia-0.7-reconstrucao. Branch: fix/gaia-provider-foundation-20261118.

## Código efetivamente adicionado
- services/licensing/payment-provider-contract.mjs: cotações Windows autoritativas Starter 3990 / Pro 7990 / Studio 15990 centavos BRL, 30 dias, renovação manual, comparador conservador.
- services/licensing/stripe-windows-contract.mjs: parâmetros para Checkout Stripe TEST hospedado, mode payment, idempotência, URL HTTPS oficial, validação de webhook de corpo RAW via SDK e verificação de quatro leituras independentes de recebimento.
- services/licensing/pix-cnpj-contract.mjs: validação CNPJ, txid estável, payload padrão Pix Cobrança dinâmico para PSP sandbox e comparação de liquidação contra pedido e recebedor.
- tests/functional/windows-new-payment-contracts.test.mjs: testes de isolamento, preço, vinculação, rejeição de URL forjada, evento inválido, pagamento não liquidado, estorno e comprovante de imagem.

Estes módulos NÃO estão conectados à UI Electron ou rotas de cobrança, banco remoto, provedores financeiros ou emissão de licenças. Não fazem chamadas remotas nem criam pagamentos ou chaves Pix. Não habilitam live.

## Gatilhos de integração / bloqueios
1. P0-02: GitHub Actions falha em segundos e sem steps. Investigar conta, runner, permissões e billing no GitHub. Não é evidência de erro no código.
2. P0-07: preservar as três ordens PicPay uncertain, uma expired e o callback queued até conciliação autenticada; nenhuma limpeza SQL.
   Diagnóstico adicional de 18/11: a Edge Function callback grava na inbox e tenta POST autenticado imediato para /internal/reconcile, retornando estado enfileirado quando a consulta não é confirmada. Banco ainda registra 1 queued/attempts=0. pg_cron e pg_net não estão instaladas neste projeto (consulta pg_extension). Não há evidência de worker periódico processando essa fila. Antes de adicionar retry automático, validar credenciais do PicPay e investigar 403/404 para evitar cobrança ou licença incorreta.
3. P0-09: aprovisionar Stripe em TEST MODE, com segredos somente no backend, jamais no EXE, e migrar ledger por migration aditiva testada em cópia e rollback; mapear status/ambiente/owner/reference/charge com unicidade.
   Compatibilidade Pix CNPJ (2026): também aceitar formato alfanumérico (12 caracteres A-Z/0-9 e 2 DVs numéricos), módulo 11 usando ASCII menos 48; exigir uppercase canônico para DICT. Fonte Receita Federal: https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/julho/receita-federal-gera-o-primeiro-cnpj-em-formato-alfanumerico; formato Banco Central DICT: https://www.bcb.gov.br/content/estabilidadefinanceira/pix/API-DICT.html. Validade do DV não garante existência de chave registrada.
4. P0-10: webhook Stripe-Signature validado em payload RAW, inserção durável de event ID antes de ACK, worker com lease/retry e consulta independente do Stripe. Redirect de sucesso não prova pagamento.
5. P0-11: emissão Premium somente com recibo persistido, prazo vigente, tier correto, vínculo de identidade e dispositivo, idempotência e revogação segura.
6. P0-12: configurar CNPJ realmente registrado como chave Pix, nome empresarial, banco/PSP e sandbox; obter QR dinâmico do banco, confirmar por txid e EndToEndId, valor e recebedor. Sem API, revisão de extrato independente pelo operador. Screenshot jamais libera Premium.
7. P0-03/04/05/06: consertar db_connect com diagnóstico, testar instalador Windows, ICU, NSIS, banco local, DPAPI, upgrade e Free.
8. P0-17/18: publicar EXE HTTPS direto apenas após SHA-256, build.json, testes reais, licença homologada, aprovação explícita de live.

## Testes de aceite ainda necessários
Na árvore de trabalho oficial com Node 24/npm 11: npm ci; npm run contracts:check; npm run type-check; npm run lint; npm run format:check; npm run test:functional; npm run desktop:test; npm run desktop:build; smoke Windows nativo; Stripe TEST com testes de falha, 3DS, duplicidade, webhook repetido, estorno; PSP sandbox com Pix expirado, pendente, pago e devolvido.

Os testes localmente executados em Node 22 são somente isolados, não homologação de transação real ou release Windows. Stripe WEB mensal por workspace segue preservado.

STATUS: NO-GO comercial. Sem Stripe/PSP real homologado, sem licenças novas comprovadas, sem EXE atualizado e sem novo download autorizado.
