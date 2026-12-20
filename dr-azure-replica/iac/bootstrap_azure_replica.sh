#!/usr/bin/env bash
# GAIA NEMISIS — Azure DR Host Bootstrap & Restore Script
# Usage: sudo bash bootstrap_azure_replica.sh /tmp/gaia-restore
set -euo pipefail

RESTORE_DIR="${1:-/tmp/gaia-restore}"
if [ ! -d "$RESTORE_DIR" ]; then
  echo "ERROR: Restore directory not found: $RESTORE_DIR" >&2
  exit 1
fi

echo "=== 1. Installing core runtime packages ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq python3 python3-pip python3-venv postgresql mariadb-server nginx certbot python3-certbot-nginx fail2ban git curl jq

echo "=== 2. Creating service users and directories ==="
id -u pandora-one >/dev/null 2>&1 || useradd --system --home /var/lib/pandora-one --shell /usr/sbin/nologin pandora-one
mkdir -p /opt/gaia-developer /opt/pandora-one/current /opt/pandora-one/ui-v1 \
         /opt/gaia-nemisis-client/current /opt/gaia-marketing /opt/gaia-azure \
         /var/lib/pandora-one /var/lib/gaia-openhands /var/lib/gaia-marketing /var/lib/gaia-azure

echo "=== 3. Restoring PostgreSQL databases ==="
systemctl enable --now postgresql
if [ -f "$RESTORE_DIR/pg_gaia_nemisis.sql" ]; then
  sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='gaia_nemisis'" | grep -q 1 || sudo -u postgres createdb gaia_nemisis
  sudo -u postgres psql -d gaia_nemisis -f "$RESTORE_DIR/pg_gaia_nemisis.sql" >/dev/null
  echo "Restored PostgreSQL: gaia_nemisis"
fi
if [ -f "$RESTORE_DIR/pg_gaia_nemisis_auth.sql" ]; then
  sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='gaia_nemisis_auth'" | grep -q 1 || sudo -u postgres createdb gaia_nemisis_auth
  sudo -u postgres psql -d gaia_nemisis_auth -f "$RESTORE_DIR/pg_gaia_nemisis_auth.sql" >/dev/null
  echo "Restored PostgreSQL: gaia_nemisis_auth"
fi

echo "=== 4. Restoring MariaDB (Mautic) ==="
systemctl enable --now mariadb
if [ -f "$RESTORE_DIR/mariadb_gaia_mautic.sql" ]; then
  mysql -u root -e "CREATE DATABASE IF NOT EXISTS gaia_mautic CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  mysql -u root gaia_mautic < "$RESTORE_DIR/mariadb_gaia_mautic.sql"
  echo "Restored MariaDB: gaia_mautic"
fi

echo "=== 5. Restoring SQLite usage ledger & OpenHands data ==="
if [ -f "$RESTORE_DIR/azure_usage.sqlite3" ]; then
  cp -a "$RESTORE_DIR/azure_usage.sqlite3" /var/lib/pandora-one/azure_usage.sqlite3
fi
if [ -d "$RESTORE_DIR/gaia-openhands" ]; then
  cp -a "$RESTORE_DIR/gaia-openhands/." /var/lib/gaia-openhands/
fi
chown -R pandora-one:pandora-one /var/lib/pandora-one /var/lib/gaia-openhands

echo "=== Bootstrap restore complete. Next: inject /etc/*/*.env from Azure Key Vault, deploy repo /opt files, start services & run POST_RESTORE_CHECKLIST.md ==="
