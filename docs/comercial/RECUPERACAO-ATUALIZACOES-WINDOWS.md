# GAIA Windows | recuperação segura e atualização (checkpoint 16/11/2026)

## Recuperar senha esquecida
O GAIA Windows usa credenciais locais protegidas pelo PostgreSQL e chaves
da instalação. **Não há redefinição por mero conhecimento do e-mail**.

Implementação na branch `feature/gaia-0.7-reconstrucao`:
- Migração aditiva `db/migrations/0018_password_recovery.sql`:
  1 chave HMAC por usuário, validade máxima de 180 dias, consumo único.
  Não altera senhas nem elimina contas já existentes.
- `POST /api/v1/auth/recovery/key`: somente desktop, exige sessão
  autenticada, CSRF e confirmação da senha atual. Mostra 256 bits aleatórios
  uma única vez. Criar outra chave invalida a anterior.
- `POST /api/v1/auth/recovery/reset`: somente desktop, requer a chave
  previamente emitida, e-mail da conta, nova senha de pelo menos 12
  caracteres, pré-autenticação CSRF e limites de tentativas.
- A confirmação ocorre **na mesma transação PostgreSQL** que a troca
  do hash Argon2id, o consumo da chave e revogação de todas as sessões.
  Não elimina campanhas ou credenciais salvas no Windows.
- Configurações > `Gerar ou substituir chave de recuperação`:
  confirme a senha, copie a chave, guarde-a FORA do computador.
  Login > `Esqueci minha senha`: e-mail, chave, nova senha.
- Se a chave nunca foi criada, foi usada, expirou, a instalação perdeu
  sua chave criptográfica ou o usuário não consegue autenticar, o GAIA
  **não promete desbloqueio automático**. Suporte só pode orientar
  opções que preservem a identidade e os dados.

Antes de distribuir: executar migração e verificar uma recuperação real
em Windows 10/11 x64 com banco de teste preservado, segunda tentativa
de reutilização da chave rejeitada, bloqueio de ataques de força bruta,
revogação de sessões, e continuidade do perfil/DPAPI.

## Atualizações dentro do aplicativo
- `desktop/update-checker.mjs` consulta em HTTPS e sem redirects o
  `release.json` do site oficial Wix.
- `desktop/main.mjs`: checagem ao abrir e a cada 6 horas **enquanto
  o aplicativo está rodando**, com notificação do Windows quando suportada.
- `client/src/features/Updates.tsx` oferece o botão `Verificar atualizações`
  nas Configurações; `client/src/App.tsx` recebe aviso de nova versão
  em qualquer página autenticada.
- O programa não baixa ou executa instaladores automaticamente.
  O link da notificação abre somente o site GAIA pré-aprovado.
- O manifesto deve provar `channel=stable`, `signed=true`,
  `windowsExecutionValidated=true`, `publicDownloadAvailable=true`,
  `publisherApprovalPending=false`, o editor de software, hash,
  tamanho e versão válidos antes de anunciar uma versão.
- Enquanto `website/release.json` continuar com distribuição bloqueada,
  o programa exibe `Nenhuma atualização homologada foi publicada`, e
  NENHUMA notificação de atualização comercial deve ser emitida.
- Um aplicativo FECHADO não executa as verificações. Notificação fora do
  aplicativo requer um serviço adicional com consentimento explícito.

## Assinatura digital e teste Windows
São ações obrigatórias antes de liberar o instalador comercial, e
**ainda não comprovadas** nesta sessão:

1. Executar `scripts/windows/homologar-gaia-sem-actions.ps1
   -BuildFromSource` em um Windows 10/11 real, a partir de commit limpo.
2. Adicionar certificado de assinatura de código de editor confiável
   na loja segura do Windows, disponível ao usuário com chave privada.
   Configurar `GAIA_SIGN_CERT_SHA1` com a impressão digital desse
   certificado e usar `signtool.exe` do Windows SDK. NÃO colocar PFX,
   segredo ou chave privada no repositório ou no chat.
3. O build `desktop/build.mjs` assina o `GAIA.exe` e o instalador
   via `signtool sign /fd SHA256 /tr ... /td SHA256`, depois verifica.
4. Executar `desktop/commercial-release-gate.ps1` com caminho do
   instalador, caminho do `GAIA.exe` instalado, hash SHA-256 do
   instalador, impressão digital do editor e caminho do relatório.
   Este gate exige assinatura válida, timestamp e Defender.
5. Homologar login, recuperação com chave, navegação, atualizações,
   instalação/upgrade, backup, restauração, desinstalação e migração
   0018 com bases existentes. Os testes Linux/Render NÃO substituem
   a execução nativa Windows.
6. Somente após análise e aprovação liberar `website/release.json`
   e o download comercial HTTPS. O candidato experimental não pode
   substituir a versão estável nem iniciar cobrança.

O GitHub Actions permanece sem runner Windows. Os scripts de
homologação local são a alternativa que não exige assinatura paga
de CI. Um computador Windows real e um certificado confiável ainda
são necessários para completar assinatura e homologação.
