# GAIA-10.0 — Guia de Deploy AWS Posterior, Rollback e Gates Externos

> **IMPORTANTE:** Esta branch (`base44/gaia-fonte-unica-20261218`, derivada de `sync/pandora-production-20261218` / `f8ef4b28`) contém apenas correções na fonte + testes locais. **Nenhum deploy AWS, alteração de DNS, envio de e-mail real ou cobrança real foi executado.**

---

## 1. Gates obrigatórios ANTES do deploy em produção

### A. Gate visual (David Ferreira Magalhães)
Todos os ajustes de UI/UX abaixo estão **aplicados na branch, aguardando teste visual David**:
1. Home 3D (`/`, `/?lang=en`) em desktop e mobile — validar que a Home 3D original renderiza sem redirecionamento `mobile-lite` e sem orbe dourado inventado.
2. Seletor `PT | EN` único (`#gaia-seletor-unico`) em todas as páginas — sem duplicação, sem corte em mobile/desktop, estado ativo coerente.
3. Pandora One (`/pandora-one`, `/pandora-one?lang=en`) — validar `style.css` carregando `200`, ícones SVG sem tofu, sem botão flutuante cobrindo composer no mobile, contraste light/dark.
4. Gaia Tax (`/tax`, `/tax/planos`, `/tax/app?lang=en`) — validar tagline `"Planos a partir de R$ 49,90/mês"` / `"from US$ 9.90/month"`, banner EN informando workspace em português, aviso de não homologação Receita Federal.
5. Contraste WCAG AA light/dark, toque mínimo 44px, inputs 16px, tabelas com scroll-x e impressão (`@media print`).

### B. Gates externos / operacionais (fora do repositório)
1. **E-mail transacional / DKIM / SPF / DMARC / SES / SMTP:** validar credenciais e entrega em ambiente staging/produção após deploy.
2. **Stripe EN live:** validar Payment Links dos 15 serviços avulsos + planos (incluindo `tax-advocacia` → `K0W` e `tax-escritorio` → `K0X`), webhook `https://gaia.lamayoai.com:9443/api/webhooks/stripe-live` em modo teste (`stripe-test`) antes de live, com `STRIPE_INTL_ENABLED=true`.
3. **Mercado Pago PT:** validar fluxo real em sandbox/produção com `external_reference` e idempotência.
4. **Voz Kokoro & Spot GPU:** validar `http://127.0.0.1:18743/health` na EC2 (PT `pf_dora`, EN `af_heart`, sem `bf_emma`) e fallback Spot → local.
5. **CloudFront / API Gateway / Lambda:** após publicar as 4 Lambdas atualizadas, invalidar cache CloudFront (`/*`) para garantir que HTML antigo com `&lang=` em assets não seja servido.

---

## 2. Passo a passo de Deploy AWS Posterior (quando aprovado por David)

### Passo 1 — Backup pré-deploy na EC2 e Lambdas
```bash
TS=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p /var/backups/gaia-$TS
cp -a /opt/gaia-public-portal/gateway.py /var/backups/gaia-$TS/
cp -a /opt/gaia-nemisis-client/current-release /var/backups/gaia-$TS/
cp -a /opt/gaia-tax-app/tax/http /var/backups/gaia-$TS/tax-http
cp -a /opt/pandora-one/ui-v1 /var/backups/gaia-$TS/pandora-ui-v1
cp -a /opt/pandora-one/voice/voice_server.py /var/backups/gaia-$TS/
cp -a /usr/local/gaia-stripe-intl-live/processor.py /var/backups/gaia-$TS/
```

### Passo 2 — Sincronizar fonte única e serviços na EC2
```bash
# 1. Fonte única canônica
sudo rsync -av production-20261218/content/ /opt/gaia-content/

# 2. Cliente Nemesis (Home 3D, gaia-lang-pref.js, SW v16, CSS a11y/print)
sudo rsync -av --exclude='backups/' production-20261218/opt-gaia-nemisis-client/current-release/ /opt/gaia-nemisis-client/current-release/

# 3. Gateway público (aliases, HEAD, headers de segurança/cache, sem gpc2-inject)
sudo install -m 0644 production-20261218/opt-gaia-public-portal/gateway.py /opt/gaia-public-portal/gateway.py

# 4. Gaia Tax (views.py + mockup.js sem overlay posicional Stripe)
sudo install -m 0644 production-20261218/opt-gaia-tax-app/tax/http/views.py /opt/gaia-tax-app/tax/http/views.py
sudo install -m 0644 production-20261218/opt-gaia-tax-app/tax/http/mockup.js /opt/gaia-tax-app/tax/http/mockup.js

# 5. Pandora One UI + Voice (ícones SVG, SW v16, sem bf_emma)
sudo rsync -av production-20261218/opt-pandora-one-ui-v1/ /opt/pandora-one/ui-v1/
sudo install -m 0644 production-20261218/opt-pandora-one-voice/voice_server.py /opt/pandora-one/voice/voice_server.py

# 6. Stripe Intl Processor (15 serviços avulsos + cotas diárias 50/150/400/300)
sudo install -m 0755 production-20261218/usr-local-gaia-stripe-intl-live/processor.py /usr/local/gaia-stripe-intl-live/processor.py
```

### Passo 3 — Reiniciar serviços systemd e validar saúde local
```bash
sudo systemctl restart gaia-public-portal gaia-tax pandora-one-ui pandora-one-voice
curl -fsS http://127.0.0.1:18743/health
curl -fsSI http://127.0.0.1:8094/pandora-one/style.css?v=20261218c1
```

### Passo 4 — Publicar as 5 Lambdas atualizadas (somente após aprovação)
Empacotar e publicar cada diretório de `production-20261218/lambdas/`:
- `gaia-nemisis-public-catalog`
- `gaia-nemisis-public-checkout`
- `gaia-tax-edge-proxy`
- `gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ`
- `gaia-nemisis-whatsapp-webhook`

Em seguida, invalidar o CloudFront (`aws cloudfront create-invalidation --distribution-id <DIST_ID> --paths "/*"`).

---

## 3. Rollback imediato
```bash
# Restaurar EC2 a partir do snapshot $TS
sudo cp -a /var/backups/gaia-$TS/gateway.py /opt/gaia-public-portal/gateway.py
sudo rsync -av /var/backups/gaia-$TS/current-release/ /opt/gaia-nemisis-client/current-release/
sudo rsync -av /var/backups/gaia-$TS/tax-http/ /opt/gaia-tax-app/tax/http/
sudo rsync -av /var/backups/gaia-$TS/pandora-ui-v1/ /opt/pandora-one/ui-v1/
sudo cp -a /var/backups/gaia-$TS/voice_server.py /opt/pandora-one/voice/voice_server.py
sudo cp -a /var/backups/gaia-$TS/processor.py /usr/local/gaia-stripe-intl-live/processor.py
sudo systemctl restart gaia-public-portal gaia-tax pandora-one-ui pandora-one-voice
# Para Lambdas: reverter alias/versão publicada no AWS Lambda Console ou CLI.
```
