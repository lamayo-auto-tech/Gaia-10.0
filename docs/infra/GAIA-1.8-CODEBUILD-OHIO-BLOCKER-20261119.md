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
