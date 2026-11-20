# GAIA 1.8 | AWS e Stripe | estado real (19/11/2026)

## Escopo
Migração do GAIA Windows e do licenciamento para AWS. Prioridade: cobrança recorrente **somente cartão** via Stripe Checkout hospedado, verificada por webhook assinado, reconciliação e entitlement idempotente. Nenhum cliente pode ser cobrado se o Premium não puder ser entregue.

## Identidade e recursos auditados
- AWS: conta `140802445167`. Região primária de dados: `sa-east-1`.
- Route 53: hosted zone `gaiaautomacao.com`, sem registro de domínio constatado em Route 53 Domains. Ter uma zona DNS não equivale a possuir o domínio.
- S3: `gaia-18-web-140802445167` e `gaia-18-installers-140802445167`, ambos privados e com SSE-S3. Bucket de instaladores estava vazio na auditoria.
- CloudFront: distribuição `E2A8MOGQPS9YOI`, origem privada via OAC, WAF anexado. URL técnica: https://d8enwr2wi9twq.cloudfront.net/
- WAF: regras KnownBadInputs e RateLimit1000 existentes; adicionadas `AWSCommonProtection`, `AWSIpReputation`, `CheckoutEndpointRateLimit` (60 requisições / 300 s por IP no prefixo /api/checkout). O WAF da vitrine não protege automaticamente outras APIs externas.
- ECR: stack `gaia-18-registry` em CREATE_COMPLETE; imagens imutáveis e scanning no push.
- Banco AWS: novo alvo dedicado `gaia-18-db` por template `infra/aws/gaia18-rds.json`, com subnets privadas, sem rota pública, RDS criptografado, sem acesso público, segredo RDS gerenciado, retenção de backup de 7 dias, proteção contra exclusão. Ainda não implica migração da base Supabase nem cutover.
- Secrets Manager: `gaia/1.8/stripe-live-card` existe, porém a versão `AWSCURRENT` estava indisponível na verificação. Não possui credencial live utilizável confirmada.
- Stripe: conta Lamayo Publi, `charges_enabled=true`, `payouts_enabled=true`, capacidade `card_payments=active`, nenhuma assinatura ativa identificada e nenhum webhook específico GAIA.
- GAIA Windows: candidate real 1.5.0 no Vercel Blob e no Wix, sem assinatura Authenticode, teste Windows nativo, checkout comercial ou licença paga. **Não renomear o arquivo 1.5 para 1.8**.

## Restrições obrigatórias
1. Checkout público fechado até funcionar a cadeia autenticada **login -> pedido -> Checkout Stripe (subscription, card-only) -> webhook com assinatura sobre corpo bruto -> evento persistido -> verificação GET Stripe -> licença idempotente -> Premium no Windows**.
2. Webhook não concede Premium sozinho. Tratar `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`, reembolso, contestação e expiração. Reconciliação durável após falhas e eventos duplicados.
3. Segredos nunca no GitHub, instalador ou frontend. Usar IAM mínimo, Secrets Manager, TLS, WAF e limites de requisições. Evitar alterar configurações globais da conta Stripe, que também atende outros produtos.
4. Não lançar versão 1.8 ou ativar cobranças por simples mudança de texto. Gerar EXE real com hash, atestar em Windows 10/11, verificar serviço de licenças e publicar arquivo **real** no bucket AWS com entrega HTTPS.
5. Domínio exige registro confirmado e dados legais verificados; zona hospedada sem domínio não cria propriedade. Depois registrar/validar nomeservers, solicitar certificado ACM em us-east-1, criar aliases Route 53 e configurar CloudFront TLS.
6. RDS e WAF/ECR podem gerar custos AWS. RDS novo não apaga Supabase e não transfere dados automaticamente. Backup, plano de recuperação e aprovação de cutover antes de migrar qualquer dado real.

## Sequência para liberação de produção
- Consolidar branches de desenvolvimento em PR revisável, resolver CI, pagamentos e desktop sem apagar funcionalidade existente.
- Preparar migração de origem Supabase para RDS dedicado com inventário de esquemas/usuários, backup cifrado e teste de restauração. Não modificar Flower/outros projetos.
- Provisionar backend containerizado em ECS/Fargate ou alternativa AWS, atrás de HTTPS e WAF próprio, com logs/alarme e rollback.
- Vincular o segredo Stripe de **acesso restrito** após configuração segura. Criar somente preços aprovados com política fiscal definida.
- Executar testes reais com conta/testmode isolada; validação live sem cobrança indevida. Checkout restrito a `card` e assinatura recorrente, 3DS adaptativo via Stripe.
- Testar compra, renovação, inadimplência, estorno, disputa, replay e entrega Premium. Só então ativar CTA de assinatura no Windows e publicar 1.8.

## Atualização verificada: banco disponível e compilação bloqueada
- CloudFormation `gaia-18-database`: CREATE_COMPLETE. RDS `gaia-18-db`: available, PostgreSQL 17.11, encrypted=true, publiclyAccessible=false, deletionProtection=true, 7-day backup, segredo gerenciado pelo RDS. Nenhuma migração realizada.
- AWS CodeBuild: código do build candidate em `infra/aws/gaia18-codebuild.json`, `infra/aws/buildspec-windows-candidate.yml` e `scripts/aws/publish-candidate.mjs`. Template validado pelo CloudFormation, porém a criação da stack `gaia-18-builder` falhou em `CandidateProject`: `User is not authorized to access connection`, porque GitHub CodeConnections `gaia-1-8-github-private-source` permanece PENDING. Stack entrou em ROLLBACK. Sem projeto CodeBuild funcional, build ou EXE 1.8.
- Supabase GAIA-Licensing-Sandbox continua ACTIVE_HEALTHY, PostgreSQL 17.11, 28 tabelas sob `gaia_licensing` protegidas por RLS; 4 pedidos históricos na `wallet_orders`, 3 associações, 1 callback em inbox, 2 observações de status e registros operacionais. Não modificar dados nem interromper o sistema até backup, comparação de esquema e plano de reconciliação.
- Conexão GitHub usada pelo CodeBuild deve ser concluída no painel AWS em us-east-1, autorizando a GitHub App para `keday49c/Gaia-10.0`. Recriar stack e só iniciar build após status AVAILABLE. Este processo gera candidato não assinado, Stripe OFF.
- Existe também PR #9 com evolução independente 1.8. Antes de qualquer merge, consolidar a branch de segurança com essa linha para evitar regressão e perda de versionamento.
