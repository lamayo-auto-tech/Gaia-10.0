# GAIA | Solicitação auditável de transferência de dispositivo

Data: 16 de novembro de 2026. Ambiente: `feature/gaia-0.7-reconstrucao` e Supabase sandbox.

## Situação: solicitação preparada, transferência de licença NÃO habilitada

A transferência automática ainda não existe. O usuário não consegue substituir o dispositivo licenciado apenas informando um novo hash. O antigo `deviceId` permanece vinculado durante toda a solicitação.

### O que foi implementado e validado

1. Migração `services/licensing/migrations/20261116_device_transfer_requests.sql` aplicada ao Supabase `mcyazcafcjefpqawepcy`. Tabelas privadas:
   - `gaia_licensing.wallet_device_transfer_requests`: origem, destino pretendido, status, solicitante, justificativa, horário de MFA.
   - `gaia_licensing.wallet_device_transfer_audit`: registro de evento e ator.
   - Índice parcial único impede mais de uma transferência ativa por tenant.
   - RLS habilitado e privilégios diretos revogados de usuários anônimos e autenticados.
2. `services/licensing/transfer-request.mjs` cria/cancela solicitações dentro de uma transação e audita as ações. Exige proprietário da conta, comprovação de MFA `aal2` recente (até 5 minutos), vínculo ativo e dispositivo de origem cadastrado, não revogado e associado a pedido pago confirmado. **Não executa o processo de transferência.**
3. `services/licensing/commerce-mfa.mjs` verifica criptograficamente o JWT do Supabase por chaves públicas assimétricas do endpoint `/auth/v1/.well-known/jwks.json`; exige `aal2`, `totp` em `amr` com timestamp recente, emissor/usuário/sessão/audiência corretos e confere vínculo de proprietário na base privada via `verifyBuyer`. JWTs HS256 legados falham fechados até a migração apropriada para chave assimétrica. Nunca confiar em `mfaVerified` fornecido por formulários.
4. `services/licensing/service.mjs` expõe rotas **opt-in e desativadas por padrão**:
   - `POST /v1/wallet/device/transfer/request`;
   - `POST /v1/wallet/device/transfer/cancel`.
   A resposta de criação diz `licenseMoved:false` e `requiresManualReview:true`.
5. `services/licensing/start.mjs` só registra esses handlers se `GAIA_WALLET_TRANSFER_REQUEST_ENABLED=true` e os controles preexistentes do sandbox, identidade verificada, prova de dispositivo e licenciamento estiverem configurados. A flag está em `services/licensing/.env.example` como **false**.
6. Teste SQL transacional: pedido inicial, bloqueio de pedido duplicado, cancelamento auditado, segunda solicitação permitida após cancelamento e manutenção do vínculo original. Finalizado com `ROLLBACK`.
7. Testes de Node e HTTP local: MFA ausente/antigo, token JWT assinado ES256 válido, token adulterado, chave errada, papel indevido, cadastro de dispositivo inválido, pedido simultâneo, auditoria, cancelamento, erros genéricos e ausência de alteração na licença.
8. Render: deploy `dep-dbtoko2fngtc739opblg`, estado **LIVE**; **84 testes aprovados, 0 falhas**. Isso não inclui acesso físico a TPM nem MFA TOTP com uma conta Supabase real.

### Etapas indispensáveis antes de permitir a troca

1. Configurar o Supabase Auth MFA TOTP no GAIA Windows e homologar enrolamento, confirmação, perda e recuperação do segundo fator.
2. Confirmar assinatura JWT **assimétrica** disponível no Supabase; se o projeto ainda usa HS256 legado, executar migração planejada de signing keys antes de habilitar os pedidos. Não copiar o JWT signing secret para o cliente.
3. Exigir validação confiável de **atestação TPM** da nova chave pública, com desafio do servidor. Não confiar apenas no campo `hardwareAttested` informado pelo Windows.
4. Criar interface administrativa de revisão e aprovação auditável, com autenticação do operador, antifraude e período mínimo/frequência de transferências.
5. Revogar sessão, chave e autorização do computador anterior e vincular a nova chave de forma atômica, preservando integridade da transação e auditoria.
6. Garantir que licenças emitidas **offline** reflitam revogação: o JWT atual pode valer até 72 horas sem rede. A troca não equivale à revogação instantânea no computador desconectado. O contrato e fluxo de ativação devem tratar explicitamente essa janela antes da comercialização.
7. Executar E2E em Windows 10/11 com TPM, sem TPM, clonagem, replay, relógio alterado e reinstalação, além do CI Windows e build assinado.
8. Completar PicPay real (OAuth, cobrança, webhook, conciliação e estorno), SMTP comercial, termos, privacidade, suporte, instalador público real e finalização jurídica.

**Portão NO-GO:** manter `GAIA_WALLET_TRANSFER_REQUEST_ENABLED=false`, `GAIA_WALLET_LICENSE_ENABLED=false` e cobranças desligadas até essas etapas estarem homologadas. Preservar GAIA 1.4.0 e a branch master.
