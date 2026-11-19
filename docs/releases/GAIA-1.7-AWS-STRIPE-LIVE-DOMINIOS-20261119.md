# GAIA 1.7 | AWS, dominio, Stripe LIVE e seguranca de assinaturas
Data: 2026-11-19. Trabalho em desenvolvimento; NAO habilita cobranca nem publica EXE.

## AWS: resultado REAL de leitura

- Conector usa AWS account 140802445167.
- Route 53: ListHostedZones retorna 0 zonas nesta conta.
- Route 53 Domains: ListDomains retorna 0 dominios nesta conta.
- EC2 sa-east-1: 0 instancias.
- ACM us-east-1 e sa-east-1: 0 certificados.
- S3: 0 buckets.
- Consulta publica confirma que gaia.com e dominio registrado por outra parte desde 1992; NAO usar gaia.com sem documento de titularidade.
- CheckDomainAvailability na AWS retornou DONT_KNOW para gaia.com e alternativas. Isto nao confirma disponibilidade e a API sofreu throttling. Uma segunda consulta na integracao Wix retornou REGISTERED para gaia.com; e AVAILABLE para gaiaautomacao.com, gaiaads.ai, gaiainteligente.com, gaiaadsplatform.com e gaiaflow.app, entre outros. Disponibilidade pode mudar; NAO comprar automaticamente.
- Ate decisao do proprietario e aquisicao, preservar site Wix:
  https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/

## Stripe LIVE: auditoria READ ONLY

Account acct_1SHv6DQvWqPHe8qG, nome Lamayo Publi, country BR, business_type individual:
- charges_enabled=true, payouts_enabled=true, details_submitted=true
- requirements.currently_due=[], disabled_reason=null.
- card_payments capability active; boleto_payments active.
- 2 payment method configurations; ambas mostram card.available=true,
  pix.available=false e pix.display_preference=off. PIX NAO DISPONIVEL
  PARA A CONTA ATUAL. Nao prometer Pix ou Pix recorrente.
- 12 webhook endpoints listados, 6 habilitados e 6 desabilitados. Sao
  compartilhados com OUTROS PROJETOS, inclusive URLs de servicos externos.
  NAO deletar/desabilitar endpoints sem associacao e autorizacao.
  Nao foi identificado endpoint dedicado GAIA com versao de API fixada,
  segredo separado e eventos minimos de assinatura/refund/disputa.
- No pageamento mais recente de produtos e precos (primeiras 100
  entradas), nao apareceu objeto GAIA. A conta possui muitos produtos
  de outros projetos; nunca reutilizar seus Price IDs.
- Nenhuma configuracao de Billing Customer Portal encontrada.
- Stripe Tax: APIs GetTaxSettings e GetTaxRegistrations retornam
  "Stripe Tax isn't yet supported for your country". Nao habilitar
  automatic_tax indiscriminadamente sem validacao tributaria.
- Os testes sao de leitura; NAO existe comprovacao E2E de Stripe
  Checkout, invoice.paid e ativacao Premium, nem de tokenizacao/desafio
  dispositivo, reversao de licencas apos chargebacks, ou sessao Windows.

## Controles obrigatorios antes de habilitar Stripe LIVE para GAIA

1. Uma conta Stripe LIVE existente nao significa que GAIA esta pronta.
2. Criar produtos/prices GAIA isolados, aprovados e em BRL:
   Starter R$ 39,90/mes, Pro R$ 79,90/mes,
   Studio R$ 159,90/mes; sem misturar outros tenants.
3. Segredo de API somente servidor AWS Secrets Manager; minimo escopo,
   rotacao, IAM role de execucao ECS/Lambda, sem log, sem Electron.
4. Stripe Checkout hospedado, HTTPS, preco do servidor, Idempotency-Key,
   tenant autenticado e controle contra varias sessoes simultaneas.
5. Webhook NOVO exclusivo GAIA, HTTPS, eventos necessarios, versao fixa,
   segredo de assinatura independente, raw body, timestamp tolerado,
   deduplicacao por event.id, replay guard, processamento assincrono.
6. Licenca Ed25519 apenas apos invoice.paid verificado e reconciliado
   com subscription/customer/price/tenant/valor/currency; expiracao,
   revogacao, chargeback, refund, cancelamento e payment_failed.
7. Produto Free nao depende de compra. Nao liberar Premium via redirect
   "success" nem via status local nao-assinado.
8. Stripe Radar/3DS/avisos de fraude/controles de equipes e chaves
   restritas exigem revisao no Dashboard. A API de leitura aqui NAO
   confirmou configuracoes internas; nao afirmar que estao ativas.
9. Pix so depois que a conta Stripe devolver pix.available=true,
   metodo aplicavel ao tipo de transacao e conciliacao por webhook.
   Nao supor Pix Automatico para assinaturas.
10. Tributos/nota fiscal Brasil: Stripe Tax indisponivel nesta conta.
    Encaminhar a avaliacao tributaria ao responsavel e implementar
    emissao externa conforme lei aplicavel antes de cobrancas reais.
11. Passar teste sandbox E2E e validacao autorizada em producao,
    incluindo uma transacao controlada e reversao, sem perda de valores.
12. Exigir teste Windows real antes de assinatura/release do executavel.

## Infraestrutura existente no repositorio

O `infra/aws/cloudformation.json` antigo e complexo (RDS privado com
protecoes, EFS, ALB, ECS/Fargate, CloudFront e S3). Executa-lo diretamente
cria recursos cobrados e retidos mesmo se o servico estiver parado.
`infra/aws/deploy.mjs` exige Docker, AWS CLI e checkpoint Git limpo.
Nenhum desses stacks foi criado aqui; nenhuma estimativa de custo foi
aprovada. Realizar revisao de custo, IAM, certificados, dominios e
segredos antes de provisionar.

### Ferramenta de validacao criada

`infra/aws/stripe-live-preflight.mjs`: leitura da API Stripe LIVE,
falha segura se chave nao for LIVE, dominio webhook nao for HTTPS,
nao houver webhook dedicado, precos nao baterem ou conta nao estiver
habilitada. Nunca executa POST. Emite JSON de diagnostico sem segredos.
Por design `readyForCommercialRelease=false` ate homologacao fora do
script. Testes locais com mocks em
`tests/cloud/stripe-live-preflight.test.mjs`.

Nao inserir `sk_live_` em variaveis `VITE_*`, codigo GitHub, HTML
publico ou em logs. Executar a ferramenta somente em backend confiavel,
com chave injetada por gerenciador de segredos.

## Release 1.7

Branch: feature/gaia-1.7-aws-stripe-security-20261119
A versao 1.7 encontra-se em DESENVOLVIMENTO. O manifest publico
`website/download-channel.json` continua com 1.5.0 de avaliacao,
sem cobrancas. O GAIA 1.6 Windows nao foi homologado/compilado.
NAO dizer que o EXE 1.7 ou checkout Stripe da GAIA estao prontos.

## Bloqueios e decisoes pendentes

- Escolha e aquisicao explicita do dominio (registrador + preco).
- Prova de delegacao DNS e certificado ACM, depois CloudFront/ALB,
  nunca alterar gaia.com que pertence a outra entidade.
- Plano de custos AWS e autorizacao para recursos cobrados.
- Configuracoes financeiras/tributarias e metodo Pix elegivel.
- Checkout live dedicado com licenca de uso, webhook e E2E.
- Runner Windows e instalador 1.7 testado.
