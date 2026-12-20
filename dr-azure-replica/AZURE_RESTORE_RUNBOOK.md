# Runbook Passo a Passo — Restauração Completa GAIA na Azure (DR)

**Objetivo:** Subir uma réplica 100% funcional de GAIA NEMISIS, GAIA TAX, Pandora One, OpenHands e Mautic na Microsoft Azure em cenário de indisponibilidade total da AWS.

## Pré-requisitos
1. Repositório Git `lamayo-auto-tech/Gaia-10.0` clonado.
2. Arquivo de backup criptografado `gaia-dr-backup-YYYYMMDD.tar.gz.enc` (disponível na `vm-a10-david` em `D:\GaiaDRBackups\` e no S3 `dr-encrypted/`).
3. Chave mestra de descriptografia (cópia offline do arquivo `/root/.gaia-dr-backup.key` — **nunca armazenar no Git**).
4. Segredos de ambiente salvos no Azure Key Vault (chaves Azure OpenAI, token worker A10, Google OAuth, Mercado Pago, Stripe, ACS Email).

## Passo 1 — Provisionar Infraestrutura DR na Azure (Bicep)
```bash
az group create --name rg-gaia-dr-eastus --location eastus
az deployment group create \
  --resource-group rg-gaia-dr-eastus \
  --template-file dr-azure-replica/iac/azure-replica.bicep \
  --parameters adminUsername=gaiaadmin sshPublicKey="$(cat ~/.ssh/id_rsa.pub)"
```
Anote o `publicIpAddress` retornado.

## Passo 2 — Liberar Comunicação com a `vm-a10-david` (GPU 24/7)
No grupo `RG-VM-A10-DAVID`, adicione regra NSG permitindo TCP `8787` a partir do novo `publicIpAddress` da VM DR Azure.

## Passo 3 — Copiar e Descriptografar o Backup
Na nova VM Ubuntu DR Azure:
```bash
# Copiar gaia-dr-backup-YYYYMMDD.tar.gz.enc de D:\GaiaDRBackups\ (via az storage / scp)
# Verificar integridade SHA-256 contra dr-azure-replica/BACKUP_MANIFEST.json
sha256sum gaia-dr-backup-YYYYMMDD.tar.gz.enc

# Descriptografar usando a chave offline (nunca deixar em diretório público)
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -md sha256 \
  -in gaia-dr-backup-YYYYMMDD.tar.gz.enc \
  -out /tmp/gaia-dr-backup.tar.gz \
  -pass file:/root/.gaia-dr-backup.key

mkdir -p /tmp/gaia-restore
tar -xzf /tmp/gaia-dr-backup.tar.gz -C /tmp/gaia-restore
```

## Passo 4 — Executar Bootstrap e Restaurar Bancos & Arquivos
```bash
sudo bash dr-azure-replica/iac/bootstrap_azure_replica.sh /tmp/gaia-restore
```
O script realiza:
1. Instalação de PostgreSQL, MariaDB, Nginx, Python 3.12, PHP 8.2 (Mautic) e Certbot.
2. Restauração dos bancos PostgreSQL (`gaia_nemisis`, `gaia_nemisis_auth`) e MariaDB (`gaia_mautic`).
3. Restauração do ledger SQLite (`/var/lib/pandora-one/azure_usage.sqlite3`) e dos dados OpenHands (`/var/lib/gaia-openhands/`).
4. Sincronização do código-fonte do repositório `production-20261218/` para `/opt/`.
5. Recarga das unidades systemd sanitizadas (após preenchimento dos arquivos `/etc/*/*.env` a partir do Azure Key Vault).

## Passo 5 — Configurar TLS e Cutover DNS
```bash
sudo certbot --nginx -d gaia.lamayoai.com
```
Atualizar o registro `A` de `gaia.lamayoai.com` para o IP público da VM DR Azure.

## Passo 6 — Limpeza Segura pós-Restore
```bash
shred -u /tmp/gaia-dr-backup.tar.gz
rm -rf /tmp/gaia-restore
```
Executar integralmente `POST_RESTORE_CHECKLIST.md` antes de reativar os timers de envio do Mautic!

> **Status do Drill:** Este runbook e os arquivos de backup criptografados foram gerados e validados por checksum SHA-256; um **restore drill em VM limpa** ainda não foi executado (classificado como pendência recomendada, não homologado).
