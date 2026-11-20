# GAIA 1.8: retomada verificável em 20/11/2026 (Brasil)

## Escopo e regra de liberação
Este registro descreve observações diretas dos conectores GitHub, AWS e Stripe em 20/11/2026. É um checkpoint de desenvolvimento, **não** uma homologação comercial nem uma autorização para cobranças reais. Não publicar instaladores sem assinatura/proveniência, smoke nativo, SHA-256 e licença entregue. Manter cobrança LIVE bloqueada até verificações financeiras e licenciamento.

## GitHub e CI (repositório privado `keday49c/Gaia-10.0`)
- Branch de trabalho: `fix/gaia-18-codebuild-github-permissions-20261119`; PR #11 é draft e não foi mesclado.
- O workflow `.github/workflows/windows-desktop.yml`, presente na base 1.8, tinha uma linha PowerShell cortada na checagem de versão (`if ($version -notmatch ...`) e um bloco inteiro duplicado após um `) {` solto.
- Commit `eac5c16b76d7a8ac7ee441a39896cb6d73b02bef`: removeu trecho duplicado; reconstruiu comparação semântica `^\\d+\\.\\d+\\.\\d+$`, nome do instalador candidato/estável, hash SHA-256 e integridade do manifest; incluiu as branches GAIA 1.8 como gatilhos. `GAIA_CANDIDATE_COMMERCE_PREVIEW=false` e outras flags de cobrança de teste permanecem desativadas. Houve leitura de volta do arquivo no repositório.
- Commit `8ea74d7b103de0f3db7fa7dea3b2a3ad5f02b571`: corrigido prefixo de relatório local `GAIA-1.6-local-smoke` para `GAIA-1.8-local-smoke` em `scripts/windows/compilar-gaia-1.8.ps1`.
- **Limitação:** nenhuma execução dos testes Windows passou após as correções. No commit `eac5c16`, os jobs GAIA checks, web/AWS templates, site e Windows falharam sem executar nenhuma etapa (retorno `steps=null`, sem logs). Isso aponta a um problema de agendamento, billing ou permissões de Actions ainda **não diagnosticado**, separado da correção textual do workflow. A Vercel retornou limite de builds para seus checks.
- **Pendente:** inspecionar o motivo de jobs com zero etapas em GitHub Actions/conta; depois executar testes unitários, desktop, instalação real e desinstalação em Windows.

## AWS, conta `140802445167`
- `gaia-18-db`: PostgreSQL 17.11, RDS `available`, criptografia habilitada, acesso público desabilitado. A existência da instância não prova restauração ou migração do banco antigo Supabase.
- `gaia-18-monitoring` (São Paulo): CloudFormation `CREATE_COMPLETE`. Alarmes existentes sem entrega de notificações configurada.
- `gaia-18-windows-codebuild-ohio` (Ohio): stack `UPDATE_COMPLETE`; projeto `gaia-18-windows-candidate-ohio`, Windows Server 2022. Origem `GITHUB` aponta para o repositório privado e branch fix.
- CodeConnections antiga Ohio `gaia-18-github-build-ohio`: `AVAILABLE`, mas tentativas de clone real falharam anteriormente com HTTP 403 no GitHub (`Write access to repository not granted`). CodeConnections alternativa `gaia18-github-source-relink`: `PENDING`.
- Builds Ohio `9ef0444c`, `33cd513b` e `8dede957`: `SUCCEEDED` somente em diagnósticos sem origem GitHub, nenhum artefato publicado; **não representam compilação GAIA**.
- Buckets Ohio: prefixos `windows-candidates/source-zip/` e `windows-candidates/` não tinham objetos no exame. Sem ZIP de fonte e sem EXE 1.8.
- CloudFront `E2A8MOGQPS9YOI`: `Deployed`, `Enabled=true`, WAF vinculado; endereço técnico `https://d8enwr2wi9twq.cloudfront.net/`. Nenhum alias de domínio personalizado configurado.
- Route 53: hosted zone `gaiaautomacao.com.` existe. Hosted zone **não comprova** registro da titularidade do domínio. ACM, HTTPS com domínio próprio e cutover não foram aprovados.
- AWS Secrets Manager `gaia/1.8/stripe-live-card` existe como placeholder. Nenhum segredo de pagamento foi consultado ou escrito nesta retomada.

## Stripe LIVE, conta compartilhada Lamayo Publi
- Conta acessível no modo live via conector.
- `GET /v1/webhook_endpoints` retornou 11 endpoints, nenhum claramente exclusivo do GAIA. Há endpoints de outras aplicações; **não alterar nem reutilizar**.
- Busca de produtos `name~'GAIA'`: apenas `Consultoria de Compliance — GAIA`, inativo e não correspondente à assinatura de software GAIA.
- Busca de prices por `metadata['app']:'gaia'`: zero resultados. Isso não exclui a existência de preços sem metadata; nenhum Price LIVE recorrente dedicado ao GAIA foi confirmado.
- Listagem geral de subs com `status=all` retornou mais de 100 registros de vários sistemas. Não atribuir nenhuma assinatura a GAIA sem metadados/identificador inequívoco.
- Produção **NO-GO**: sem produto/preço recorrente GAIA homologado, webhook GAIA dedicado com assinatura verificada, checkout card-only E2E, tratamento de chargebacks/reembolsos, reconciliação de faturas pagas e prova real de ativação/revogação de licença Premium.

## Próximas tarefas, por ordem
1. GitHub proprietário: em `https://github.com/settings/installations`, localizar **AWS Connector for GitHub**, conferir instalação na conta `keday49c` e conceder acesso ao repositório privado `Gaia-10.0`. Concluir/revalidar conexão Ohio via console AWS. Não publicar repo nem ampliar SCP para contornar 403.
2. Diagnosticar GitHub Actions jobs com zero etapas; depois executar o pipeline corrigido. Não interpretar falha sem etapas como falha dos testes da aplicação.
3. Antes da compilação: verificar um `git ls-remote` apenas de leitura no CodeBuild. Se passar, construir GAIA 1.8 em Windows, executar smoke nativo, criar ZIP/EXE com SHA-256/proveniência e salvar candidatos no S3 privado.
4. Criar cópia de segurança consistente do Supabase e plano de migração reversível para RDS, com conferência de registros antes de mudar o backend de produção.
5. Configurar preços recorrentes GAIA em BRL somente após validar termos comerciais/impostos; criar webhook exclusivo e serviço financeiro HTTPS com segredos protegidos; testar pagamento, inadimplência, chargeback, reconciliação e emissão de licença assinada. Não ativar LIVE antes disso.
6. Confirmar registro do domínio (compra paga com dados válidos de titular), validar DNS, emitir certificado ACM e configurar alias CloudFront. Preservar visual do site e só publicar download público após homologação.

## Provas e links
- PR de trabalho: https://github.com/keday49c/Gaia-10.0/pull/11
- GitHub CI de Windows (antes de resolver runners): https://github.com/keday49c/Gaia-10.0/actions/runs/44671216767
- Repositório privado: https://github.com/keday49c/Gaia-10.0
- Site técnico AWS: https://d8enwr2wi9twq.cloudfront.net/status.html

**Resumo final: CI Windows reparado em fonte, ambiente AWS parcialmente ativo, releases/pagamento comercial continuam pendentes de homologação.**
