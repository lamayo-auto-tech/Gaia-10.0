#!/bin/bash
set -u
exec 9>/tmp/gaia-deploy.lock
flock -w 900 9 || { echo LOCK_FAIL; exit 1; }
echo LOCK_OK $(date -Is)
TS=$(date +%Y%m%d-%H%M%S); BK=/root/backup-alias-$TS; mkdir -p "$BK"; chmod 700 "$BK"; echo BACKUP=$BK
API=igmixxbch2; PORTAL=gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ; INT=92ome7c
aws apigatewayv2 get-routes --region us-east-1 --api-id $API > "$BK/routes-before.json" || { echo BACKUP_ROUTES_FAIL; exit 1; }
aws apigatewayv2 get-integrations --region us-east-1 --api-id $API > "$BK/integrations-before.json" || { echo BACKUP_INT_FAIL; exit 1; }
aws lambda get-policy --region us-east-1 --function-name $PORTAL --query Policy --output text > "$BK/portal-policy-before.json" 2>/dev/null || echo '{}' > "$BK/portal-policy-before.json"
url=$(aws lambda get-function --region us-east-1 --function-name "$PORTAL" --query 'Code.Location' --output text) || { echo GET_FAIL $PORTAL; exit 1; }
curl -s "$url" -o "$BK/$PORTAL.zip"; echo "zip $PORTAL $(wc -c <"$BK/$PORTAL.zip")"
# Pre-check: rotas desejadas ausentes ou ja apontando p/ portal; conflito = aborta sem deploy
python3 - "$BK" <<'PYEOF' > /tmp/alias-routes.txt || { echo ROUTE_CONFLICT_ABORT; cat /tmp/alias-routes.txt; exit 1; }
import json, sys
routes = {i['RouteKey']: i.get('Target') for i in json.load(open(sys.argv[1] + '/routes-before.json'))['Items']}
# /planos/ : API Gateway rejeita route key c/ barra final (BadRequest 22:27, rollback OK);
# cai no $default -> Lambda portal, wrapper intercepta rawPath /planos/ igual.
want = ['GET /assinaturas.html', 'HEAD /assinaturas.html',
        'GET /checkout', 'HEAD /checkout', 'GET /tax/planos', 'HEAD /tax/planos']
conflict = False
for rk in want:
    t = routes.get(rk)
    if t is None:
        print(rk + '\tCREATE')
    elif t == 'integrations/92ome7c':
        print(rk + '\tEXISTS')
    else:
        print(rk + '\tCONFLICT ' + str(t)); conflict = True
sys.exit(1 if conflict else 0)
PYEOF
cat /tmp/alias-routes.txt
python3 - "$BK" <<'PYEOF'
import json, sys
for i in json.load(open(sys.argv[1] + '/routes-before.json'))['Items']:
    if 'tax' in i['RouteKey']:
        print('TAXROUTE', i['RouteKey'], i.get('Target'))
PYEOF
cat > /tmp/wrap_portal_alias.py <<'PYEOF'

# gaia-alias-v2 wrapper (aliases 302 preservando query/lang/plan; sem cobranca)
_GAIA_ALIAS_PREV = handler
_GAIA_ALIAS_MAP = {
    '/assinaturas.html': '/assinaturas',
    '/planos/': '/planos',
    '/tax/planos': '/planos',
    '/checkout': '/assinaturas',
}
def handler(event, context):
    try:
        ev = event or {}
        path = ev.get('rawPath') or ((ev.get('requestContext') or {}).get('http') or {}).get('path') or ''
        method = (((ev.get('requestContext') or {}).get('http') or {}).get('method') or ev.get('httpMethod') or 'GET').upper()
        if method in ('GET', 'HEAD') and path in _GAIA_ALIAS_MAP:
            qs = str(ev.get('rawQueryString') or '').replace('\r', '').replace('\n', '')
            loc = _GAIA_ALIAS_MAP[path] + (('?' + qs) if qs else '')
            body = '<!doctype html><html><head><meta charset="utf-8"><title>Redirect</title></head><body><a href="' + loc.replace('"', '%22') + '">Continue</a></body></html>'
            return {'statusCode': 302, 'headers': {'location': loc, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}, 'body': '' if method == 'HEAD' else body}
    except Exception:
        pass
    return _GAIA_ALIAS_PREV(event, context)
PYEOF
python3 - "$BK" "$PORTAL" <<'PYEOF' || { echo PATCH_FAIL_NO_DEPLOY; exit 1; }
import zipfile, os, sys
bk, portal = sys.argv[1], sys.argv[2]
zin = zipfile.ZipFile(os.path.join(bk, portal + '.zip'))
s = zin.read('index.py').decode('utf-8', 'ignore')
if 'gaia-alias-v2 wrapper' in s:
    print('already', portal); sys.exit(0)
ns = s.rstrip() + '\n' + open('/tmp/wrap_portal_alias.py').read()
compile(ns, 'index.py', 'exec')
out = '/tmp/' + portal + '-alias.zip'
zout = zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED)
for it in zin.infolist():
    if '__pycache__' in it.filename: continue
    zout.writestr(it, ns.encode() if it.filename == 'index.py' else zin.read(it.filename))
zout.close(); print('PATCHED', portal)
PYEOF
: > "$BK/created-routes.txt"
rollback() {
  echo ROLLBACK
  while read -r rid; do [ -n "$rid" ] && aws apigatewayv2 delete-route --region us-east-1 --api-id $API --route-id "$rid" >/dev/null 2>&1 && echo "route deleted $rid"; done < "$BK/created-routes.txt"
  aws lambda update-function-code --region us-east-1 --function-name "$PORTAL" --zip-file "fileb://$BK/$PORTAL.zip" >/dev/null && aws lambda wait function-updated --region us-east-1 --function-name "$PORTAL" 2>/dev/null
  echo "restored $PORTAL"
}
z=/tmp/$PORTAL-alias.zip
if [ -e "$z" ]; then
  echo UPDATE $PORTAL
  aws lambda update-function-code --region us-east-1 --function-name "$PORTAL" --zip-file "fileb://$z" --query LastModified --output text || { echo UPDATE_FAIL; rollback; exit 1; }
  aws lambda wait function-updated --region us-east-1 --function-name "$PORTAL" 2>/dev/null || sleep 5
fi
# Teste direto Lambda eventos sinteticos
for spec in \
 'alias-ass|{"version":"2.0","routeKey":"GET /assinaturas.html","rawPath":"/assinaturas.html","rawQueryString":"lang=en","headers":{},"requestContext":{"http":{"method":"GET","path":"/assinaturas.html"}}}' \
 'alias-planos-slash|{"version":"2.0","routeKey":"GET /planos/","rawPath":"/planos/","rawQueryString":"lang=pt","headers":{},"requestContext":{"http":{"method":"GET","path":"/planos/"}}}' \
 'alias-checkout|{"version":"2.0","routeKey":"GET /checkout","rawPath":"/checkout","rawQueryString":"plan=starter&lang=en","headers":{},"requestContext":{"http":{"method":"GET","path":"/checkout"}}}' \
 'alias-tax-planos|{"version":"2.0","routeKey":"GET /tax/planos","rawPath":"/tax/planos","rawQueryString":"lang=en","headers":{},"requestContext":{"http":{"method":"GET","path":"/tax/planos"}}}' \
 'regress-404|{"version":"2.0","routeKey":"$default","rawPath":"/rota-inexistente-alias","rawQueryString":"lang=pt","headers":{},"requestContext":{"http":{"method":"GET","path":"/rota-inexistente-alias"}}}' \
 'regress-manifest|{"version":"2.0","routeKey":"GET /manifest.json","rawPath":"/manifest.json","rawQueryString":"","headers":{},"requestContext":{"http":{"method":"GET","path":"/manifest.json"}}}'; do
  nm=${spec%%|*}; ev=${spec#*|}
  printf '%s' "$ev" > /tmp/ev.json
  aws lambda invoke --region us-east-1 --function-name $PORTAL --payload fileb:///tmp/ev.json /tmp/inv.out >/tmp/inv.meta 2>&1
  echo "INVOKE $nm out=$(head -c 300 /tmp/inv.out)"
done
# Rotas explicitas (so cria se ausente) -> integracao portal; permissao wildcard /*/*/* ja existe
while IFS="$(printf '\t')" read -r rk act; do
  [ "$act" = CREATE ] || continue
  rid=$(aws apigatewayv2 create-route --region us-east-1 --api-id $API --route-key "$rk" --target integrations/$INT --query RouteId --output text) || { echo ROUTE_FAIL "$rk"; rollback; exit 1; }
  echo "$rid" >> "$BK/created-routes.txt"; echo "ROUTE_CREATED $rk $rid"
done < /tmp/alias-routes.txt
for i in $(seq 1 36); do
  a=$(curl -sk -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 20 "https://gaia.lamayoai.com/assinaturas.html?lang=pt")
  b=$(curl -sk -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 20 "https://gaia.lamayoai.com/planos/?lang=pt")
  c=$(curl -sk -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 20 "https://gaia.lamayoai.com/checkout?plan=starter")
  d=$(curl -sk -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 20 "https://gaia.lamayoai.com/tax/planos?lang=en")
  echo "PROPAGACAO $i ass=[$a] planos/[$b] checkout=[$c] tax-planos=[$d]"
  case "$a" in "302 "*"assinaturas?lang=pt") ;; *) sleep 5; continue;; esac
  case "$b" in "302 "*"planos?lang=pt") ;; *) sleep 5; continue;; esac
  case "$c" in "302 "*"assinaturas?plan=starter") ;; *) sleep 5; continue;; esac
  case "$d" in "302 "*"planos?lang=en") break;; *) sleep 5;; esac
done
fail=0
chk() { # nome url esperado_status [loc_contem]
  code=$(curl -sk -o /tmp/sm.out -w '%{http_code}' --max-time 20 "$2")
  loc=$(curl -sk -o /dev/null -w '%{redirect_url}' --max-time 20 "$2")
  echo "SMOKE $1 $code loc=$loc bytes=$(wc -c </tmp/sm.out) MP=$(grep -o 'Mercado Pago' /tmp/sm.out | wc -l)"
  [ "$code" = "$3" ] || fail=1
  if [ -n "${4:-}" ]; then case "$loc" in *"$4"*) ;; *) echo "LOC_FAIL $1 esperado conter $4"; fail=1;; esac; fi
}
chkf() { # nome url esperado_final (segue redirect)
  code=$(curl -skL -o /tmp/sm.out -w '%{http_code}' --max-time 30 "$2")
  echo "SMOKE-FOLLOW $1 $code bytes=$(wc -c </tmp/sm.out) MP=$(grep -o 'Mercado Pago' /tmp/sm.out | wc -l)"
  [ "$code" = "$3" ] || fail=1
}
chk alias-ass-pt "https://gaia.lamayoai.com/assinaturas.html?lang=pt" 302 "/assinaturas?lang=pt"
chkf alias-ass-pt-follow "https://gaia.lamayoai.com/assinaturas.html?lang=pt" 200
chk alias-ass-en "https://gaia.lamayoai.com/assinaturas.html?lang=en" 302 "/assinaturas?lang=en"
chkf alias-ass-en-follow "https://gaia.lamayoai.com/assinaturas.html?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA_ASS; fail=1; }
chk alias-planos-pt "https://gaia.lamayoai.com/planos/?lang=pt" 302 "/planos?lang=pt"
chkf alias-planos-pt-follow "https://gaia.lamayoai.com/planos/?lang=pt" 200
chk alias-planos-en "https://gaia.lamayoai.com/planos/?lang=en" 302 "/planos?lang=en"
chkf alias-planos-en-follow "https://gaia.lamayoai.com/planos/?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA_PLANOS; fail=1; }
chk alias-checkout "https://gaia.lamayoai.com/checkout?plan=starter" 302 "/assinaturas?plan=starter"
chkf alias-checkout-follow "https://gaia.lamayoai.com/checkout?plan=starter" 200
chk alias-checkout-en "https://gaia.lamayoai.com/checkout?plan=starter&lang=en" 302 "/assinaturas?plan=starter&lang=en"
chkf alias-checkout-en-follow "https://gaia.lamayoai.com/checkout?plan=starter&lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA_CHECKOUT; fail=1; }
chk alias-tax-planos-en "https://gaia.lamayoai.com/tax/planos?lang=en" 302 "/planos?lang=en"
chk alias-tax-planos-pt "https://gaia.lamayoai.com/tax/planos?lang=pt" 302 "/planos?lang=pt"
chk alias-tax-planos-semqs "https://gaia.lamayoai.com/tax/planos" 302 "/planos"
chk termos-pt "https://gaia.lamayoai.com/termos?lang=pt" 302 "/termos.html?lang=pt"
chk privacidade-pt "https://gaia.lamayoai.com/privacidade?lang=pt" 302 "/privacidade.html?lang=pt"
chk contratar-en "https://gaia.lamayoai.com/contratar?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA_CONTRATAR; fail=1; }
chk home "https://gaia.lamayoai.com/" 200
chk planos-pt "https://gaia.lamayoai.com/planos?lang=pt" 200
grep -q 'Mercado Pago' /tmp/sm.out || { echo PT_MP_SUMIU; fail=1; }
chk planos-en "https://gaia.lamayoai.com/planos?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA2; fail=1; }
chk assinaturas-en "https://gaia.lamayoai.com/assinaturas?lang=en" 200
chk tax-en "https://gaia.lamayoai.com/tax?lang=en" 200
chk manifest "https://gaia.lamayoai.com/manifest.json" 200
chk 404-pt "https://gaia.lamayoai.com/rota-inexistente-alias?lang=pt" 404
grep -qi 'não encontrada' /tmp/sm.out || { echo 404_PT_FAIL; fail=1; }
chk 404-api "https://gaia.lamayoai.com/api/rota-inexistente-alias" 404
grep -q '"message"' /tmp/sm.out || { echo 404_API_FAIL; fail=1; }
headcode=$(curl -sk -o /dev/null -w '%{http_code}' -I --max-time 20 https://gaia.lamayoai.com/)
echo "SMOKE HEAD / $headcode"; [ "$headcode" = 200 ] || fail=1
headalias=$(curl -sk -o /dev/null -w '%{http_code} %{redirect_url}' -I --max-time 20 "https://gaia.lamayoai.com/assinaturas.html?lang=pt")
echo "SMOKE HEAD alias $headalias"; case "$headalias" in "302 "*"assinaturas?lang=pt") ;; *) fail=1;; esac
if [ $fail = 1 ]; then rollback; echo ALIAS_FAIL_ROLLBACK backup=$BK; exit 1; fi
echo ALIAS_OK backup=$BK
