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
