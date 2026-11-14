# GAIA na AWS

O produto web e o GAIA Windows usam o mesmo código, com bancos separados. Não há sincronização automática entre instalações. A composição `compose.yaml` continua sendo o laboratório M0; a imagem `web` inicia o produto completo.

## Estado desta implementação

Infraestrutura e orquestração preparadas e verificadas localmente. Nenhum recurso foi criado na AWS nesta sessão: AWS Core/AWS Data Analytics não expuseram ferramentas e o ambiente não possui identidade AWS configurada. Publicar o ambiente Codex não cria uma conexão AWS. A configuração desse ambiente já publicada pelo usuário foi preservada.

O deploy real exige uma conexão AWS habilitada com identidade que possa administrar estes recursos. Não envie chaves, senhas ou tokens pelo chat. O comando verifica a identidade antes de criar recursos. A região é explícita; nenhum destino de produção é presumido.

Verificação de 14/11/2026 após o novo pedido de deploy: o executor voltou a executar comandos e o AWS CLI oficial 2.40.3 foi instalado fora do repositório. A tentativa somente de leitura `sts get-caller-identity` terminou com código 255, classificado como `AWS_CONFIGURED_PROFILE_MISSING`: os arquivos indicados por `AWS_CONFIG_FILE` e `AWS_SHARED_CREDENTIALS_FILE` existem, mas não têm perfis. O manifesto de identidades versão 1 não contém conexão AWS; AWS Core também não expôs ferramentas nesta sessão. É necessário disponibilizar uma identidade ao executor ou as ferramentas operacionais do conector antes de retomar o deploy. A região usada nesse diagnóstico não seleciona uma região para implantação. Nenhum recurso AWS ou configuração publicada do ambiente foi alterado.

## Recursos e persistência

- CloudFront fornece o link HTTPS público. O viewer é redirecionado de HTTP para HTTPS. Entre CloudFront e ALB usa-se HTTP dentro da infraestrutura AWS, protegido por prefix list CloudFront e segredo de origem; este trecho não é TLS. Host/origem/segredo são conferidos antes das rotas do produto. Cookies são Secure/HttpOnly/SameSite Strict. O aplicativo não aceita acesso direto ao ALB sem esse segredo.
- ECS Fargate executa imagem por digest, usuário1000 e sistema de arquivos somente leitura. `/tmp` é efêmero; `/data` usa EFS encriptado com access point e IAM. EFS tem backup automático habilitado.
- PostgreSQL RDS15 fica em subnets privadas, com TLS verificado, armazenamento encriptado, retenção de backup14 dias e proteção contra exclusão. A versão minor disponível é resolvida na região. O template não expõe a porta5432 publicamente.
- Aplicação e autenticação usam roles restritas distintas; somente a tarefa de migração recebe a credencial administrativa gerenciada pelo RDS. Essa identidade não é superusuário PostgreSQL no RDS. As funções SECURITY DEFINER existentes usam políticas explícitas somente para `gaia_migrator`; gaia_app/gaia_auth não podem assumir essa identidade nem gaia_owner. Não remover RLS/FORCE RLS. Drift de política interrompe a migração.
- Seed, segredo do primeiro cadastro e segredo de origem ficam no Secrets Manager. Preserve a seed junto das cópias recuperáveis: ela deriva as chaves das credenciais e senhas dos usuários de banco, com propósitos distintos. Não regenere a seed ao atualizar a instalação. Rotação de chaves exige procedimento próprio; não alterar o valor manualmente.
- O bucket dos instaladores é privado, versionado/encriptado; CloudFront OAC concede somente leitura em `downloads/*`. Apenas o instalador selecionado é disponibilizado publicamente. Banco, mídias e segredos não ganham acesso público.
- RDS, EFS, bucket, segredos e logs têm política Retain. Remover a stack não remove esses dados nem encerra os custos desses recursos. Não apagar volumes para corrigir um teste ou migração.

Os recursos criados têm cobrança da AWS enquanto estiverem provisionados. O template mantém uma instância da aplicação e RDS Single-AZ por padrão; isso não promete disponibilidade Multi-AZ ou um RPO/RTO comercial. Logs estruturados ficam no CloudWatch por30 dias, sem bodies/credenciais. Não foi criado warehouse ou pipeline de analytics sem uma necessidade definida.

## Deploy

Use AWS CLIv2 autenticado, Docker no socket local e o checkpoint limpo. Execute os checks/testes e compile a imagem antes de aplicar:

```sh
npm run check
npm run aws:deploy -- --region REGIAO --stack NOME-DA-INSTALACAO
```

Substitua os dois argumentos. O script cria o ECR separado, publica a imagem imutável e aplica a infraestrutura com o serviço parado. Confere o encerramento dos workers, cria um snapshot RDS e espera confirmação de disponibilidade. Só então executa uma tarefa de migração separada, valida exit0, inicia a aplicação e consulta o readiness público HTTPS. Os resultados incluem URL, digest de imagem e ID do snapshot; não incluem valores secretos.

Uma atualização tem janela de indisponibilidade durante snapshot/migração. Se falhar, o serviço permanece parado; não há rollback automático de banco nem nova tentativa de escrita de anúncio. Examine os códigos/IDs no CloudWatch, preserve o snapshot e corrija a causa. Migrações são aditivas e verificadas por checksum/advisory lock. Nunca retorne uma imagem incompatível ao schema nem restaure o banco por cima de dados atuais.

CloudFormation pode terminar antes de o bucket de downloads conter um instalador. Isso não representa entrega concluída. O script de download é uma etapa separada e deve receber o instalador novo inspecionado e seu manifesto.

## Primeiro acesso

Abra o WebUrl retornado. O responsável pela conta AWS obtém no Secrets Manager o valor do segredo identificado por BootstrapSecretArn e o informa no campo “Código de configuração da instalação”. O código não aparece no bootstrap HTTP, HTML ou logs. O primeiro proprietário é criado atomicamente; depois disso novos usuários dependem de convite. Não cole o valor no chat.

Configure contas e limites na interface. A primeira execução mantém a parada global de segurança. Publicação de anúncio, retomada ou orçamento exige credenciais verificadas, conta e limites definidos, revisão e aprovação no produto. O deploy não autoriza gastos publicitários.

## Hospedar o instalador novo

Somente depois de terminar a implementação, regressão e inspeção do pacote:

```sh
npm run desktop:build
npm run aws:publish-installer -- --region REGIAO --stack NOME-DA-INSTALACAO --file gaia-1.4.0-windows-x64.exe --manifest MANIFESTO-VALIDADO.json
```

MANIFESTO-VALIDADO.json deve ser o registro gerado após executar o pacote no Windows e inspecionar os bytes do NSIS: windowsExecutionValidated e migrationBytesVerified true, pacote não retirado e migrationChecksums com versão/arquivo/SHA-256 de todas as migrações idênticos à fonte. O .build.json original registra apenas a construção e ainda não prova esses testes; não alterar flags sem evidência.

O publicador recusa candidatos sem essas verificações antes de acessar AWS. Verifica versão/origem/hash, usa chave imutável com SHA e criação condicional, confere checksum/metadados S3 e baixa todos os bytes pelo HTTPS público para confirmar o hash. Uma URL só é declarada verificada após essa leitura. O candidato Windows anterior foi retirado porque a conversão CRLF alterava checksums SQL publicados na1.3.1; a correção força LF e confere os bytes do source/stage. Acompanhe o [registro atual](VALIDACAO-1.4.0.json) para o novo pacote; o1.3.1 histórico não contém estas alterações. Testar o build no Linux não certifica assinatura ou execução Windows.

## Recuperação

As funções desktop de exportar/restaurar cópia portátil não são oferecidas pela UI web. Preserve snapshots RDS, backups EFS e a seed/segredos da mesma instalação. Restore deve ocorrer em recursos isolados e validar schema, dados, RLS e credenciais antes de trocar o destino. Antes de iniciar workers restaurados, invalide sessões/revisões antigas e reconcilie trabalhos/recibos e efeitos nas plataformas; um snapshot pode preceder um anúncio já criado. Não iniciar os workers diretamente em uma cópia antiga sem esse procedimento. O fluxo automatizado de restore da AWS ainda não foi homologado.

## Validação local

`cfn-lint1.60.1` validou os dois templates. Testes controlados verificam ordem de snapshot/migração/ativação e falhas sem liberação do serviço. PostgreSQL real com role migradora sem superuser/BYPASSRLS verifica cadastro, isolamento e permissões; Chromium exercita o cadastro web. Esses ensaios não substituem um deploy real, restauração AWS ou homologação Ads.

CA RDS pública: `https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem`, SHA-256 `90a6f1a7978a1b1b096dca6c57511ca48d3b8cf052f8e704baf358f34ea2f21b`. Para atualizar a CA, obter a fonte oficial, conferir validade/cadeia, atualizar o hash documentado, reexecutar testes de TLS e reconstruir a imagem. Nunca usar `rejectUnauthorized:false`.

## Assinatura web via Stripe

A versão web inclui o módulo de assinatura mensal de R$79,90 com ferramentas de anúncios, conforme decisão do usuário. Até configurar Stripe, recursos pagos ficam bloqueados. Windows continua local sem assinatura. Consulte [Operação Stripe](billing/OPERACAO-STRIPE.md) para catálogo, webhook, Secrets Manager, parâmetros do deploy, separação test/live e roteiro de staging. As permissões Stripe pertencem somente à execução da aplicação; o migrador não recebe as chaves. Não há pagamento ou deploy real validado nesta sessão.
