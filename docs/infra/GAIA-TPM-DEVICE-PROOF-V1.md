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
