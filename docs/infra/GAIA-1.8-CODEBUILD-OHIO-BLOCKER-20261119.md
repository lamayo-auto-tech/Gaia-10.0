# GAIA 1.8 | AWS CodeBuild: região permitida e proveniência de código

Data da investigação: 2026-11-19 (Brasil) / 2026-11-20 UTC.

## Resultado real em Virgínia (us-east-1)
- Usuário autorizou no console AWS a conexão `gaia-1-8-github-private-source`; o conector AWS confirmou `AVAILABLE`.
- Infraestrutura `gaia-18-windows-codebuild` foi criada em `CREATE_COMPLETE`, projeto `gaia-18-windows-candidate`.
- Build ID `gaia-18-windows-candidate:2f265ead-aafd-4647-b009-89edbfdc565a` foi iniciado e **falhou na fase DOWNLOAD_SOURCE**, mensagem `CLIENT_ERROR: authorization failed for primary source and source version`. Nenhuma fonte baixada, nenhum teste/EXE compilado.
- A função `gaia-18-codebuild-windows` tem explicitamente `codeconnections:UseConnection`, `GetConnection`, `GetConnectionToken` em IAM, escopados à conexão. Porém `iam:SimulatePrincipalPolicy` retornou `explicitDeny`, `OrganizationsDecisionDetail.AllowedByOrganizations=false` para os três.
- SCP existente `AdvancedModeRegionRestrictionSecurityControlPolicy` aplica negação por região a `codeconnections:*` em `us-east-1`. **Não alterar a SCP de toda a organização para liberar o build.**
- Referência: https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html e https://docs.aws.amazon.com/codebuild/latest/userguide/connections-github-app.html

## Solução segura preparada em Ohio (us-east-2)
- `iam:SimulatePrincipalPolicy` com a mesma ação e região requerida `us-east-2` indicou `allowed` pela SCP quando a política IAM correspondente é fornecida.
- `codebuild:ListCuratedEnvironmentImages` confirmou `aws/codebuild/windows-base:2022-1.0` em `us-east-2`.
- Nova conexão GitHub criada em Ohio: `gaia-18-github-build-ohio`, ARN `arn:aws:codeconnections:us-east-2:140802445167:connection/4858d8d6-38e5-4264-92c1-6c3d0473cb17`.
- Status da conexão em sua criação: **PENDING**. Exige completar a autorização no console AWS em Ohio, pela conta 140802445167. Não iniciar CodeBuild antes do status `AVAILABLE`.
- Novo template validado no CloudFormation: `infra/aws/gaia-1.8-windows-codebuild-ohio.cfn.json`. Provisionará Windows CodeBuild, função IAM mínima para CodeConnections Ohio, logs locais e bucket S3 privado criptografado no próprio Ohio.
- Compilação candidata mantém comerciais Stripe, Premium, testes de cobrança e venda **desabilitados**; a criação de artefato não implica homologação financeira.
- `scripts/windows/compilar-gaia-1.8.ps1` e `scripts/windows/homologar-gaia-sem-actions.ps1` agora aceitam checkout CodeBuild desanexado de branch **somente com ARN AWS esperado, branch de origem explícita, commit resolvido e HEAD equivalentes**. A verificação local antiga permanece.

## Depois da conexão AVAILABLE
1. Validar a conexão Ohio e criar stack `gaia-18-windows-codebuild-ohio` pelo template versionado (CloudFormation).
2. Inspecionar a role e manter repositório restrito a `keday49c/Gaia-10.0`, branch fix, sem secrets do Stripe.
3. Acionar build de `gaia-18-windows-candidate-ohio`. Observar logs, testes, execução e hash SHA-256.
4. O artefato candidato ficará **privado** em `gaia-18-ohio-candidate-artifacts-140802445167` até validação. Não publicar outro arquivo usando nome/versão fictícios.
5. Após homologação do executável, preparar cópia auditável para bucket GAIA de instaladores e distribuição HTTPS com aprovação.
6. Migração de banco e Stripe live continuam independentes: o pagamento real não está liberado sem recibo reconciliado, webhook assinado e prova de licença Premium.

## Segurança operacional
Não modificar a SCP global; não usar credenciais do Stripe no CodeBuild; não expor keys, links privados ou nomes de arquivos como instaladores públicos. Role e buckets distintos para evitar mudanças involuntárias na infraestrutura GAIA/Supabase existente.


## Verificação posterior da migração visual
- Fonte aprovada para espelhamento: `website/` do repositório GAIA, branch `feature/gaia-1.8-aws-migration-card-stripe-20261119`.
- Os **31 arquivos** no bucket `gaia-18-web-140802445167` foram comparados individualmente com o conteúdo de `website/`. `styles.css`, `assets/customer-site.css`, `assets/hero-neon.css`, `assets/hero-neon.js`, `app.js`, páginas auxiliares, JSON de distribuição e ícones foram idênticos. `index.html` diferia somente pelo link extra `Status AWS`; `status.html` tinha conteúdo extra sobre migração.
- **As duas diferenças foram revertidas** na AWS: `index.html` e `status.html` agora têm o conteúdo exato da fonte de referência. Invalidações CloudFront foram concluídas.
- Script read-only adicional: `scripts/aws/verify-website-parity.mjs` para comparar bytes entre o `website/` local e S3 AWS, com verificação de conta AWS, lista completa de objetos e SHA-256 por objeto; não ativa billing.
- A comparação é de **arquivos**, não equivale a screenshot em navegador da publicação Wix e CloudFront. A aparência renderizada, cookies, cache, fontes e roteamento ainda precisam de comparação visual independente antes de mudar o endereço oficial.
- O instalador e a UI do GAIA Windows também devem preservar a experiência da base 1.8. O PR de build apenas altera scripts de compilação e templates, sem alterações nas telas desktop.

## Contorno oficial para CodeBuild obter fonte
- A primeira execução Ohio `gaia-18-windows-candidate-ohio:7f6b544b-bcf3-4469-baa6-2251058516f1` falhou em `DOWNLOAD_SOURCE` com `authorization failed for primary source`, embora GitHub CodeConnections em Ohio estivesse AVAILABLE e o simulador IAM permitisse o uso.
- Confirmado que `codebuild:ListSourceCredentials` em Ohio não tinha nenhum registro. Conforme o procedimento AWS CodeBuild GitHub App: https://docs.aws.amazon.com/codebuild/latest/userguide/connections-github-app.html, importada a conexão GitHub como credencial de origem regional via `ImportSourceCredentials(authType=CODECONNECTIONS,serverType=GITHUB,token=<connection ARN>)`.
- A importação retornou `arn:aws:codebuild:us-east-2:140802445167:token/github`, sem credenciais anteriores da fonte `GITHUB` na região.
- Nova execução candidata, cobranças desabilitadas: `gaia-18-windows-candidate-ohio:c37b8c1d-48f8-4ac6-89a2-c5e519ffc3c5`. No momento desta atualização: iniciada e em fila; **não há sucesso/EXE confirmado**.


## Última auditoria CodeBuild Ohio: download bloqueado pela origem GitHub
- `gaia-18-github-build-ohio` está `AVAILABLE`. Stack `gaia-18-windows-codebuild-ohio` está `CREATE_COMPLETE`; o bucket privado foi criado.
- `iam:SimulatePrincipalPolicy` para a role `gaia-18-codebuild-windows-ohio` devolveu `allowed` (SCP AllowedByOrganizations=true) em Ohio para `GetConnection`, `GetConnectionToken` e `UseConnection`.
- CloudTrail registra chamadas `GetConnectionToken` pela role do CodeBuild sem `errorCode`, evidenciando que a AWS não negou essa operação por IAM.
- Foi registrado o vínculo CodeConnections como origem GitHub regional via `codebuild:ImportSourceCredentials`, e a lista mostrou 1 credencial. Mesmo assim build `c37b8c1d-48f8-4ac6-89a2-c5e519ffc3c5` falhou em `DOWNLOAD_SOURCE`.
- O repositório privado foi confirmado pelo GitHub com clone URL canônico `https://github.com/keday49c/Gaia-10.0.git`; alterado no template e publicado em CloudFormation `UPDATE_COMPLETE`. Novo build `d1368707-9da6-4313-9ff7-994b555949c6` também falhou em `DOWNLOAD_SOURCE` com `authorization failed for primary source and source version`.
- Logo não há evidência de permissão da instalação da GitHub App da AWS para o repositório privado. A hipótese mais provável é escopo/instalação de aplicativo incorreta; isso **não foi confirmado pelo conector AWS**, que não lista quais repositórios o GitHub autorizou.
- Próxima ação do proprietário GitHub: verificar `https://github.com/settings/installations`, localizar **AWS Connector for GitHub**, entrar em Configure, conferir se está instalada sob `keday49c`, se `Gaia-10.0` está entre os repositórios autorizados, e aprovar quaisquer permissões pendentes. Se necessário, revalidar conexão CodeConnections Ohio.
- **Não repetir build sem alterar essa condição**, nem mexer em SCP ou expor segredos para contornar autenticação. O site AWS mantém os 31 arquivos de referência idênticos, sem modificação da interface. Não há EXE GAIA 1.8, nem checkout comercial publicado.


## Monitoramento AWS da migração: criado e conferido
- CloudFormation `gaia-18-monitoring` na conta 140802445167, região São Paulo (`sa-east-1`) resultou em **CREATE_COMPLETE**.
- Arquivo de infraestrutura como código: `infra/aws/gaia18-monitoring.cfn.json`.
- Dashboard CloudWatch `GAIA18-Operations`, gráficos CPU, armazenamento livre, memória livre e conexões do banco `gaia-18-db`.
- Quatro alarmes CloudWatch: `gaia-18-db-cpu-high` (>=80%), `gaia-18-db-storage-low` (<=2GiB), `gaia-18-db-memory-low` (<=128MiB) e `gaia-18-db-connections-high` (>=80 conexões). Após criação todos estavam `INSUFFICIENT_DATA` até completar amostragem.
- Alarmes com `ActionsEnabled=false` porque não existe destino de notificação aprovado; **não prometer alertas por e-mail**. CloudWatch pode gerar cobrança.
- Essa configuração não altera dados nem replica o Supabase, e não comprova que o backend GAIA está implantado.

## Diagnóstico controlado: Windows CodeBuild sem GitHub
- Em vez de repetir execuções que falham em `DOWNLOAD_SOURCE`, o CodeBuild Ohio executou uma **prova isolada sem fonte** (`sourceTypeOverride=NO_SOURCE`, `artifactsOverride=NO_ARTIFACTS`), com pagamentos e publicação desabilitados.
- Build ID: `gaia-18-windows-candidate-ohio:7021582c-a78e-4c73-ab56-34de4c5afb4e`.
- Resultado **SUCCEEDED**, todas as fases concluídas.
- Logs confirmaram `Microsoft Windows NT 10.0.20348.0`, `PowerShell 5.1.20348.4163`, `Git 2.56.0.windows.4`, `Python 3.12.10`; ver marcadores `GAIA_WINDOWS_RUNTIME_PROBE_START` / `GAIA_WINDOWS_RUNTIME_PROBE_FINISH`.
- Fonte versionada do diagnóstico: `infra/aws/buildspec-windows-runtime-probe.yml`.
- **O teste não baixa o código e não gera EXE; não é homologação Windows do GAIA**. Ele prova que o Windows CodeBuild está funcional e isola o bloqueio na autenticação do repositório privado.
- A AWS registrou `GetConnectionToken` sem erro, mas fonte GitHub continua falhando na autenticação. Falta verificar os repositórios permitidos na instalação AWS Connector for GitHub, acessível em `https://github.com/settings/installations` na conta proprietária `keday49c`.

## Última verificação das métricas AWS
- CloudWatch: dashboard `GAIA18-Operations` legível e **todos os 4 alarmes RDS estão em `OK`** (não mais `INSUFFICIENT_DATA`). `ActionsEnabled=false` permanece por não existir destino de notificação aprovado.
- CodeBuild diagnostic `gaia-18-windows-candidate-ohio:7021582c-a78e-4c73-ab56-34de4c5afb4e`: `SUCCEEDED` com `NO_SOURCE` e nenhum artefato; o build real GitHub `d1368707-9da6-4313-9ff7-994b555949c6`: `FAILED` em DOWNLOAD_SOURCE.
- PR #11 não altera HTML, CSS, JS ou ativos do site GAIA. Preservar o design e release atual durante o corte de infraestrutura.

## Confirmação adicional: GitHub recusou a credencial de leitura no Windows Ohio
- Em 2026-11-20 UTC, build real `gaia-18-windows-candidate-ohio:2fd638bc-9a88-4848-9d08-7714ff755206` iniciou com origem `GITHUB`, mas falhou novamente em `DOWNLOAD_SOURCE` com `authorization failed for primary source`.
- Um segundo teste isolado e não comercial, `gaia-18-windows-candidate-ohio:35ffeabe-6975-481f-8cd3-0daf315aa493`, foi executado em Windows CodeBuild com `NO_SOURCE`, `sourceAuthOverride=CODECONNECTIONS` e `git-credential-helper: yes`. A fase `DOWNLOAD_SOURCE` passou, mas o comando `git ls-remote https://github.com/keday49c/Gaia-10.0.git refs/heads/fix/gaia-18-codebuild-github-permissions-20261119` recebeu explicitamente `remote: Write access to repository not granted.` e resposta HTTP **403**.
- A autenticação à AWS está operacional (CodeConnections AVAILABLE; simulação IAM da role Ohio allowed). O GitHub, porém, **não autoriza acesso efetivo ao repositório** com a credencial usada. A resposta 403 não comprova qual permissão exata está faltando; inspecionar instalação e escopo do app AWS Connector for GitHub, políticas de organização e aprovações pendentes no GitHub.
- Não conceder permissões administrativas nem tornar o repositório público. Autorizar a instalação da AWS GitHub App especificamente para o repositório `keday49c/Gaia-10.0`, ao menos com acesso de leitura necessário ao clone; aprovar solicitações do aplicativo conforme a interface do GitHub.
- Após revisar a instalação, repetir **primeiro** o teste simples de leitura do repositório. Somente se esse teste passar, disparar o build Windows 1.8 completo. Os builds deste item não produziram nenhum instalador; o bucket de artefatos ainda estava vazio na última verificação.
- Fonte operacional: [AWS CodeBuild GitHub App](https://docs.aws.amazon.com/codebuild/latest/userguide/connections-github-app.html), seção de solução de problemas quando o app não acessa o repositório. Não criar checkout Stripe LIVE antes da compilação, licença e conciliação real.

## Auditoria e correções de 20/11/2026 UTC: fonte GitHub, Windows, Stripe e site

- Clone `git clone` direto do repositório privado no contêiner de trabalho tentou HTTPS, mas falhou com `Could not resolve host: github.com`. Isso é uma limitação da rede desse ambiente, não uma prova de que o repositório está indisponível. O conector GitHub lê os arquivos privados e permite commits; não houve clone completo local.
- A recuperação manual de arquivos GitHub para S3 foi testada, validando hashes de blobs Git, mas não formou uma cópia completa; os dois fragmentos parciais de staging foram apagados do bucket privado.
- Infraestrutura alternativa criada via CloudFormation `gaia-18-github-oidc-source`, `CREATE_COMPLETE` em Ohio. Provedor OIDC `token.actions.githubusercontent.com`, role `gaia-18-github-source-upload-ohio` com trust restrito exclusivamente à branch privada fix e permissão IAM somente `s3:PutObject` para `windows-candidates/source-zip/gaia-1.8.0-*.zip`. Nenhum segredo AWS ficou no repositório.
- Workflow `.github/workflows/gaia-18-source-snapshot-aws.yml` adicionado: checkout autenticado no GitHub Actions, pacote ZIP com metadados Git e cópia S3 por OIDC. Porém o job GitHub Actions `44668815077` terminou `failure` com **zero etapas executadas** e logs indisponíveis. Causa no serviço de runners/billing/permissões não comprovada; verificar a página da execução no GitHub. **Nenhum ZIP S3 foi gerado.**
- Nova CodeConnections Ohio `gaia18-github-source-relink`, ARN `arn:aws:codeconnections:us-east-2:140802445167:connection/1b6de542-de03-4cec-9950-73d3e8135e79`, foi criada para restabelecer o app GitHub depois da atualização de permissões; segue `PENDING`, requer autorização interativa. A conexão anterior Ohio continua `AVAILABLE`, mas seus clones GitHub privados recebem HTTP 403.
- Os scripts `scripts/windows/compilar-gaia-1.8.ps1` e `scripts/windows/homologar-gaia-sem-actions.ps1` na branch de build continham código interrompido e duplicado. Foram reconstruídos integralmente a partir da fonte íntegra 1.8 e passaram a usar `scripts/windows/assert-gaia-1.8-source.ps1`. A verificação usa Git HEAD e valida origem AWS CodeBuild, com S3 de commit imutável ou CodeConnections.
- **Verificação real de sintaxe Windows 2022 passou** em duas execuções AWS CodeBuild `gaia-18-windows-candidate-ohio:9ef0444c-edf4-4c29-a715-bfb55390c070` (helper+compilar) e `gaia-18-windows-candidate-ohio:33cd513b-f1dd-488d-82fc-d9d868124d2b` (homologar), marcadores `GAIA_PS_PARSE_OK`. O teste verifica somente sintaxe PowerShell, não instalação, runtime nem cobrança.
- Site AWS: `index.html` publicado confirma suporte `zeniqsautoma@gmail.com`. Ajustada `website/termos-contratacao.html` nas branches 1.8 e fix para eliminar promessa de Pix no lançamento inicial; copiada para S3 com verificação SHA-256 `80082628aba0e7ddf6921d7c5e7a76ba8a34f10eb04433e9295b5fbc657fcb90`. CloudFront invalidation `IBBFN862YFTJ2TR4BXAAVT90F7` completada. Nenhuma alteração de visual, CSS ou JS.
- Stripe LIVE lido por conector da conta `acct_1SHv6DQvWqPHe8qG` (Lamayo Publi): 11 webhooks listados, nenhum identifica explicitamente GAIA; busca de produtos contendo `GAIA` localizou só `Consultoria de Compliance — GAIA`, **inativo**, e busca de preços com metadata app `gaia` não retornou preços. A listagem de assinaturas retornou zero. A conta é compartilhada com outras aplicações; não reutilizar callbacks nem produtos alheios para liberar Premium.
- Domínio: Route53 hosted zone `gaiaautomacao.com` existe, mas `route53domains:ListDomains` retornou vazio; `CheckDomainAvailability` retornou `DONT_KNOW`, portanto nenhuma disponibilidade, propriedade ou registro foi confirmada.
- **NO-GO comercial continua:** nenhum instalador Windows 1.8 produzido, Stripe GAIA sem webhook/price verificados, nenhuma migração de dados Supabase para RDS confirmada e nenhuma licença Premium homologada. Manter coberturas financeiras desligadas e os recursos AWS existentes preservados.

### Próximo desbloqueio
1. Na conta AWS 140802445167, região Ohio, concluir **Atualizar conexão pendente** para `gaia18-github-source-relink`. Depois atualizar a role/source do projeto CodeBuild para essa ARN e testar somente `DOWNLOAD_SOURCE`.
2. No GitHub Actions, abrir https://github.com/keday49c/Gaia-10.0/actions/runs/44668815077 e verificar por que o job terminou antes de qualquer etapa. Validar configurações de runners, acesso a Actions e faturamento da organização/conta sem presumir a causa.
3. Assim que um dos dois caminhos entregar fonte íntegra (GitHub CodeConnections ou ZIP com OIDC), executar build Windows 1.8, testes e instalação, conferir SHA-256 e só depois pensar em arquivo público.
4. Separadamente, resolver domínio, backend HTTPS/RDS e configurar preços/assinaturas/webhook assinados do GAIA em Stripe, sem tocar nos webhooks de outros sistemas.
