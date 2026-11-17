# GAIA | Alternativa ao GitHub Actions e autenticação PicPay (16/11/2026)

## Diagnóstico confirmado

O workflow `Windows desktop installer` falha antes de entrar em qualquer
etapa, com `runner_id=0` e `billable.WINDOWS.total_ms=0`. Isso confirma que
nenhum executor Windows foi alocado, mas **não prova sozinho qual configuração
de assinatura/faturamento da conta GitHub causou a falta de executor**.

As credenciais localizadas no histórico do usuário são intituladas
"Credenciais de contestações", ou seja, tratam de **contestações/chargeback**.
Não há evidência de que sejam o par de credenciais de
**PicPay Checkout > Teste Checkout API**. Não tentar trocar de endpoint com
essas chaves. O script anterior do GAIA usava sandbox de outras modalidades,
mas isso não comprova autenticação Checkout Recorrência.

Fonte oficial PicPay:
https://developers-business.picpay.com/checkout/docs/sandbox/credentials
https://developers-business.picpay.com/checkout/docs/api/token

## Plano A: compilação e smoke NATIVOS Windows sem nenhum CI hospedado

Requisitos numa máquina Windows 10/11 confiável, com acesso ao repositório
privado: Git, Node.js 24, npm 11 e PowerShell. Para compilar o GAIA do
checkpoint atual, Python 3.13 também é necessário. O instalador NSIS
trabalha com `RequestExecutionLevel user`: não exige administrador.
Os comandos abaixo só funcionam depois de instalar os pré-requisitos
necessários, não instalam Node/Python automaticamente.

O projeto deve estar na branch
`feature/gaia-0.7-reconstrucao`, sem mudanças não commitadas para
`-BuildFromSource`.

**Teste do Candidate já existente no Render**, sem compilar:

```powershell
cd .\Gaia-10.0
pwsh -NoProfile -File .\scripts\windows\homologar-gaia-sem-actions.ps1 -AllowUnsignedCandidate -UninstallAfterSmoke
```

O script lê o `website/candidate-release.json`, baixa o .exe por
HTTPS, valida o SHA-256 completo e exige opt-in explícito para instalar
um artefato não assinado. Ele só trabalha na pasta separada
`%LOCALAPPDATA%\Programs\GAIA Candidate`; recusa sobrescrever
uma Candidate preexistente, compara hashes do GAIA estável antes/depois,
cria perfil de teste isolado, inicia o aplicativo empacotado com Playwright,
confere cadastro local/DPAPI/persistência e, com a opção acima, desinstala
a Candidate preservando o perfil de teste e conferindo o GAIA estável.
Não alterar permissões globais do PowerShell nem desativar o Defender.

**Nova compilação a partir do commit atual**:

```powershell
cd .\Gaia-10.0
pwsh -NoProfile -File .\scripts\windows\homologar-gaia-sem-actions.ps1 -BuildFromSource -AllowUnsignedCandidate -UninstallAfterSmoke
```

Esse modo roda checagens TypeScript, lint, testes, build e smoke
nativos no computador Windows. Recusa branch divergente ou arquivos
não commitados. Durante os testes não há login no PicPay, cobrança nem
emissão de licença. O relatório será salvo em
`artifacts/windows-local/candidate-local-homologation.json`, apenas
depois do teste efetivamente passar. Não retornar
`commercialReleaseApproved=true` nem falsificar assinatura digital.

**ATENÇÃO**: este é um script preparado no repositório; ainda não foi
executado numa máquina Windows real nesta sessão. É preciso uma execução
nativa com resultado auditável. Nunca instalar no diretório do GAIA
estável do usuário.

## Plano B: Windows hospedado em outro provedor

- Azure Pipelines oferece **Microsoft-hosted Windows** com cota gratuita
  para projetos privados, mas a concessão inicial do pool hospedado
  precisa ser solicitada/ativada. Em nov/2026, a Microsoft documenta
  um job com até 60 minutos por execução e 1.800 minutos por mês, após
  habilitar a concessão gratuita.
  https://learn.microsoft.com/en-us/azure/devops/pipelines/licensing/concurrent-jobs?view=azure-devops
- GitLab tem Windows hosted runners em beta, sujeitos a limites de uso e
  conexão do repositório, então não presumir disponibilidade gratuita
  ilimitada.
  https://docs.gitlab.com/ci/runners/hosted_runners/windows/

A preferência inicial é **Plano A**, sem nova assinatura de CI, aproveitando
um Windows disponível; o GitHub continua como repositório de código, só
não participa do build/teste.

## Validar o PicPay Checkout OAuth SEM revelar senhas

No Painel do Lojista PicPay: `Integrações` →
`Teste Checkout API` → `Gerar`. Guardar Client ID e Client Secret
em cofre seguro; o segredo não será exibido novamente.

Numa máquina Windows confiável, dentro da cópia local do projeto:

```powershell
pwsh -NoProfile -File .\scripts\picpay\validar-oauth-checkout-sandbox.ps1
```

Informar ID e segredo ao prompt (o segredo fica oculto). O comando
faz **uma única solicitação OAuth** de `client_credentials` ao endereço
oficial de sandbox e só imprime `PICPAY_CHECKOUT_SANDBOX_OAUTH_AUTENTICADO`
quando a resposta fornecer um token com validade. Não imprime token,
não registra credenciais, não solicita CPF/cartão e **não cria pagamentos**.

O script foi implementado para autenticação real, mas não foi
executado com credenciais de Checkout da conta nesta sessão. O teste
pessoal do usuário continua pendente até executar o comando ou
configurar o backend protegido, e o resultado OAuth não comprova
elegibilidade para recorrência.

No backend GAIA (Supabase > Edge Functions > Secrets), configurar
depois o par de segredos da modalidade Checkout Sandbox, e uma chave
distinta de operador. **Jamais colocar o Client Secret em arquivo
`.env` público, repositório, executável ou este chat**.

## Para publicar o instalador comercial

Mesmo com a compilação local funcionando, só promover um build após
homologação de cobrança e licença, teste de instalação/atualização,
assinatura Authenticode confiável e timestamp, confirmação de
integridade no servidor HTTPS e aprovação de publicação. O site
estável mantém download comercial desabilitado até cumprir os gates.
