# Mapa de Contingência AWS → Azure (Apagão Total AWS)

Este documento mapeia cada componente de produção na AWS (`us-east-1`) para sua réplica equivalente na Microsoft Azure, permitindo reconstrução completa sem perda de arquitetura ou exposição de segredos.

| Camada | Origem AWS (Produção Atual) | Réplica Azure (DR) | Estratégia de Cutover | RTO / RPO Alvo |
|---|---|---|---|---|
| **Compute Core** | EC2 Pandora 3 (`i-0a3d43cb64412c57a`) | Azure VM Ubuntu (`vm-gaia-dr-core` via `iac/azure-replica.bicep`) | Provisionar Bicep + rodar `bootstrap_azure_replica.sh` + restaurar `.tar.gz.enc` | RTO ~45 min / RPO 24h |
| **GPU Pesada** | Já opera na Azure (`vm-a10-david`) | Mesma `vm-a10-david` (24/7) | Atualizar regra NSG/firewall porta `8787` para aceitar o novo IP público da VM DR Azure | RTO ~5 min |
| **Edge / API Gateway / 4 Lambdas** | API Gateway `igmixxbch2` + 4 Lambdas Python | Nginx TLS (Let's Encrypt) + camada WSGI/ASGI Python (`portal-edge`) ou Azure Container Apps | Mesmo comportamento de rotas, CSP `self` + Blob Storage e tradução EN | RTO ~15 min |
| **PostgreSQL** | Local Pandora 3 (`gaia_nemisis`, `gaia_nemisis_auth`) | Azure Database for PostgreSQL Flexible Server (ou container PostgreSQL 16 em `docker-compose.replica.yml`) | `pg_restore` / `psql < gaia_nemisis.sql` e `gaia_nemisis_auth.sql` a partir do backup criptografado | RPO 24h |
| **MariaDB (Mautic)** | Local Pandora 3 (`gaia_mautic`) | Container MariaDB 10.11 em `docker-compose.replica.yml` | `mysql gaia_mautic < gaia_mautic.sql` + restaurar `/opt/gaia-mautic/web/config/local.php` | RPO 24h |
| **Ledger de Cotas** | SQLite `/var/lib/pandora-one/azure_usage.sqlite3` | Mesmo arquivo SQLite restaurado em `/var/lib/pandora-one/` | Cópia direta a partir do snapshot criptografado | RPO 24h |
| **Storage de Artefatos (`.exe`, `.mp4`, `.jpg`)** | S3 `gaia-nemisis-backups-495331822182-us-east-1` | Azure Storage Account (`stgaia*` container `gaia-artifacts` + SAS URLs de 5 min) | Configurar `GAIA_STORAGE_BACKEND=azure_blob` (ou S3 compatível MinIO) e atualizar `media-src`/`img-src` na CSP | RTO ~10 min |
| **Modelos IA** | Já opera na Azure (`pandora-astra-australiaeast`) | Mesmo endpoint `gpt-4o` & `gpt-5.4-mini` | Zero migração — apenas injetar `/etc/pandora-one/azure.env` a partir do Azure Key Vault | RTO ~2 min |
| **E-mail Marketing & Transacional** | Azure Email ACS (`mail.lamayoai.com`) + SES (`bounce.lamayoai.com`) | Azure Email ACS (`mail.lamayoai.com`) assume 100% marketing + transacional | Zero migração de domínio; apenas apontar transacional para `noreply@mail.lamayoai.com` | RTO ~5 min |
| **DNS** | Route 53 (`lamayoai.com`) | Azure DNS Zone ou Cloudflare DNS (failover de registro `A` para IP da VM DR Azure) | Reduzir TTL para 60s e atualizar registro `A` de `gaia.lamayoai.com` | Propagação ~2-15 min |

> **Nota de transparência (Auditabilidade):** O kit IaC, inventários, runbook e backup externo criptografado real (`S3` + `vm-a10-david`) estão concluídos; entretanto, um **teste de restauração isolado (DR Restore Drill)** ainda não foi executado em ambiente limpo e permanece listado como pendência operacional recomendada.
