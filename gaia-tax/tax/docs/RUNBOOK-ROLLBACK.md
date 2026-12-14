# Runbook Operacional e Rollback — Modulo GAIA TAX

## 1. Principio de Isolamento Zero-Impacto
O modulo **GAIA TAX** opera em processos e portas exclusivamente loopback (`127.0.0.1:18081` e `127.0.0.1:18082`), schema PostgreSQL dedicado (`gaia_tax`), usuario Linux/PG de menor privilegio (`gaia_tax_app`), flags fail-closed em `/etc/gaia-tax/tax-flags.env` e worktree isolado (`/home/ubuntu/GAIA-NEMISIS-tax`, branch `feat/gaia-tax-v1`).
Nenhuma rota publica do portal legado GAIA-NEMISIS (`/`, `/planos`, `/contratar`, `/assinaturas`, `/cliente.html`, `/health`) ou porta `8096-8103` depende do modulo GAIA TAX.

## 2. Rollback Imediato de Funcionalidade (Flags -> False, ~2 segundos)
Caso qualquer recurso do modulo precise ser desligado em emergencia sem parar os daemons:
```bash
sudo sed -i 's/=true$/=false/gi' /etc/gaia-tax/tax-flags.env
sudo systemctl restart gaia-tax-api.service gaia-tax-worker.service
```
Confirmacao esperada: `curl -fsS http://127.0.0.1:18082/api/tax/v1/plans` retorna `buyable_count: 0` e `/tax`, `/admin/tax/precos` retornam `404`.

## 3. Rollback Total dos Servicos GAIA TAX (~5 segundos)
Para interromper completamente os processos do modulo GAIA TAX mantendo 100% do GAIA-NEMISIS legado operacional:
```bash
sudo systemctl stop gaia-tax-worker.service gaia-tax-api.service gaia-tax-rtc-regular.service
sudo systemctl disable gaia-tax-worker.service gaia-tax-api.service gaia-tax-rtc-regular.service
```
Verificacao imediata do legado:
```bash
curl -fsS https://gaia.lamayoai.com/health
sudo systemctl --failed
```

## 4. Rollback do Banco de Dados (Somente Aditivo)
As migracoes `001_gaia_tax_schema.sql`, `002_gaia_tax_seed_drafts.sql` e `003_gaia_tax_rls_helpers.sql` residem exclusivamente no schema `gaia_tax`. Nenhuma tabela de `public`, `gaia_portal_v1` ou `nemisis_lab` nem `orders.sqlite3` foi alterada.
Caso seja necessario remover em definitivo o schema em homologacao (apenas apos backup S3 confirmado):
```sql
DROP SCHEMA IF EXISTS gaia_tax CASCADE;
```

## 5. Checklist Antes de Qualquer Ativacao Futura em Producao
1. Validacao contabilidade/juridica externa dos textos de planos, termos de uso e matriz de enquadramento.
2. Publicacao explicita dos precos via backoffice administrativo (`/admin/tax/precos`) e definicao formal de conta/webhook Mercado Pago.
3. Configuracao de roteamento reverso no `gateway.py` (somente quando `TAX_PUBLIC=true` for autorizado).
4. Ativacao gradual por organizacao piloto (`TAX_PILOT_ORGS=<uuid>`) antes de habilitar `TAX_WORKSPACE=true` ou `TAX_SALES=true` globalmente.
