# Inventário AWS/Azure — leitura em 2026-12-20

## AWS

- Conta: `495331822182`.
- Região: `us-east-1`.
- EC2 Pandora 3: `i-0a3d43cb64412c57a`, `r7a.4xlarge`, `us-east-1a`, executando na verificação, IP público/elástico `35.174.47.70`.
- API Gateway HTTP: `igmixxbch2`.
- Integrações API Gateway:
  - portal -> `gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ`
  - Stripe test -> `gaia-nemisis-stripe-ingress-test`
  - Mercado Pago/oferta -> `gaia-nemisis-payment-ingress`
  - Stripe live -> `gaia-nemisis-stripe-ingress-live`
  - checkout -> `gaia-nemisis-public-checkout`
  - WhatsApp -> `gaia-nemisis-whatsapp-webhook`
  - Tax -> `gaia-tax-edge-proxy`
  - catálogo -> `gaia-nemisis-public-catalog`
- Rotas críticas: `/planos`, `/assinaturas`, `/contratar`, `/checkout`, `/oferta/{token}`, `/contratacao/{token}`, `/pagamentos/retorno`, `/webhooks/mercadopago/live`, `/webhooks/mercadopago/test`, `/webhooks/stripe/live`, `/webhooks/stripe/test`, `/tax`, `/tax/{proxy+}`, `/pandora-one`, `/api/admin/expansion`, `/api/admin/expansion.csv`, `/api/pandora-one/openhands/run`.
- DynamoDB conhecido: `gaia-nemisis-ofertas-v1`.
- SQS: filas live/test de Mercado Pago e Stripe referenciadas por variáveis das Lambdas; nomes/URLs devem ser conferidos na AWS durante restauração.
- SSM Parameter Store: parâmetros de assinatura Mercado Pago/Stripe referenciados por nome nas variáveis; valores nunca no Git.
- S3: `cf-templates-1v0yam07l9cd1-us-east-1`, `gaia-correcoes-495331822182-20261216`, `gaia-nemisis-backups-495331822182-us-east-1`.
- SES: `lamayoai.com` verificado, DKIM bem-sucedido, MAIL FROM `bounce.lamayoai.com` bem-sucedido.

## Route 53

Zona `lamayoai.com` (`Z08449875VMKFN9ZZONI`), 16 registros na verificação:

- NS/SOA padrão Route 53.
- `lamayoai.com TXT v=spf1 include:amazonses.com ~all`
- `_dmarc.lamayoai.com TXT v=DMARC1; p=none; adkim=r; aspf=r`
- Três CNAME DKIM SES em `*._domainkey.lamayoai.com`.
- `bounce.lamayoai.com MX 10 feedback-smtp.us-east-1.amazonses.com`
- `bounce.lamayoai.com TXT v=spf1 include:amazonses.com ~all`
- `gaia.lamayoai.com A 35.174.47.70`
- CNAME de validação ACM em `_af1acb51d8817ccbecd8b58ce7a68880.gaia.lamayoai.com`.
- `mail.lamayoai.com MX 10 feedback-smtp.us-east-1.amazonses.com`
- `mail.lamayoai.com TXT v=spf1 include:spf.protection.outlook.com -all` e TXT de verificação Microsoft.
- `_dmarc.mail.lamayoai.com TXT v=DMARC1; p=none; rua=mailto:davidcruner@gmail.com`
- `selector1-azurecomm-prod-net._domainkey.mail.lamayoai.com CNAME selector1-azurecomm-prod-net._domainkey.azurecomm.net`
- `selector2-azurecomm-prod-net._domainkey.mail.lamayoai.com CNAME selector2-azurecomm-prod-net._domainkey.azurecomm.net`

## Azure

- Assinatura: `Azure subscription 1`, ID conhecido `270259ad-aac5-4d76-9ddc-a44bd316606d`.
- VM: `vm-a10-david`, grupo `rg-vm-a10-david`, East US, `Standard_NV36ads_A10_v5`, Windows Server 2025, IP público conhecido `40.117.141.103`, IP privado conhecido `10.0.0.4`.
- Disco de dados: `vm-a10-david-dados-1tb`, Premium SSD v2, 1024 GiB.
- Rede: `vm-a10-david-vnet`, NSG `vm-a10-david-nsg`, interface `vm-a10-david460`.
- Email: grupo `rg-gaia-mautic-email` em Brazil South; `gaia-email-mautic`; `gaia-mautic-comunicacao`; domínio `mail.lamayoai.com`.
- OpenAI: `pandora-astra-australiaeast` em Australia East; implantação GPT-4o conhecida. Conferir modelo/cota/implantação atual no portal.
- Custo VM ligada 24/7 registrado: cerca de US$ 4.856/hora só computação Windows, mais disco/IP. Não religar sem decisão do proprietário.

## Dependências externas

- Mercado Pago: conta, aplicação, collector, access token, webhook secret live/test, preapprovals/pagamentos.
- Stripe: conta, produtos/preços/links EN, webhook secret live/test.
- Google: OAuth/login e projeto `gaia-nemisis-login`.
- Meta/WhatsApp: app, WABA, phone number ID, token e webhook.
- Azure OpenAI e Azure Email: recursos, implantações, cotas, identidade/chaves e domínio verificado.
- GitHub: organização `lamayo-auto-tech`, repositório `Gaia-10.0`, ponte privada `keday49c/aws-ops`.
- Certificados TLS/ACM e chaves privadas fora do Git.

## Bancos verificados na Pandora 3

- PostgreSQL `gaia_nemisis` (48 MB na leitura), `gaia_nemisis_auth` (cerca de 7,9 MB), `gaia_agent_restore_20261130_173251` (cerca de 8,7 MB) e `postgres`.
- Schemas principais em `gaia_nemisis`: `gaia_comercial_v1`, `gaia_marketing`, `gaia_portal_v1`, `gaia_tax` e `nemisis_lab`.
- Tabelas críticas incluem checkout, pedidos, entitlement espelhado, cota, Tax entitlements/offer/order_map/price_product/price_version/usage_ledger, marketing leads/suppression/send_log/events e prospecção.
- MariaDB `gaia_mautic`: 5 segmentos publicados, 5 e-mails/templates publicados e 1 contato interno na leitura.
- Segmentos Mautic: `gaia-tax-pt`, `pandora-one-pt`, `pandora-one-en`, `gaia-nemesis-pt`, `gaia-nemesis-en`.

## Backups verificados

- S3 `gaia-nemisis-backups-495331822182-us-east-1` com backups diários `nemisis/backup-YYYYMMDDT060001Z-*.tar.gz`; mais recente verificado em 2026-12-20 06:30 UTC, cerca de 5,34 MB.
- Backup auth S3 em 2026-12-20 06:30 UTC.
- Backup local `/root/backup-baseline-20261220` com cerca de 2,3 GB e `/root/backup-onda2-20261220-20261220050754` com cerca de 1,1 MB.
- Esses backups continuam dentro da AWS/Pandora; não substituem cópia externa fora da AWS.

## Azure OpenAI verificado pelo status local

- GPT-4o em `pandora-astra-australiaeast`, Australia East, SKU Standard, 50 mil TPM registrados.
- GPT-5.4-mini em Australia East, SKU DataZoneStandard, 200 mil TPM registrados.
- Custo global em modo monitorar/alertar, sem bloqueio; cota por plano continua aplicada.
