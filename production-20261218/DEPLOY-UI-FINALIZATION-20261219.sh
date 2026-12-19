#!/bin/sh
set -eu

# GAIA UI finalization: four static assets only.
# No services are restarted. Roll back all four files if a post-deploy smoke fails.

SOURCE_COMMIT="23d1b8fa2dee8b0b2a23b18433e8b97cd048a673"
RAW_BASE="https://raw.githubusercontent.com/lamayo-auto-tech/Gaia-10.0/${SOURCE_COMMIT}/production-20261218"
CLIENT_LINK="/opt/gaia-nemisis-client/current"
CLIENT_DIR="$(readlink -f "$CLIENT_LINK")"
TAX_THEME="/opt/gaia-tax/app/tax/http/theme.js"
BACKUP_ROOT="/opt/backups-gaia"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP="$BACKUP_ROOT/ui-finalization-20261219-$STAMP"
STAGE="$(mktemp -d /tmp/gaia-ui-finalization.XXXXXX)"
ROLLBACK_NEEDED=0

cleanup() {
  rc=$?
  if [ "$ROLLBACK_NEEDED" -eq 1 ]; then
    echo "SMOKE FAILED: restoring original files from $BACKUP"
    restore_file "$BACKUP/gaia-nexus.js" "$CLIENT_DIR/gaia-nexus.js"
    restore_file "$BACKUP/gaia-nexus.css" "$CLIENT_DIR/gaia-nexus.css"
    restore_file "$BACKUP/gaia-lang-pref.js" "$CLIENT_DIR/gaia-lang-pref.js"
    restore_file "$BACKUP/tax-theme.js" "$TAX_THEME"
    ROLLBACK_NEEDED=0
    echo "ROLLBACK COMPLETE"
  fi
  rm -rf "$STAGE"
  exit "$rc"
}
restore_file() {
  src="$1"; dest="$2"; tmp="$dest.restore.$$"
  cp -p "$src" "$tmp"
  mv -f "$tmp" "$dest"
}

if [ "$(id -u)" -ne 0 ]; then echo "Must run as root"; exit 1; fi
if ! command -v flock >/dev/null 2>&1; then echo "flock unavailable, aborting"; exit 1; fi
if [ ! -d "$CLIENT_DIR" ] || [ ! -f "$TAX_THEME" ]; then echo "Production source paths unavailable"; exit 1; fi
case "$CLIENT_DIR" in /opt/gaia-nemisis-client/releases/*) ;; *) echo "Unexpected client release target: $CLIENT_DIR"; exit 1;; esac
exec 9>/run/lock/gaia-ui-finalization.lock
if ! flock -n 9; then echo "Another GAIA UI operation holds the deployment lock"; exit 1; fi

mkdir -p "$BACKUP_ROOT"
mkdir -m 700 "$BACKUP"
cp -p "$CLIENT_DIR/gaia-nexus.js" "$BACKUP/gaia-nexus.js"
cp -p "$CLIENT_DIR/gaia-nexus.css" "$BACKUP/gaia-nexus.css"
cp -p "$CLIENT_DIR/gaia-lang-pref.js" "$BACKUP/gaia-lang-pref.js"
cp -p "$TAX_THEME" "$BACKUP/tax-theme.js"
{
  echo "backup=$BACKUP"
  echo "client_release=$CLIENT_DIR"
  echo "tax_theme=$TAX_THEME"
  echo "captured_utc=$STAMP"
} > "$BACKUP/MANIFEST.txt"
(
  cd "$BACKUP"
  sha256sum gaia-nexus.js gaia-nexus.css gaia-lang-pref.js tax-theme.js > BACKUP-SHA256SUMS
  sha256sum -c BACKUP-SHA256SUMS >/dev/null
)

curl -fsSL --max-time 30 "$RAW_BASE/opt-gaia-nemisis-client/current-release/gaia-nexus.js" -o "$STAGE/gaia-nexus.js"
curl -fsSL --max-time 30 "$RAW_BASE/opt-gaia-nemisis-client/current-release/gaia-nexus.css" -o "$STAGE/gaia-nexus.css"
curl -fsSL --max-time 30 "$RAW_BASE/opt-gaia-nemisis-client/current-release/gaia-lang-pref.js" -o "$STAGE/gaia-lang-pref.js"
curl -fsSL --max-time 30 "$RAW_BASE/opt-gaia-tax-app/tax/http/theme.js" -o "$STAGE/tax-theme.js"

verify_git_blob() {
  file="$1"; expected="$2"
  actual="$(python3 - "$file" <<'PY'
import hashlib,sys
b=open(sys.argv[1],'rb').read()
print(hashlib.sha1(b'blob '+str(len(b)).encode()+bytes([0])+b).hexdigest())
PY
)"
  [ "$actual" = "$expected" ] || { echo "Git blob mismatch for $file: $actual"; exit 1; }
}
verify_git_blob "$STAGE/gaia-nexus.js" "d4c210f55b57ec9e3fd1e9aaea118f780c65ee4f"
verify_git_blob "$STAGE/gaia-nexus.css" "240a70e85a765975a80e319e2c03cc47df2758a8"
verify_git_blob "$STAGE/gaia-lang-pref.js" "2398dd450e7a990d1c87d030d6548e0826ed28d8"
verify_git_blob "$STAGE/tax-theme.js" "9ae3ad2e873b24e1c03a59daa28dd37016b0b527"

node --check "$STAGE/gaia-nexus.js"
node --check "$STAGE/gaia-lang-pref.js"
node --check "$STAGE/tax-theme.js"
python3 - "$STAGE/gaia-nexus.css" <<'PY'
import pathlib,sys
s=pathlib.Path(sys.argv[1]).read_text()
assert s.count('{')==s.count('}')
assert 'html.gaia-ui:not(.dark),html.gaia-ui.dark{' not in s
assert s.count('html.gaia-ui[data-gaia-theme="dark"]')==3
assert 'width:76px!important' in s and 'flex:0 0 28px!important' in s
assert 'GAIA-10.0 CANONICAL A11Y, RESPONSIVE TABLES, LEGAL COLUMNS & PRINT CSS' in s
print("Pre-deploy source checks: PASS")
PY

atomic_install() {
  src="$1"; dest="$2"; tmp="$dest.new.$$"
  cp "$src" "$tmp"
  chmod --reference="$dest" "$tmp"
  chown --reference="$dest" "$tmp"
  mv -f "$tmp" "$dest"
}
ROLLBACK_NEEDED=1
atomic_install "$STAGE/gaia-nexus.js" "$CLIENT_DIR/gaia-nexus.js"
atomic_install "$STAGE/gaia-nexus.css" "$CLIENT_DIR/gaia-nexus.css"
atomic_install "$STAGE/gaia-lang-pref.js" "$CLIENT_DIR/gaia-lang-pref.js"
atomic_install "$STAGE/tax-theme.js" "$TAX_THEME"

# Smoke tests hit the public routes after the atomic replacements.
curl -fsSL --max-time 20 "https://gaia.lamayoai.com/gaia-nexus.js?v=ui-final-20261219" -o "$STAGE/public-nexus.js"
curl -fsSL --max-time 20 "https://gaia.lamayoai.com/gaia-nexus.css?v=ui-final-20261219" -o "$STAGE/public-nexus.css"
curl -fsSL --max-time 20 "https://gaia.lamayoai.com/gaia-lang-pref.js?v=ui-final-20261219" -o "$STAGE/public-lang.js"
curl -fsSL --max-time 20 "https://gaia.lamayoai.com/tax/theme.js?v=ui-final-20261219" -o "$STAGE/public-tax-theme.js"
node --check "$STAGE/public-nexus.js"
node --check "$STAGE/public-lang.js"
node --check "$STAGE/public-tax-theme.js"
grep -Fq 'const langWrap=null,bPt=null,bEn=null;' "$STAGE/public-nexus.js"
grep -Fq 'width:76px!important' "$STAGE/public-nexus.css"
grep -Fq 'root.classList.toggle("dark", theme === "dark")' "$STAGE/public-tax-theme.js"

for route in "/cliente.html?lang=pt" "/cliente.html?lang=en" "/admin.html?lang=pt" "/tax"; do
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "https://gaia.lamayoai.com$route")"
  [ "$code" = "200" ] || { echo "HTTP smoke failed $route status=$code"; exit 1; }
  echo "HTTP $code $route"
done

{
  echo "deploy_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "backup=$BACKUP"
  echo "client_release=$CLIENT_DIR"
  sha256sum "$CLIENT_DIR/gaia-nexus.js" "$CLIENT_DIR/gaia-nexus.css" "$CLIENT_DIR/gaia-lang-pref.js" "$TAX_THEME"
  echo "public_lang_bytes=$(wc -c < "$STAGE/public-lang.js")"
  echo "smoke=PASS"
} > "$BACKUP/DEPLOY-RESULT.txt"
ROLLBACK_NEEDED=0
echo "DEPLOY SUCCESS"
cat "$BACKUP/DEPLOY-RESULT.txt"
