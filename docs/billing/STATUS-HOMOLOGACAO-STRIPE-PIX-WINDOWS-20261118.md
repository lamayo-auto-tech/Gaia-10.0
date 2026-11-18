# GAIA | P0-D: homologação financeira e Premium Windows
Data de auditoria: 18/11/2026. Branch: `fix/gaia-provider-foundation-20261118`. PR: #3.

## Estado real (não confundir com homologação externa)

**Implementado em código, NÃO conectado ao checkout público:**
- `windows-stripe-settlement.mjs`: consulta Stripe TEST por SDK autenticado, recupera Session, PaymentIntent, Charge e itens, verifica titular, plano, valor, moeda, estornos/disputas e ambiente. Somente então insere um recibo no PostgreSQL sob lock transacional e idempotência. A função não emite licença.
- `windows-premium-device.mjs`: reutiliza a mensagem `gaia-device-p256-v1` do sistema existente, desafia dispositivo previamente enrolado com chave P-256 atestada, exige assinatura válida, desafio não expirado e uso único, recibo `settled` e ordem `paid`. Só grava entitlement **na tabela de staging** se a transação inteira for válida. Não assina o token Windows nem é exposta por HTTP.
- `windows-premium-guard.mjs`: decide Free/Starter/Pro/Studio em leitura de staging, exigindo recibo sem estorno, pedido pago em TEST, membro ativo, dispositivo atestado e desafio consumido. Com feature flag desligada, libera apenas Free.
- `20261118_windows_provider_ledger_staging.sql`: agora inclui **cinco** tabelas privadas aditivas de TEST, incluindo desafios criptográficos vinculados ao usuário, tenant e pedido.
- `.github/workflows/windows-desktop.yml`: habilita um fluxo *Candidate-only* para PRs na branch de continuidade. Não executa publicação ou substituição automática do instalador público.

**Testado em Node 24.22.3:** `node --test tests/functional/*.test.mjs`, em sandbox isolado sem rede: **42 testes, 42 PASS, 0 FAIL**. A suíte cobre assinaturas P-256 reais com chaves efêmeras e mocks de Stripe e DB. Não é uma transação com o Stripe real em TEST.

**Testado em PostgreSQL 17 real do Supabase:** migration completa em esquema temporário `gaia_homolog_20261118_p0d`, dentro de `BEGIN/ROLLBACK`, com membro fictício, ordem fictícia, recibo, desafio e entitlement, checks de vínculo de valor/plano e RLS em cinco tabelas: **PASS**. Consulta posterior: **schema temporário ausente, zero novas tabelas Windows persistidas; quatro pedidos PicPay, zero entitlements legados e um callback queued preservados**.

## Impedimentos externos verificados

1. **Stripe TEST:** Conector tem apenas `Lamayo Publi` com `livemode=true`. Nenhum `sk_test_...` ou ambiente Stripe test conectado. Nenhuma cobrança criada, nenhum webhook Stripe real, nenhum recibo de PSP e nenhuma transação conciliada ao vivo. Não usar a conta live como sandbox. Conectar Stripe TEST por autorização segura e configurar os segredos no backend.
2. **Pix CNPJ:** Provedor bancário/PSP de homologação, chave CNPJ registrada, conta recebedora e credenciais de sandbox não estão configurados. Não gerar QR fictício como pagamento real e não liberar Premium por imagem de comprovante.
3. **Windows:** `Windows desktop installer` foi disparado em PR #3, mas o job não recebeu runner e terminou com **zero steps**, sem logs de instalação. Exemplo: https://github.com/keday49c/Gaia-10.0/actions/runs/44253950853. Nenhum EXE novo, hash de instalador ou smoke nativo obtido. Possíveis causas são limitações/billing/permissões de Actions, não comprovadas.
4. **PicPay:** No Supabase, `wallet_live_payment_controls.charges_enabled=true` e `prices_approved=true` continuam como antes. **Não foi desativado nesta execução**; a alteração deve ser coordenada com a conciliação do histórico e a migração de canal.
5. **Assinatura de licença GAIA:** Entitlement de staging não equivale ao token assinado pelo emissor existente. Faltam integração real do emissor, API autenticada, transporte do proof e guard no aplicativo. A UI antiga não foi alterada.

## Próximas etapas de aceite

- Liberar GitHub Actions e rodar `npm ci`, `npm run check`, `npm run test:functional`, `npm run desktop:test` e o workflow Windows Candidate, incluindo instalação/upgrade/desinstalação e preservação DPAPI/Postgres.
- Conectar Stripe TEST e executar uma compra de teste autorizada por Checkout hospedado (cartão de teste), webhook RAW assinado, consulta independente de sucesso e recebimento atômico no ledger. Repetir webhook/idempotência, 3DS/SCA, pendente, estorno, disputa e falhas.
- Conectar PSP Pix sandbox, confirmar Pix Cobrança dinâmico/txid, EndToEndId e liquidação independente no beneficiário registrado.
- Aplicar migration aditiva somente a staging com backup, revisão, rollback e restrições de permissão. Não tocar nos registros legados. Validar transações concorrentes e testes E2E com Postgres.
- Integrar desafio P-256 ao fluxo existente de inscrição/atestado de hardware e emissor de token; testar renovação, expiração, revogação, troca de dispositivo e Free por padrão.
- Verificar executável Windows do mesmo SHA, assinatura/SmartScreen quando possível, manifestos SHA-256, `build.json`, `windowsExecutionValidated=true` **apenas após teste real**. Só então disponibilizar download HTTPS direto no site.

**Critério comercial: NO-GO.** Nenhuma cobrança real, chave privada ou publicação de EXE foi realizada nessa rodada. A base `feature/gaia-0.7-reconstrucao` e a `master` permanecem preservadas. PR #3 continua draft.
