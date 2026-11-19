# GAIA 1.8 | Execucao AWS e seguranca Stripe LIVE — 2026-11-19

Status: **implantacao parcial real**, SEM liberacao comercial e SEM EXE 1.8. Branch
`feature/gaia-1.8-aws-migration-card-stripe-20261119`.

## Recursos reais criados na conta AWS 140802445167

### Site AWS: CONCLUIDO e protegido
CloudFormation `gaia-18-static-edge` em `us-east-1`, status `CREATE_COMPLETE`.
Template versionado: `infra/aws/gaia-1.8-static-edge.cfn.json`.

- CloudFront Distribution `E2A8MOGQPS9YOI`, `Status: Deployed`,
  URL provisoria `https://d8enwr2wi9twq.cloudfront.net/`.
  HTTPS obrigatorio, S3 Origin Access Control com SigV4.
- Bucket privado S3 site `gaia-18-web-140802445167` com 31 arquivos
  publicos versionados de `website/`, sem README ou archive.
  PublicAccessBlock true em todos os controles, AES256, acesso de
  leitura somente via CloudFront OAC.
- Bucket privado S3 `gaia-18-installers-140802445167` criado,
  **sem instalador GAIA 1.8** (nao fabricar nomes, links ou hashes).
- ECR `140802445167.dkr.ecr.us-east-1.amazonaws.com/gaia/1-8-web`,
  etiquetas imutaveis, varredura de imagem no push, sem imagem publicada.
- AWS WAFv2 `gaia-18-edge-website` conectado ao CloudFront, com
  `AWSManagedRulesKnownBadInputsRuleSet` e rate limit 1000 requisicoes /
  5 minutos / IP. Aplicado SOMENTE ao site estatico, NAO ao webhook/API
  financeira ainda inexistente na AWS.
- Invalidacao CloudFront `ICKLI3X8W0T8HG84DEJ2I0WFEQ` concluida
  apos os 31 uploads. O estado `Deployed` foi confirmado pela AWS.
  Uma consulta HTTP externa completa nao foi comprovada nesta sessao
  (limitacoes de resolucao/ferramenta externa), portanto exigir smoke
  real no navegador antes de apontar usuarios.
- Uma tentativa inicial de CloudFormation falhou por
  `CustomErrorResponse` incompleta. A stack entrou em rollback; os
  buckets/repositorios criados nela foram verificados **vazios** e
  apagados com seguranca. O template foi corrigido, e a segunda
  implantacao terminou `CREATE_COMPLETE`. O teste repetido e
  reproduzivel com o template de GitHub.
- Script futuro de sincronizacao:
  `node infra/aws/sync-gaia-1.8-website.mjs` em dry-run;
  `--apply` exige Git limpo, conta AWS correta e stack integra.

### Dominio AWS: PREPARACAO REAL, registro ainda NAO concluido
Public Hosted Zone no Route 53 criada:
`gaiaautomacao.com`, id `Z093543421T1IES1K2SUU`.
Nameservers:
`ns-625.awsdns-14.net`,
`ns-333.awsdns-41.com`,
`ns-1809.awsdns-34.co.uk`,
`ns-1404.awsdns-47.org`.

Dominios registrados retornaram **0** no AWS Route53 Domains.
`GetDomainPrices` informou registro padrao `gaiaautomacao.com`
**USD 16/ano** (tributos adicionais possiveis).
Consulta de disponibilidade no Wix retornou AVAILABLE; AWS
`CheckDomainAvailability` retornou DONT_KNOW.
Nao assumir propriedade nem DNS delegado; e indispensavel confirmar
nome e dados legais para a compra. Nao instalar certificado ACM nem
configurar `Aliases` CloudFront antes de validar dominio, delegacao DNS
e desafio DNS do ACM. `gaia.com` e nome registrado por terceiros,
nunca usurpar.

### Stripe LIVE: preparacao real, sem checkout GAIA habilitado
Account `acct_1SHv6DQvWqPHe8qG` Lamayo Publi:
- `livemode=true`, `charges_enabled=true`,
  `payouts_enabled=true`, `details_submitted=true`,
  `card_payments=active`, exigencias `currently_due=[]`.
- Pix indisponivel (as duas configuracoes retornaram
  `pix.available=false` e `display_preference=off`).
  **GAIA 1.8: somente cartao.**
- Stripe Tax nao suportado no pais desta conta: API
  `GetTaxSettings`/`GetTaxRegistrations` negou. Nao habilitar
  `automatic_tax` sem plano fiscal aprovado.
- Conta compartilha 12 webhooks LIVE de outros sistemas. Nenhum
  destino GAIA encontrado. NAO excluir ou alterar esses endpoints.
- Novo Portal de Assinaturas LIVE
  `bpc_1UdeZCQvWqPHe8qGzJVs7YuJ`
  criado com `invoice_history=true`, `payment_method_update=true`,
  `subscription_cancel.enabled=true`,
  `mode=at_period_end`, `subscription_update.enabled=false`,
  login page desabilitada. Como era o primeiro portal, a API retornou
  `is_default=true` na conta compartilhada; futuras integracoes devem
  passar explicitamente o ID de configuracao, e o responsavel deve
  revisar o default no Dashboard para outros projetos.
- `server/src/adapters/providers/stripe-billing.ts` reforcado:
  Checkout hospedado, somente card, endereço de cobranca requerido,
  `payment_method_options.card.request_three_d_secure=automatic`,
  `allow_promotion_codes=false`, `automatic_tax=false` enquanto
  Stripe Tax indisponivel. Ja existiam assinatura HMAC com tolerancia
  300 segundos, idempotencia e conciliacao de faturas.
- Segredo AWS `gaia/1.8/stripe-live-card` criado em
  `sa-east-1` sem valor, ARN
  `arn:aws:secretsmanager:sa-east-1:140802445167:secret:gaia/1.8/stripe-live-card-M57NKl`.
  Nao ha chave `sk_live_...` nem `whsec_...` armazenada nele.
  Nenhum segredo deve ir para GitHub, Windows, site, logs ou chat.
- Stripe Radar/controles globais antifraude nao disponiveis para
  escrita pelo conector. Revisar no Dashboard regras de risco,
  3DS automatico, monitoramento de card testing e alertas.
- Emissor de licencas Premium e webhook GAIA LIVE **NAO estao
  conectados em producao**. Uma conta Stripe habilitada a cobrar
  nao equivale a checkout GAIA com entrega automatica.

## Banco de dados, API e Windows: PENDENTES

- RDS/ECS backend **NAO provisionados**. Template legado
  `infra/aws/cloudformation.json` usa RDS/EFS/ALB/ECS, imagem Docker
  em ECR, Secrets Manager, custos continuados e migrations. O
  repositorio ECR da 1.8 esta vazio. Nao ha autorizacao tecnica para
  substituir dados reais do Supabase sem backup e reconciliacao.
- Banco de licencas no Supabase Sandbox nao foi transferido, nem o
  banco local Windows. Nao apagar pedidos financeiros antigos.
- Windows 1.8: codigo em branch e script
  `scripts/windows/compilar-gaia-1.8.ps1`, mas nenhuma compilacao
  Windows real foi realizada, portanto nao ha `.exe` 1.8 nem
  assinatura Authenticode.
- O GitHub Actions hospedado falhou antes das etapas em verificacoes
  anteriores; runner Windows `gaia-build` segue dependente de
  um computador registrado e acesso ao repositorio privado.
- O manifest publico de download continua oferecendo apenas o
  candidato 1.5 de avaliacao, sem pagamento e nao assinado;
  1.8 esta marcada como `commercialReleaseApproved=false`.

## Passos de habilitacao comercial (NAO IGNORAR)
1. Confirmar titularidade do dominio, comprar o nome e delegar
   NS Route53; validar dominio/ACM antes de usar alias HTTPS.
2. Obter o clone seguro/credencial de acesso ao GitHub privado para
   build ECR/runner Windows e revisar custo AWS RDS/EFS/EC2.
3. Provisionar backend em AWS com Postgres privado e backup,
   executar migrations e testes; comparar registros e restauracao
   antes de qualquer cutover do Supabase.
4. Criar os Prices GAIA LIVE aprovados/tributacao legal,
   webhook dedicado apenas depois de API HTTPS acessivel,
   inserir `sk_live` e `whsec` pelo cofre AWS e IAM minimo.
5. Habilitar WAF tambem na API financeira, com regra adequada
   para webhook Stripe sem bloquear notificacoes legitimas.
   Checkout exige tenant autentico, anti-replay, taxa por conta/IP,
   limites para criacao de sessao, dados do servidor, metadata,
   `Idempotency-Key` persistente e validacao de webhook raw-body.
6. Emitir licenca Ed25519 apenas de invoice real reconciliada,
   com revogacao por cancelamento, estorno, disputa e inadimplencia.
   Validar pagamento, acesso Premium e cancelamento end-to-end
   SEM usar webhook recebido como comprovante suficiente.
7. Compilar em Windows real, executar smoke do instalador e assinar;
   publicar arquivo com URL publica e SHA-256 em S3/CloudFront,
   somente depois alterar download-channel.json para 1.8.
8. Por fim, apontar DNS para os endpoints homologados e atualizar
   oficialmente Wix e Github.

## Custos e seguranca operacional

Route53 Hosted Zone, WAF, S3, CloudFront, SecretsManager e eventuais
logs podem gerar custos recorrentes AGORA. RDS, EC2 Windows, NAT
Gateway e ALB cobram adicionalmente se criados; evitar recursos
ociosos. O dominio nao foi registrado e USD 16/ano nao foi cobrado
por registro. Nenhum pagamento de cliente ou licenca Premium foi emitido.


## AWS CodeConnections: ligacao GitHub privada preparada
Conexao AWS CodeConnections `gaia-1-8-github-private-source`
criada na conta `140802445167`, em `us-east-1`:
`arn:aws:codeconnections:us-east-1:140802445167:connection/9f6245e0-5f4b-4192-8001-1ea576f942a9`.

A API `GetConnection` confirmou `ConnectionStatus=PENDING`.
O responsavel precisa concluir manualmente a autorizacao OAuth/App
no Console AWS CodeConnections e conceder acesso somente ao repositorio
privado `keday49c/Gaia-10.0`. Nenhum token GitHub foi lido ou
colocado no repositório. `CodeBuild ListProjects` e
`ListSourceCredentials` retornaram 0 na conta AWS. O CodeBuild
Windows 2022 tem imagens gerenciadas disponiveis na regiao us-east-1,
mas **nenhuma compilacao foi iniciada na AWS**; ainda faltam
conexao GitHub autorizada, projeto CodeBuild com IAM minimo,
ferramentas Node 24/npm 11 e Python, install/smoke e revisao de custo.

O workflow GitHub Windows 2022 da GAIA 1.8 foi criado em
`.github/workflows/windows-180-aws-migration-candidate.yml`, mas a
primeira execucao `44639559076` falhou antes de registrar passos.
Nenhum EXE gerado. Nao assumir que a assinatura GitHub Enterprise
substitui runner Windows ou libera builds automaticamente.


### CodeBuild Windows IaC aplicado e bloqueio confirmado

Arquivos novos:
- `infra/aws/bootstrap-gaia-node24.ps1`: seleciona Node 24
  oficial, confere SHASUMS256 e instala de modo portatil.
- `infra/aws/build-gaia-windows-180.ps1`: prepara toolchain,
  instala dependencias e executa smoke Windows com todas as
  flags de cobranca desabilitadas.
- `infra/aws/buildspec-gaia-1.8-windows.yml`.
- `infra/aws/gaia-1.8-windows-codebuild.cfn.json`:
  CodeBuild Windows Server 2022, CloudWatch logs com retencao,
  role IAM restrita a conexao GitHub e bucket de artefatos privado;
  build com timeout finito, sem pagamento.

O template passou em `CloudFormation ValidateTemplate`.
Tentativa real de criar stack `gaia-18-windows-codebuild`
foi aceita, mas o recurso `BuildProject` falhou:
`User is not authorized to access connection ...`.
A AWS confirmou `CodeConnections.ConnectionStatus=PENDING`.
O stack voltou a `ROLLBACK_COMPLETE` e foi solicitada a
sua exclusao. Nenhum CodeBuild Windows ficou funcional; nenhum
job de compilacao ou arquivo executavel foi gerado.
A vinculacao de conta GitHub no CodeConnections exige consentimento
do titular, com acesso apenas ao repositorio privado, antes
de tentar novamente o mesmo template.

**NAO criar instancias EC2 Windows de longa duracao para compensar
esta falha de autenticacao**, pois gerariam custos sem acesso ao
codigo privado nem capacidade real de compilacao.

### Verificacao final da camada publica
`GetDistribution` retornou `Status=Deployed`,
`ListObjectsV2` contou 31 objetos no bucket do site,
`GetPublicAccessBlock` confirmou todas as opcoes true e
a invalidacao `ICKLI3X8W0T8HG84DEJ2I0WFEQ` retornou
`Completed`. O site Wix foi sincronizado para divulgar
a hospedagem AWS sem prometer o Windows 1.8 nem cobrar
clientes. A nova revisao dos quatro arquivos de status
foi gravada tambem no S3. Verificacao HTTP direta externa
na URL CloudFront nao foi possivel atraves da ferramenta
de navegacao, embora a AWS confirme a distribuicao ativa.
