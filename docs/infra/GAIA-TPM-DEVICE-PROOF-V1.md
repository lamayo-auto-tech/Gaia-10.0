# GAIA Windows — protocolo de prova de dispositivo P-256 (fase de desenvolvimento)

**Status:** implementação de armazenamento e verificação no backend concluída e testada, mas **NÃO HOMOLOGADA PARA PRODUÇÃO**. O módulo de licença paga continua desligado. Não há inscrição pública de dispositivos, atestação de hardware validada nem integração do assinador nativo Windows.

## Componentes existentes

- `services/licensing/device-proof.mjs`: gera desafio aleatório de 256 bits e verifica uma assinatura ECDSA P-256; exige conta verificada, tenant, pedido pago e comprovado e chave previamente cadastrada com atestação confirmada.
- `gaia_licensing.wallet_device_keys`: chave pública por tenant e dispositivo. Não oferece API de autopreenchimento. `hardware_attestation_verified_at` deve ser registrado somente após verificação confiável de atestação, nunca por autodeclaração do cliente.
- `gaia_licensing.wallet_device_challenges`: identificador, tenant, pedido, dispositivo, nonce, expiração e consumo. Os desafios vencem após três minutos e são consumidos atomicamente no PostgreSQL. RLS habilitado, sem leitura pública.
- `services/licensing/wallet-license.mjs`: antes de vincular e emitir, exige `deviceProof` e um verificador confiável do servidor. O serviço iniciado por `services/licensing/start.mjs` ainda não injeta um verificador homologado e, por isso, **não habilita a emissão paga**.

## Formato da mensagem assinada

UTF-8, linhas separadas por byte LF (0x0A), sem newline final:

1. `gaia-device-p256-v1`
2. `challengeId` UUID
3. `tenantId` UUID
4. `referenceId` UUID do pedido
5. `deviceId` hash hexadecimal de 64 caracteres
6. `nonce` base64url sem padding, 43 caracteres
7. `expiresAt` UTC ISO 8601 com milissegundos, fornecido pelo servidor

Assinar **SHA-256** desses bytes com **ECDSA P-256** e enviar `signature` no formato **IEEE-P1363 (r||s; exatamente 64 bytes, 86 caracteres base64url)**. O backend verifica a chave pública **SPKI DER** em base64, obtida de um processo de provisionamento confiável. A chave privada nunca deve ser transmitida.

## Implementação Windows ainda necessária (bloqueio comercial)

1. Criar uma chave persistente **não exportável** via Windows CNG / Microsoft Platform Crypto Provider, sob TPM. Suportar somente hardware atestado; sem fallback silencioso para Software KSP.
2. Extrair somente o material público (SPKI DER), e obter/provar evidência de atestação vinculada à chave e ao hardware. Uma chave comum ECDSA P-256 sem atestação **não basta** para afirmar proteção contra clonagem.
3. No backend, autenticar o comprador e vincular a chave pública verificada a tenant e dispositivo único com transação auditada. Implementar endpoint de inscrição apenas após revisão de autenticação e hardware.
4. O Windows deve obter um desafio do servidor e pedir ao TPM que assine o hash, sem exportar a chave. Enviar `challengeId` e assinatura P1363 à API autenticada; o backend consome o nonce somente se a assinatura, o dispositivo e o pedido estiverem válidos.
5. Integrar `deviceProof.verifyAndConsume` ao emissor de licenças, com nonce de uso único e tratamento de disponibilidade/retry. **Não** criar atalho em que a ausência de prova concede uma licença.
6. Para transferência de computador: exigir autenticação reforçada do titular; registrar solicitação e aprovação; revogar chave antiga e licenças ativas do dispositivo anterior; atestar nova chave; impedir transferência repetida sem auditoria e controles de frequência.
7. Testar em Windows 10/11 com TPM real: hardware sem TPM, cópia de diretório, replay, assinatura de outra máquina, relógio alterado, expiração, reinstalação e perda do equipamento. Validar instalador e assinatura Authenticode em runner Windows.

## Critérios de aceite

- Nenhuma licença paga emitida sem prova assinada vinculada a chave atestada.
- Mesma assinatura/desafio não pode ser aceita duas vezes.
- Uma chave de outro computador não autoriza o mesmo `deviceId`.
- Novo dispositivo jamais sobrescreve autorização do antigo sem revogação/transferência auditável.
- Nenhum segredo ou chave privada do TPM sai do Windows, banco ou logs.
- Bateria de testes no Render é útil, mas **não substitui um teste real do TPM no Windows**.

Referências técnicas:
- https://learn.microsoft.com/en-us/windows/security/hardware-security/tpm/how-windows-uses-the-tpm
- https://learn.microsoft.com/en-us/windows/win32/seccertenroll/cng-key-storage-providers
- https://nodejs.org/api/crypto.html


## Implementação Windows Candidate: 16/11/2026

- Novo helper experimental `desktop/tpm-signer.ps1`: usa .NET CNG com **Microsoft Platform Crypto Provider**; pede chave P-256 persistente e sem exportação privada; exporta apenas a chave pública SPKI DER e assina com ECDSA/SHA-256, IEEE-P1363 de 64 bytes.
- `desktop/tpm-device.mjs`: adaptador seguro de subprocesso PowerShell, sanitização de erros, verificação estrita do provedor, chave pública P-256 e identificador calculado por SHA-256(SPKI DER). Nenhum fallback para Software KSP; resultado **nunca** afirma ter realizado atestação do hardware.
- O backend `services/licensing/device-proof.mjs` também exige que `deviceId` seja o hash exato da chave pública registrada. Assinaturas com outra chave, ainda que usem um identificador copiado, não podem passar.
- O build `desktop/build.mjs` inclui esses arquivos **somente** no pacote `GAIA Candidate`; a edição GAIA 1.4.0 estável não é alterada.
- Testes `tests/desktop/tpm-device.test.mjs` foram executados com processos Windows simulados no Linux do Render. Verificam igualdade de mensagens com servidor, SPKI, P-256, assinatura, sem fallback de software e erros sem dados sensíveis.
- **Não houve execução do PowerShell/CNG no Windows** e o TPM real ainda depende da confirmação abaixo.

### Teste de laboratório em Windows real (opt-in, não comercial)

Em uma máquina de testes Windows 10/11 com TPM e Node 24, no checkout isolado da branch `feature/gaia-0.7-reconstrucao`:

```powershell
$env:GAIA_TPM_SMOKE_APPROVED = "true"
node tests/desktop/tpm-hardware-smoke.mjs
Remove-Item Env:GAIA_TPM_SMOKE_APPROVED
```

O script `tests/desktop/tpm-hardware-smoke.mjs` cria ou reabre a chave persistente de desenvolvimento e verifica localmente uma assinatura. Não usa PicPay, API ou licenças reais, e exibe apenas o sufixo do fingerprint do dispositivo. **Executar somente com conhecimento do operador, pois uma chave persistente é criada no TPM.** Requer permissões de usuário e o Platform KSP habilitado. Em computador sem TPM/algoritmo compatível, deve falhar sem fallback para chaves de software.

**Atenção:** ser capaz de assinar com Microsoft Platform Crypto Provider ainda NÃO constitui atestação remota por um servidor confiável. Não inserir `hardware_attestation_verified_at` no banco sem evidência validada. Não habilitar emissão paga, inscrição de dispositivo ou transferência de licença.


## Checkpoint: challenge HTTP e conexão com emissor de licença

- `services/licensing/service.mjs` agora implementa **POST /v1/wallet/device/challenge** somente no backend sandbox e somente quando `walletDeviceProof` e a função de autenticação `verifyBuyer` estiverem explicitamente configurados. O endpoint exige Bearer do comprador, valida IDs e solicita desafio apenas para um dispositivo cadastrado e atestado de forma confiável.
- Sem identidade válida, retorna HTTP 403; sem configuração, HTTP 503; com dispositivo ainda não atestado, HTTP 403 genérico. Ele **não** aceita chave pública fornecida na requisição nem cria cadastro de dispositivo.
- `services/licensing/start.mjs` usa `GAIA_WALLET_DEVICE_CHALLENGE_ENABLED=false` por padrão. Somente quando já existem identidade comercial, callback autorizado no sandbox e flag explicitamente ligada a camada de desafio é criada. Nenhum teste ativa essas flags.
- Emissão paga `GAIA_WALLET_LICENSE_ENABLED` **recusa inicialização** se não houver `walletDeviceProof`. Quando configurada, recebe o verificador `verifyAndConsume` que valida assinatura P-256 e consome o nonce de uso único antes de emitir.
- `services/licensing/device-proof.mjs` bloqueia em uma mesma transação o desafio, a chave de dispositivo e o pedido pago (`FOR UPDATE OF c,k,o`), impedindo revogações e mudanças de pagamento enquanto a prova é verificada.
- `services/licensing/wallet-storage.mjs` exige **nova verificação de chave atestada e não revogada no momento exato de vincular** a assinatura, mantendo bloqueio transacional de chave e pedido (`FOR UPDATE OF o,k`). Assim, uma chave revogada após a assinatura mas antes da vinculação não pode ativar o GAIA.
- Testes HTTP da rota real, usando servidor local Node e serviços simulados, estão em `tests/functional/device-proof-http.test.mjs`. Teste unitário de ausência/revogação de chave em `tests/functional/wallet-storage.test.mjs`.
- Teste transacional PostgreSQL em homologação comprovou que: sem chave, pedido pago não qualifica; com chave de teste qualifica; após revogação não qualifica. Tudo foi encerrado com ROLLBACK e sem persistência dos dados fictícios.
- **Não há endpoint de matrícula automática ou validação completa de atestação física TPM**. A prova criptográfica não substitui essa etapa. O backend financeiro público também não está publicado; o serviço Node continua restrito a loopback.

**GO/NO-GO:** NO-GO. Não ativar licença paga, envio de cobrança, token de assinatura, transferência de computadores ou publicação do EXE até a homologação financeira, SMTP, Windows TPM, atestação e CI Windows.
