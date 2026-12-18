#!/bin/bash
set -u
exec 9>/tmp/gaia-deploy.lock
flock -w 900 9 || { echo LOCK_FAIL; exit 1; }
echo LOCK_OK $(date -Is)
TS=$(date +%Y%m%d-%H%M%S); BK=/root/backup-github-lote-$TS; mkdir -p "$BK"; chmod 700 "$BK"; echo BACKUP=$BK
FUNCS="gaia-nemisis-public-checkout gaia-nemisis-public-catalog gaia-tax-edge-proxy gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ"
for n in $FUNCS; do
  url=$(aws lambda get-function --region us-east-1 --function-name "$n" --query 'Code.Location' --output text) || { echo GET_FAIL $n; exit 1; }
  curl -s "$url" -o "$BK/$n.zip" || { echo DL_FAIL $n; exit 1; }
  echo "zip $n $(wc -c <"$BK/$n.zip")"
done
cat > /tmp/wrap_ghl.py <<'PYEOF'

# gaia-github-lote-v1 wrapper (residuos texto EN/PT ja registrados; sem preco novo)
_GAIA_GHL_PREV = handler
_GAIA_GHL_PT = [
    ('Subscribe with Stripe', 'Assinar com Mercado Pago'),
    ('Pay with Stripe', 'Pagar com Mercado Pago'),
    ('gaia-stripe-cta', 'gaia-mp-cta'),
    ('Linear/Stripe Fintech', 'Fintech'),
]
_GAIA_GHL_EN = [
    ('Financeiro &amp; Mercado Pago (Somente Leitura)', 'Finance &amp; Payments (Read Only)'),
    ('Financeiro & Mercado Pago (Somente Leitura)', 'Finance & Payments (Read Only)'),
    ('PRODUÇÃO LIVE', 'LIVE PRODUCTION'),
    ('Mercado Pago', 'Stripe'),
]
def handler(event, context):
    resp = _GAIA_GHL_PREV(event, context)
    try:
        if isinstance(resp, dict) and isinstance(resp.get('body'), str) and not resp.get('isBase64Encoded'):
            body = resp['body']
            _q = ''
            try:
                _q = str(event.get('rawQueryString') or '') + str((event.get('queryStringParameters') or {}).get('lang') or '')
            except Exception:
                pass
            _map = _GAIA_GHL_EN if 'lang=en' in _q or _q.endswith('en') else _GAIA_GHL_PT
            for a, b in _map:
                if a in body:
                    body = body.replace(a, b)
            resp = dict(resp); resp['body'] = body
    except Exception:
        pass
    return resp
PYEOF
python3 - "$BK" $FUNCS <<'PYEOF' || { echo PATCH_FAIL_NO_DEPLOY; exit 1; }
import zipfile, os, sys
bk, funcs = sys.argv[1], sys.argv[2:]
wrap = open('/tmp/wrap_ghl.py').read()
for name in funcs:
    zin = zipfile.ZipFile(os.path.join(bk, name + '.zip'))
    names = zin.namelist()
    entry = 'index.py' if 'index.py' in names else None
    if not entry:
        print('NO_INDEX', name, names[:10]); sys.exit(1)
    s = zin.read(entry).decode('utf-8', 'ignore')
    if 'gaia-github-lote-v1 wrapper' in s:
        print('already', name); continue
    ns = s.rstrip() + '\n' + wrap
    compile(ns, entry, 'exec')
    out = '/tmp/' + name + '-ghl.zip'
    zout = zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED)
    for it in zin.infolist():
        if '__pycache__' in it.filename: continue
        zout.writestr(it, ns.encode() if it.filename == entry else zin.read(it.filename))
    zout.close(); print('PATCHED', name)
PYEOF
rollback() {
  echo ROLLBACK
  for z in "$BK"/*.zip; do n=$(basename "$z" .zip); aws lambda update-function-code --region us-east-1 --function-name "$n" --zip-file "fileb://$z" >/dev/null && aws lambda wait function-updated --region us-east-1 --function-name "$n" 2>/dev/null; echo "restored $n"; done
}
for n in $FUNCS; do
  z=/tmp/$n-ghl.zip
  [ -e "$z" ] || { echo "skip $n"; continue; }
  echo UPDATE $n
  aws lambda update-function-code --region us-east-1 --function-name "$n" --zip-file "fileb://$z" --query LastModified --output text || { echo UPDATE_FAIL $n; rollback; exit 1; }
  aws lambda wait function-updated --region us-east-1 --function-name "$n" 2>/dev/null || sleep 5
done
sleep 5
fail=0
chk() { code=$(curl -sk -o /tmp/sm.out -w '%{http_code}' --max-time 25 "https://gaia.lamayoai.com$2"); echo "SMOKE $1 $code bytes=$(wc -c </tmp/sm.out)"; [ "$code" = "$3" ] || fail=1; }
chk home "/" 200
chk planos-pt "/planos?lang=pt" 200
grep -q 'Mercado Pago' /tmp/sm.out || { echo PT_MP_SUMIU; fail=1; }
grep -q 'R\$ 39,90' /tmp/sm.out || { echo PT_PRECO_SUMIU; fail=1; }
chk planos-en "/planos?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA; fail=1; }
grep -q 'US\$ 9.90' /tmp/sm.out || { echo EN_PRECO_SUMIU; fail=1; }
grep -q 'Studio (R\$ 149.90/mo)' /tmp/sm.out && { echo EN_RESIDUO_PLANOS; fail=1; }
chk assinaturas-pt "/assinaturas?lang=pt" 200
chk assinaturas-en "/assinaturas?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_ASS; fail=1; }
grep -q 'Visitors e planos' /tmp/sm.out && { echo RESIDUO_VISITORS; fail=1; }
grep -q 'deliverys' /tmp/sm.out && { echo RESIDUO_DELIVERYS; fail=1; }
grep -q 'captação de clients' /tmp/sm.out && { echo RESIDUO_CLIENTS; fail=1; }
grep -q 'Studio (US\$ 79.90/mo)' /tmp/sm.out || echo "AVISO studio-en-nao-achado-assinaturas"
chk tax-pt "/tax?lang=pt" 200
grep -q 'R\$ 49,90' /tmp/sm.out || { echo TAX_PT_PRECO_SUMIU; fail=1; }
chk tax-en "/tax?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo TAX_EN_MP; fail=1; }
grep -q 'US\$ 119.90' /tmp/sm.out || { echo TAX_EN_PRECO_SUMIU; fail=1; }
chk alias-planos "/planos/?lang=en" 302
chk alias-checkout "/checkout?plan=starter&lang=en" 302
chk alias-ass "/assinaturas.html?lang=pt" 302
chk termos-pt "/termos.html?lang=pt" 200
grep -q 'R\$ 39,90' /tmp/sm.out || { echo TERMOS_PT_PRECO; fail=1; }
chk admin-en "/admin.html?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo ADMIN_EN_MP; fail=1; }
chk planos-pt2 "/planos?lang=pt" 200
grep -q 'Subscribe with Stripe' /tmp/sm.out && { echo PT_STRIPE_CTA; fail=1; }
chk cadastro-en "/cadastro.html?lang=en" 200
grep -q 'costmer' /tmp/sm.out && { echo CADASTRO_COSTMER; fail=1; }
if [ $fail = 1 ]; then rollback; echo GITHUB_LOTE_FAIL_ROLLBACK backup=$BK; exit 1; fi
echo GITHUB_LOTE_OK backup=$BK
