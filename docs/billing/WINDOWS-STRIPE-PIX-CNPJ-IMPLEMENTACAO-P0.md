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

## Execução complementar: ledger e reserva conservadora (18/11/2026)

- Migration **somente na branch**: `services/licensing/migrations/20261118_windows_provider_ledger_staging.sql`; quatro tabelas privadas adicionais (`windows_provider_orders`, `windows_provider_webhook_inbox`, `windows_provider_receipts`, `windows_provider_entitlements`), sem alterar ou apagar tabelas PicPay. Os recibos e direitos possuem vínculos compostos com mesmo comprador, tenant, plano, provedor, ambiente e valor; a licença exige identificador de dispositivo.
- Teste 1 no Supabase `GAIA-Licensing-Sandbox`: executar a migration DDL com `BEGIN` e `ROLLBACK` explícito passou. Teste 2: verificar quatro tabelas com RLS, sem concessões a `anon`/`authenticated`, e índices críticos; passou.
- Teste 3: esquema temporário `gaia_ddl_validation2`, comprador fictício, pedido Stripe TEST fictício, chave de idempotência repetida rejeitada, segundo recibo rejeitado, direito fictício associado ao recibo existente; passou. Transação revertida. Consulta de controle confirmou esquema temporário ausente e **zero tabelas novas aplicadas no schema financeiro real**.
- Módulo `services/licensing/windows-provider-orders.mjs`: disabled por padrão; valida identidade Auth fornecida pelo backend, membership, termos, preços e criação do pedido TEST sob o mesmo advisory lock usado no PicPay. Pedidos PicPay unresolved bloqueiam novas compras; referências idempotentes são recuperadas sem nova cobrança. Fluxo de criação é somente reserva no banco, sem Stripe/PSP. Finalização de uma tentativa já iniciada não depende da flag de *novas* vendas.
- Testes isolados locais: `node --test tests/functional/*.test.mjs`, **21/21 PASS** no Node.js 22.16.0. A nova suíte de pedidos usa pool PostgreSQL falso (não é teste de banco real). A suíte oficial Node 24 permanece sem runner GitHub; não declarar homologação.
- Verificação pós-teste do projeto: quatro ordens PicPay históricas, zero entitlements e um callback queued preservados. Não há pagamento ou licença Premium novos.
- Cuidado de integração: não vincular `windowsProviderOrderStore` a rotas, UI ou billing live antes de aplicar migration versionada em staging com backup/rollback, testar transações concorrentes reais, Stripe test API, Pix PSP e callbacks assinados. A versão web Stripe assinatura mensal permanece independente.

**Resultado:** base de persistência preparada, ainda não implantada. NO-GO comercial.

## Continuação P0-C | 18/11/2026: webhook inbox e inspeção financeira

- Novo módulo `services/licensing/windows-provider-inbox.mjs`: recebe **somente** eventos Stripe TEST com assinatura autenticada pelo SDK, registra `event_id`, `event_kind` e `provider_object_id` sem armazenar dados pessoais nem payload bruto; duplicatas utilizam `ON CONFLICT DO NOTHING`, preservando eventos já concluídos. O processamento recebe lease transacional com `FOR UPDATE SKIP LOCKED`, reentrada após 5 minutos e contador de tentativas com backoff limitado. Nenhuma operação concede acesso Premium.
- Migration de staging atualizada para adicionar `provider_object_id` no inbox; a migration permanece **não aplicada** fora de ensaios reversíveis.
- Novo módulo `services/licensing/windows-stripe-reconcile.mjs`: usa somente consultas autenticadas do SDK de Stripe TEST (`checkout.sessions.retrieve`, `listLineItems`, `paymentIntents.retrieve`, `charges.retrieve`) e vincula sessão, cliente lógico, plano, valores, estornos, disputa e ambiente. Pagamento pendente, referência inválida, estorno e falha de provedor não concedem Premium. A inspeção é **read-only** e não persiste recibos nem emite licenças.
- Testes: 27 casos Node.js **24.22.3**, 27 aprovados, 0 falhas, em sandbox isolado sem rede (Vercel Sandbox sem acesso externo). Comando: `node --test tests/functional/payment-provider-contract.test.mjs tests/functional/windows-new-payment-contracts.test.mjs tests/functional/windows-provider-orders.test.mjs tests/functional/windows-provider-inbox.test.mjs tests/functional/windows-stripe-reconcile.test.mjs`. Dados de Stripe e do banco nos testes são mocks; não são transações financeiras reais.
- PostgreSQL Supabase: a migração integral foi ensaiada numa transação descartável com esquema temporário, evento sintético, duplicidade, lease e RLS; passou e foi seguida por `ROLLBACK`. Consulta posterior confirmou **0 tabelas windows_provider_% novas no schema privado real**, ausência do esquema temporário e dados legados inalterados (4 pedidos, 0 entitlements, 1 callback queued).

**Limites:** Não há Stripe em TEST MODE conectado, PSP Pix por CNPJ autenticado, API de criação/recebimento real, serviço de reconciliação implantado, emissão Premium vinculada a recibo, validação Windows nativa ou instalador publicado. GitHub Actions ainda sem execução de steps. Esta etapa não autoriza cobrar clientes.

**Próximas verificações obrigatórias:** corrigir runner GitHub; configurar chaves Stripe TEST em backend isolado; aplicar migração em staging explicitamente aprovado (com backup/rollback); implementar worker que compara consulta independente, persiste recibos e aciona entitlement transacional com prova de dispositivo; testes de repetição/concorrência e revogações; validar executável Windows e só então publicar em HTTPS.
