#!/bin/bash
set -u
exec 9>/tmp/gaia-deploy.lock
flock -w 900 9 || { echo LOCK_FAIL; exit 1; }
echo LOCK_OK $(date -Is)
TS=$(date +%Y%m%d-%H%M%S); BK=/root/backup-restantes-$TS; mkdir -p "$BK"; chmod 700 "$BK"; echo BACKUP=$BK
API=igmixxbch2; PORTAL=gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ; CHECKOUT=gaia-nemisis-public-checkout
aws apigatewayv2 get-routes --region us-east-1 --api-id $API > "$BK/routes-before.json" || { echo BACKUP_ROUTES_FAIL; exit 1; }
aws apigatewayv2 get-integrations --region us-east-1 --api-id $API > "$BK/integrations-before.json" || { echo BACKUP_INT_FAIL; exit 1; }
for n in $PORTAL $CHECKOUT; do
 url=$(aws lambda get-function --region us-east-1 --function-name "$n" --query 'Code.Location' --output text) || { echo GET_FAIL $n; exit 1; }
 curl -s "$url" -o "$BK/$n.zip"; echo "zip $n $(wc -c <"$BK/$n.zip")"
done
cat > /tmp/wrap_portal_restantes.py <<'PYEOF'

# gaia-restantes-v1 wrapper (manifest.json + $default 404)
_GAIA_REST_PREV = handler
def handler(event, context):
    try:
        ev = event or {}
        path = ev.get('rawPath') or ((ev.get('requestContext') or {}).get('http') or {}).get('path') or ''
        method = (((ev.get('requestContext') or {}).get('http') or {}).get('method') or ev.get('httpMethod') or 'GET').upper()
        if path.endswith('/manifest.json') and method in ('GET', 'HEAD'):
            import json as _json_r
            body = _json_r.dumps({
                'name': 'GAIA NEMISIS', 'short_name': 'GAIA NEMISIS',
                'description': 'GAIA NEMISIS, GAIA TAX & Pandora One',
                'start_url': '/', 'scope': '/', 'display': 'standalone',
                'background_color': '#050507', 'theme_color': '#050507',
                'icons': [
                    {'src': '/pandora-one/icon-192.png?v=gaia-g-20261214', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
                    {'src': '/pandora-one/icon-512.png?v=gaia-g-20261214', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
                    {'src': '/pandora-one/icon-maskable-512.png?v=gaia-g-20261214', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
                ]})
            return {'statusCode': 200, 'headers': {'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff'}, 'body': '' if method == 'HEAD' else body}
        if method == 'HEAD' and path == '/':
            import copy as _copy_r
            ev2 = _copy_r.deepcopy(ev)
            ev2['routeKey'] = 'GET /'; ev2['httpMethod'] = 'GET'
            try: ev2['requestContext']['http']['method'] = 'GET'
            except Exception: pass
            resp = _GAIA_REST_PREV(ev2, context)
            if isinstance(resp, dict):
                resp = dict(resp); resp['body'] = ''
                resp['headers'] = {k: v for k, v in dict(resp.get('headers') or {}).items() if k.lower() != 'content-length'}
            return resp
        if ev.get('routeKey') == '$default':
            if path.startswith(('/api/', '/auth/', '/webhooks/', '/webhook/')):
                return {'statusCode': 404, 'headers': {'content-type': 'application/json', 'x-content-type-options': 'nosniff'}, 'body': '' if method == 'HEAD' else '{"message":"Not Found"}'}
            qs = str(ev.get('rawQueryString') or '')
            hdrs = {str(k).lower(): str(v) for k, v in (ev.get('headers') or {}).items()}
            en = 'lang=en' in qs or ('lang=' not in qs and hdrs.get('accept-language', '').lower().startswith('en'))
            if en:
                body = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found — GAIA NEMISIS</title></head><body><h1>Page not found</h1><p>The page you requested does not exist.</p><p><a href="/?lang=en">Home</a> · <a href="/planos?lang=en">Plans</a></p></body></html>'
            else:
                body = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Página não encontrada — GAIA NEMISIS</title></head><body><h1>Página não encontrada</h1><p>A página solicitada não existe.</p><p><a href="/?lang=pt">Início</a> · <a href="/planos?lang=pt">Planos</a></p></body></html>'
            return {'statusCode': 404, 'headers': {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}, 'body': '' if method == 'HEAD' else body}
    except Exception:
        pass
    return _GAIA_REST_PREV(event, context)
PYEOF
cat > /tmp/wrap_checkout_restantes.py <<'PYEOF'

# gaia-restantes-v1 wrapper (EN static: sem Mercado Pago; PT intacto)
_GAIA_REST_PREV = handler
def handler(event, context):
    resp = _GAIA_REST_PREV(event, context)
    try:
        ev = event or {}
        path = ev.get('rawPath') or ((ev.get('requestContext') or {}).get('http') or {}).get('path') or ''
        qs = str(ev.get('rawQueryString') or '')
        if path in ('/planos', '/contratar') and 'lang=en' in qs and isinstance(resp, dict) and (resp.get('statusCode') or 200) == 200 and not resp.get('isBase64Encoded') and resp.get('body'):
            body = resp['body'].decode('utf-8', 'ignore') if isinstance(resp['body'], bytes) else resp['body']
            if 'Mercado Pago' in body:
                body = body.replace('painel admin sem reutilizar o Mercado Pago da Gaia (integrações externas próprias sob orçamento)', 'admin panel without reusing Gaia payment processing (own external integrations quoted separately)')
                body = body.replace('Check the terms antes de confirmar no Mercado Pago.', 'Check the terms before confirming payment.')
                body = body.replace('Review the terms before confirming in Mercado Pago.', 'Review the terms before confirming payment with Stripe.')
                body = body.replace('Mercado Pago', 'Stripe')
                resp = dict(resp); resp['body'] = body
                resp['headers'] = {k: v for k, v in dict(resp.get('headers') or {}).items() if k.lower() != 'content-length'}
    except Exception:
        pass
    return resp
PYEOF
python3 - "$BK" "$PORTAL" "$CHECKOUT" <<'PYEOF' || { echo PATCH_FAIL_NO_DEPLOY; exit 1; }
import zipfile, os, sys
bk, portal, checkout = sys.argv[1], sys.argv[2], sys.argv[3]
for name, wrapfile in [(portal, '/tmp/wrap_portal_restantes.py'), (checkout, '/tmp/wrap_checkout_restantes.py')]:
    zin = zipfile.ZipFile(os.path.join(bk, name + '.zip'))
    s = zin.read('index.py').decode('utf-8', 'ignore')
    if 'gaia-restantes-v1 wrapper' in s:
        print('already', name); continue
    ns = s.rstrip() + '\n' + open(wrapfile).read()
    compile(ns, 'index.py', 'exec')
    out = '/tmp/' + name + '-restantes.zip'
    zout = zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED)
    for it in zin.infolist():
        if '__pycache__' in it.filename: continue
        zout.writestr(it, ns.encode() if it.filename == 'index.py' else zin.read(it.filename))
    zout.close(); print('PATCHED', name)
PYEOF
: > "$BK/created-routes.txt"
aws lambda get-policy --region us-east-1 --function-name $PORTAL --query Policy --output text > "$BK/portal-policy-before.json" 2>/dev/null || echo '{}' > "$BK/portal-policy-before.json"
rollback() {
  echo ROLLBACK
  aws lambda remove-permission --region us-east-1 --function-name $PORTAL --statement-id gaia-restantes-default-route >/dev/null 2>&1 && echo "permission removed"
  while read -r rid; do [ -n "$rid" ] && aws apigatewayv2 delete-route --region us-east-1 --api-id $API --route-id "$rid" >/dev/null 2>&1 && echo "route deleted $rid"; done < "$BK/created-routes.txt"
  for n in $PORTAL $CHECKOUT; do
    aws lambda update-function-code --region us-east-1 --function-name "$n" --zip-file "fileb://$BK/$n.zip" >/dev/null && aws lambda wait function-updated --region us-east-1 --function-name "$n" 2>/dev/null
    echo "restored $n"
  done
}
for n in $PORTAL $CHECKOUT; do
  z=/tmp/$n-restantes.zip; [ -e "$z" ] || continue
  echo UPDATE $n
  aws lambda update-function-code --region us-east-1 --function-name "$n" --zip-file "fileb://$z" --query LastModified --output text || { echo UPDATE_FAIL $n; rollback; exit 1; }
  aws lambda wait function-updated --region us-east-1 --function-name "$n" 2>/dev/null || sleep 5
done
# Teste direto da Lambda portal com eventos sintéticos (antes das rotas)
for spec in 'default-en|{"version":"2.0","routeKey":"$default","rawPath":"/rota-inexistente-restantes","rawQueryString":"lang=en","headers":{"accept-language":"en"},"requestContext":{"http":{"method":"GET","path":"/rota-inexistente-restantes"}}}' 'head-root|{"version":"2.0","routeKey":"HEAD /","rawPath":"/","rawQueryString":"","headers":{},"requestContext":{"http":{"method":"HEAD","path":"/"}}}' 'manifest|{"version":"2.0","routeKey":"GET /manifest.json","rawPath":"/manifest.json","rawQueryString":"","headers":{},"requestContext":{"http":{"method":"GET","path":"/manifest.json"}}}'; do
  nm=${spec%%|*}; ev=${spec#*|}
  printf '%s' "$ev" > /tmp/ev.json
  aws lambda invoke --region us-east-1 --function-name $PORTAL --payload fileb:///tmp/ev.json /tmp/inv.out >/tmp/inv.meta 2>&1
  echo "INVOKE $nm meta=$(cat /tmp/inv.meta | head -c 200) out=$(head -c 400 /tmp/inv.out)"
done
# Permissão Lambda p/ rota $default (SourceArn sem método/path)
aws lambda add-permission --region us-east-1 --function-name $PORTAL --statement-id gaia-restantes-default-route --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:us-east-1:495331822182:$API/\$default/\$default" >/dev/null 2>/tmp/perm.err && echo PERMISSION_ADDED || echo "PERMISSION_ADD_NOTE $(cat /tmp/perm.err | head -c 300)"
# Rotas novas (só cria se ausente) -> integração portal 92ome7c
python3 - "$BK" <<'PYEOF' > /tmp/routes-to-create.txt
import json, sys
routes = {i['RouteKey'] for i in json.load(open(sys.argv[1] + '/routes-before.json'))['Items']}
for rk in ['HEAD /', 'GET /manifest.json', 'HEAD /manifest.json', '$default']:
    print(rk + '\t' + ('EXISTS' if rk in routes else 'CREATE'))
PYEOF
cat /tmp/routes-to-create.txt
while IFS="$(printf '\t')" read -r rk act; do
  [ "$act" = CREATE ] || continue
  rid=$(aws apigatewayv2 create-route --region us-east-1 --api-id $API --route-key "$rk" --target integrations/92ome7c --query RouteId --output text) || { echo ROUTE_FAIL "$rk"; rollback; exit 1; }
  echo "$rid" >> "$BK/created-routes.txt"; echo "ROUTE_CREATED $rk $rid"
done < /tmp/routes-to-create.txt
for i in $(seq 1 12); do
  mc=$(curl -sk -o /dev/null -w '%{http_code}' https://gaia.lamayoai.com/manifest.json)
  hc=$(curl -sk -o /dev/null -w '%{http_code}' -I https://gaia.lamayoai.com/)
  nc=$(curl -sk -o /dev/null -w '%{http_code}' "https://gaia.lamayoai.com/rota-inexistente-restantes?lang=en")
  echo "PROPAGACAO $i manifest=$mc head=$hc notfound=$nc"
  [ "$mc" = 200 ] && [ "$hc" = 200 ] && [ "$nc" = 404 ] && break
  sleep 5
done
fail=0
chk() { # nome url esperado_status
  code=$(curl -sk -o /tmp/sm.out -w '%{http_code}' "$2"); ct=$(curl -sk -o /dev/null -w '%{content_type}' "$2")
  echo "SMOKE $1 $code $ct bytes=$(wc -c </tmp/sm.out) MP=$(grep -o 'Mercado Pago' /tmp/sm.out | wc -l)"
  [ "$code" = "$3" ] || fail=1
}
chk home-pt "https://gaia.lamayoai.com/?lang=pt" 200
chk home-en "https://gaia.lamayoai.com/?lang=en" 200
chk planos-pt "https://gaia.lamayoai.com/planos?lang=pt" 200
grep -q 'Mercado Pago' /tmp/sm.out || { echo PT_MP_SUMIU; fail=1; }
chk planos-en "https://gaia.lamayoai.com/planos?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA; fail=1; }
chk contratar-en "https://gaia.lamayoai.com/contratar?lang=en" 200
grep -q 'Mercado Pago' /tmp/sm.out && { echo EN_MP_AINDA2; fail=1; }
chk manifest "https://gaia.lamayoai.com/manifest.json" 200
grep -q 'icon-192' /tmp/sm.out && grep -q 'icon-512' /tmp/sm.out || { echo MANIFEST_ICONES_FAIL; fail=1; }
chk 404-en "https://gaia.lamayoai.com/rota-inexistente-restantes?lang=en" 404
grep -qi 'Page not found' /tmp/sm.out || { echo 404_EN_FAIL; fail=1; }
chk 404-pt "https://gaia.lamayoai.com/rota-inexistente-restantes?lang=pt" 404
grep -qi 'não encontrada' /tmp/sm.out || { echo 404_PT_FAIL; fail=1; }
chk 404-api "https://gaia.lamayoai.com/api/rota-inexistente-restantes" 404
grep -q '"message"' /tmp/sm.out || { echo 404_API_FAIL; fail=1; }
headcode=$(curl -sk -o /tmp/head.out -w '%{http_code}' -I https://gaia.lamayoai.com/)
echo "SMOKE HEAD / $headcode bodybytes=$(wc -c </tmp/head.out)"
[ "$headcode" = 200 ] || fail=1
if [ $fail = 1 ]; then rollback; echo RESTANTES_FAIL_ROLLBACK backup=$BK; exit 1; fi
echo RESTANTES_OK backup=$BK
