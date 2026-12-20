# Arquitetura Gaia — estado verificado em 2026-12-20

## Visão geral

```text
Usuário
  -> DNS Route 53: gaia.lamayoai.com
  -> Pandora 3 EC2/nginx e/ou API Gateway HTTP
  -> Lambdas públicas, portal, Tax edge, pagamentos e WhatsApp
  -> Serviços na Pandora 3: portal, auth, Tax, Pandora One, voz, imagem, Telegram, WhatsApp, mailer
  -> PostgreSQL/MariaDB locais, DynamoDB/SQS/SSM/SES/S3 na AWS
  -> Azure OpenAI GPT-4o/GPT-5.4-mini, Azure Email/Mautic, VM Azure A10 quando ligada
  -> Mercado Pago PT/BRL, Stripe EN/USD, Google login, Meta/WhatsApp
```

## AWS principal

- Conta de produção: `495331822182`.
- Região: `us-east-1`.
- Pandora 3: EC2 `i-0a3d43cb64412c57a`, `r7a.4xlarge`, `us-east-1a`.
- IP público/elástico verificado: `35.174.47.70`.
- Disco raiz verificado: 2,0 TB, cerca de 4% usado em 2026-12-20.
- API Gateway HTTP: `igmixxbch2`.
- Zona Route 53: `lamayoai.com`, ID `Z08449875VMKFN9ZZONI`.
- SES: identidade `lamayoai.com` verificada, DKIM bem-sucedido, MAIL FROM `bounce.lamayoai.com` bem-sucedido.
- Buckets S3 conhecidos: `cf-templates-1v0yam07l9cd1-us-east-1`, `gaia-correcoes-495331822182-20261216`, `gaia-nemisis-backups-495331822182-us-east-1`.

## Lambdas

| Função | Runtime | Memória | Timeout | Papel |
|---|---|---:|---:|---|
| `gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ` | Python 3.12 | 512 MB | 29 s | portal, páginas, admin, Pandora One |
| `gaia-nemisis-payment-ingress` | Python 3.12 | 128 MB | 5 s | oferta e webhook Mercado Pago |
| `gaia-nemisis-public-catalog` | Python 3.12 | 512 MB | 5 s | catálogo/assinaturas |
| `gaia-nemisis-public-checkout` | Python 3.12 | 512 MB | 8 s | planos/checkout |
| `gaia-nemisis-stripe-ingress-live` | Python 3.13 | 256 MB | 15 s | webhook Stripe live |
| `gaia-nemisis-stripe-ingress-test` | Python 3.13 | 256 MB | 15 s | webhook Stripe test |
| `gaia-nemisis-whatsapp-webhook` | Python 3.12 | 256 MB | 15 s | webhook WhatsApp |
| `gaia-tax-edge-proxy` | Python 3.12 | 256 MB | 27 s | borda Gaia Tax |

Em 2026-12-20, sete Lambdas batiam por hash com `production-20261218/lambdas/`; a Lambda do portal tinha diferença no `$LATEST`, registrada neste pacote como diff/arquivos auxiliares.

## Pandora 3

Serviços ativos relevantes verificados: nginx, PostgreSQL 16, MariaDB, PHP 8.3 FPM, Ollama, fail2ban, Gaia auth/central/preview, portal API, portal privado TLS, public portal, Tax API/DANFSe/RTC regular/RTC simples/TLS/worker, Pandora One/UI/voz/imagem/Ollamas, Telegram, WhatsApp, transactional mailer, download e Stripe live webhook.

Portas públicas observadas: 22, 80, 443, 8443 e 9443. Serviços internos principais em loopback: PostgreSQL 5432, MariaDB 3306, Mautic 8088, Tax 8092/8093/8095/8096, Ollama 11434/11436/11437/11438 e APIs internas diversas. Em restauração, não abrir porta interna sem necessidade e autenticação.

## Gaia Tax

- Motores oficiais Receita registrados: Regime Regular 1.7.3, Simples Nacional 1.0.2 e DANFSe 1.0.0.
- Serviços RTC regular, RTC simples e DANFSe separados.
- Watcher de versão RFB e timer próprios.
- Billing Mercado Pago e reconciliador próprios. Ver `MERCADO-PAGO.md`.
- Não afirmar homologação pela Receita.

## Pandora One e modelos

- Interface em `/pandora-one`, backend na Pandora 3.
- Azure GPT-4o em produção e referência a GPT-5.4-mini no admin/OpenHands.
- Fallback local Ollama.
- OpenHands executor em `/opt/gaia-developer/openhands_runner.py`, painel na UI e cotas por plano no backend.
- Voz e imagem como serviços locais.
- VM Azure A10 é reforço de processamento quando ligada e com worker instalado; não é substituta automática da Pandora 3.

## Mautic e prospecção

- Mautic 5.2.12 em `/opt/gaia-mautic/web`, PHP 8.3 FPM, MariaDB, loopback `127.0.0.1:8088`.
- Cron em `/etc/cron.d/gaia-mautic`.
- Nginx loopback `gaia-mautic-loopback`.
- Schema/engine de marketing em `/opt/gaia-marketing/`.
- Azure Email `mail.lamayoai.com` verificado para envio; SES usa `bounce.lamayoai.com` como MAIL FROM.
- Configuração secreta do Mautic não entra no Git. Recriar `local.php` a partir de template e segredos do cofre.

## Azure

- Assinatura conhecida: `Azure subscription 1`.
- VM `vm-a10-david`, grupo `rg-vm-a10-david`, East US, `Standard_NV36ads_A10_v5`, IP público conhecido `40.117.141.103`, disco de dados 1 TB.
- Email: grupo `rg-gaia-mautic-email`, Email Communication Service `gaia-email-mautic`, Communication Service `gaia-mautic-comunicacao`, domínio `mail.lamayoai.com`.
- OpenAI: recurso `pandora-astra-australiaeast` em Australia East para GPT-4o; outros recursos/modelos devem ser conferidos no portal durante restauração.
- A VM pode estar desligada/desalocada por decisão de custo. Estado operacional deve ser conferido antes de qualquer restauração.

## DNS essencial

- `gaia.lamayoai.com A 35.174.47.70`
- SPF principal SES, DKIM SES e DMARC principal.
- `bounce.lamayoai.com` MX/SPF SES.
- `mail.lamayoai.com` SPF Azure, verificação Microsoft, DMARC próprio e DKIM Azure selector1/selector2.
- Detalhes verificados em `INVENTARIO-AWS-AZURE.md`.
