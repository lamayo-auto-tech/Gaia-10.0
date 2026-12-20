# DR Seguro — Pagamentos, OAuth, E-mail, WhatsApp e DNS

**Regra absoluta:** Em operação normal, pagamentos configurados (Mercado Pago, Stripe, preços, SKUs e webhooks) **não são modificados**. Este guia descreve exclusivamente o procedimento de contingência em caso de apagão total da AWS.

## 1. Pagamentos (Separação Canônica Preservada)
- **Brasil / Português (`PT-BR`):** Moeda `BRL`, provedor **Mercado Pago** (Pix, cartão, boleto). Nunca ativar Stripe em PT.
- **Internacional / Inglês (`EN`):** Moeda `USD`, provedor **Stripe**. Nunca ativar Mercado Pago em EN.
- **GAIA TAX:** Sempre `PT-BR` / `BRL` / Mercado Pago, sem promessa de homologação da Receita Federal.

### Procedimento DR para Webhooks (somente após cutover DNS para Azure)
1. **Mercado Pago:** Se o domínio continuar `https://gaia.lamayoai.com`, a URL do webhook não muda! Apenas garanta que as variáveis de ambiente de produção (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`) sejam restauradas via **Azure Key Vault** no serviço `gaia-portal-api` e `gaia-tax-api`.
2. **Stripe:** Links `https://buy.stripe.com/...` continuam idênticos. Restaurar `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` via Azure Key Vault; testar entrega de evento no painel Stripe após DNS apontar para Azure.
3. **Verificação de segurança:** Antes de abrir tráfego, conferir que o webhook valida assinatura HMAC (Mercado Pago / Stripe) e que o ledger de entitlement reconcilia assinatura → plano → cota.

## 2. Google OAuth (`/api/auth/google/start` & `/auth/google/callback`)
- Como o domínio público permanece `https://gaia.lamayoai.com`, as Redirect URIs cadastradas no Google Cloud Console (`https://gaia.lamayoai.com/auth/google/callback`) **continuam válidas sem alteração**.
- Restaurar `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` via Azure Key Vault no arquivo de ambiente do serviço de autenticação (`0600`).
- Testar login com Google tanto em `/cliente.html` quanto em `/cadastro.html` (`#cadastro-google-btn`).

## 3. E-mail (Azure Communication Services — `mail.lamayoai.com`)
- Já hospedado na Azure (`rg-gaia-mautic-email`). Independe totalmente da AWS.
- Em caso de apagão AWS/SES, apontar também os e-mails transacionais (confirmação de conta e recuperação de senha) para `noreply@mail.lamayoai.com`.
- Manter supressão permanente (`gaia_marketing.suppression`, 293+ hashes SHA-256) restaurada **antes** de reativar qualquer timer do Mautic!

## 4. WhatsApp & Links Públicos
- Links diretos de suporte WhatsApp são estáticos no HTML/JS e continuam operando automaticamente após o restore.

## 5. DNS (`lamayoai.com` / `gaia.lamayoai.com`)
- Manter zona DNS espelhada (exportação dos registros A, CNAME, TXT SPF/DKIM/DKIM2/DMARC).
- Em apagão do Route 53, trocar NS no registrador do domínio para Azure DNS Zone pré-populada com os mesmos registros TXT de e-mail e o registro `A` apontando para o IP público da VM DR na Azure.
- Provisionar certificado TLS válido via Certbot (Let's Encrypt) no Nginx da Azure antes de virar o tráfego.
