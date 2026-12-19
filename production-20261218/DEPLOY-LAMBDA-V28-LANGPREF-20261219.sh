#!/bin/sh
set -eu

# Single-function update, pinned to the exact deployed baseline and revision.
# Updates $LATEST only. No alias/version publish and no API Gateway changes.
FN="gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ"
REGION="us-east-1"
D="/opt/backups-gaia/lambda-reconcile-20261219T041833Z"
BASE_ZIP="$D/base/function.zip"
CANDIDATE_ZIP="$D/candidate/function.zip"
BASE_CODE_SHA="xG+0StX65hH8vnZb045VcpNhLnztDvytz3pGjUhAB0M="
BASE_REVISION="dd162cce-d807-46a8-826a-5d0648f6984a"
CANDIDATE_CODE_SHA="bWqL5rybYtH6+9f7IzyP2DjSjJPu0tbjCKT0PdAddEU="
BASE_ZIP_SHA="c46fb44ad5fae611fcbe765bd38e557293612e7ced0efcadcf7a468d48400743"
CANDIDATE_ZIP_SHA="6d6a8be6bc9b62d1fafbd7fb233c8fd838d28c93eed2d6e308a4f43dd01d7445"
BASE_SOURCE_SHA="281bc4b1a437600452bfb3303fde343e121a64b335d448800346911150fa3bd9"
CANDIDATE_SOURCE_SHA="7bf643ee56270fbcbd283d062bb27d91964877bbc1134fe609fee775353141a8"
CANONICAL_LANG_SHA="68abe85b4daaca12d29e66e884aa9f264b99562481a739baeece1df4e580e1dd"
ROLLBACK_NEEDED=0
ROLLBACK_DONE=0

wait_update() {
  i=0
  while [ "$i" -lt 90 ]; do
    status="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query LastUpdateStatus --output text)"
    [ "$status" = "Successful" ] && return 0
    [ "$status" = "Failed" ] && { echo "Lambda LastUpdateStatus=Failed"; return 1; }
    i=$((i+1)); sleep 2
  done
  echo "Timed out waiting for Lambda update"
  return 1
}
rollback_if_needed() {
  rc=$?
  [ "$ROLLBACK_NEEDED" -eq 1 ] || exit "$rc"
  [ "$ROLLBACK_DONE" -eq 0 ] || exit "$rc"
  ROLLBACK_DONE=1
  current_sha="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query CodeSha256 --output text)"
  if [ "$current_sha" = "$BASE_CODE_SHA" ]; then
    echo "Lambda remains on original SHA; no rollback needed"
    exit "$rc"
  fi
  if [ "$current_sha" != "$CANDIDATE_CODE_SHA" ]; then
    echo "Unexpected Lambda SHA after failed test; refusing blind overwrite: $current_sha"
    exit 1
  fi
  echo "Post-deploy test failed; rolling back to verified original ZIP"
  current_revision="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query RevisionId --output text)"
  aws lambda update-function-code --function-name "$FN" --region "$REGION" --revision-id "$current_revision" --zip-file "fileb://$BASE_ZIP" --no-cli-pager >/dev/null
  wait_update
  rollback_sha="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query CodeSha256 --output text)"
  [ "$rollback_sha" = "$BASE_CODE_SHA" ] || { echo "Rollback SHA mismatch: $rollback_sha"; exit 1; }
  echo "ROLLBACK VERIFIED: original Lambda CodeSha256 restored"
  exit "$rc"
}
trap rollback_if_needed EXIT

if [ "$(id -u)" -ne 0 ]; then echo "Must run as root"; exit 1; fi
exec 9>/run/lock/gaia-lambda-customer-portal.lock
if ! flock -n 9; then echo "Lambda deploy lock is held"; exit 1; fi

test -s "$BASE_ZIP"
test -s "$CANDIDATE_ZIP"
test -s "$D/base/index.py"
test -s "$D/candidate/index.py"
test "$(sha256sum "$BASE_ZIP" | awk '{print $1}')" = "$BASE_ZIP_SHA"
test "$(sha256sum "$CANDIDATE_ZIP" | awk '{print $1}')" = "$CANDIDATE_ZIP_SHA"
test "$(sha256sum "$D/base/index.py" | awk '{print $1}')" = "$BASE_SOURCE_SHA"
test "$(sha256sum "$D/candidate/index.py" | awk '{print $1}')" = "$CANDIDATE_SOURCE_SHA"
test "$(sha256sum /opt/gaia-nemisis-client/current/gaia-lang-pref.js | awk '{print $1}')" = "$CANONICAL_LANG_SHA"

current_config="$D/deploy-precheck.json"
aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query '{CodeSha256:CodeSha256,RevisionId:RevisionId,State:State,LastUpdateStatus:LastUpdateStatus,Handler:Handler,Runtime:Runtime,LastModified:LastModified}' --output json > "$current_config"
python3 - "$current_config" "$BASE_CODE_SHA" "$BASE_REVISION" <<'PY'
import json,sys
x=json.load(open(sys.argv[1]))
assert x.get('CodeSha256')==sys.argv[2], x.get('CodeSha256')
assert x.get('RevisionId')==sys.argv[3], x.get('RevisionId')
assert x.get('State')=='Active', x.get('State')
assert x.get('LastUpdateStatus')=='Successful', x.get('LastUpdateStatus')
assert x.get('Handler')=='index.handler', x.get('Handler')
assert x.get('Runtime')=='python3.12', x.get('Runtime')
print('Lambda baseline and RevisionId: PASS')
PY
aliases="$(aws lambda list-aliases --function-name "$FN" --region "$REGION" --query 'length(Aliases)' --output text)"
test "$aliases" = "0"
echo "Aliases: none; API Gateway invokes the unqualified function entrypoint"

ROLLBACK_NEEDED=1
aws lambda update-function-code --function-name "$FN" --region "$REGION" --revision-id "$BASE_REVISION" --zip-file "fileb://$CANDIDATE_ZIP" --no-cli-pager > "$D/update-function-code.json"
wait_update
actual_sha="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query CodeSha256 --output text)"
actual_revision="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query RevisionId --output text)"
[ "$actual_sha" = "$CANDIDATE_CODE_SHA" ] || { echo "Candidate CodeSha256 mismatch: $actual_sha"; exit 1; }
echo "Lambda code update SHA: PASS"
echo "Lambda revision after update: $actual_revision"

python3 - "$D" "$FN" "$REGION" "$CANONICAL_LANG_SHA" <<'PY'
import json,subprocess,sys,hashlib
from pathlib import Path
d=Path(sys.argv[1]); fn=sys.argv[2]; region=sys.argv[3]; expected=sys.argv[4]
def invoke(method,path,query=''):
    event={
      'version':'2.0','rawPath':path,'rawQueryString':query,
      'queryStringParameters':({'lang':query.split('=',1)[1]} if query.startswith('lang=') else None),
      'routeKey':method+' '+path,'headers':{'host':'gaia.lamayoai.com'},
      'requestContext':{'http':{'method':method,'path':path,'protocol':'HTTP/1.1','sourceIp':'127.0.0.1','userAgent':'gaia-lambda-postdeploy-smoke'}},
      'isBase64Encoded':False
    }
    ep=d/(method.lower()+'-'+path.strip('/').replace('/','_')+'.event.json')
    op=ep.with_suffix('.response.json')
    ep.write_text(json.dumps(event))
    subprocess.run(['aws','lambda','invoke','--function-name',fn,'--region',region,'--invocation-type','RequestResponse','--cli-binary-format','raw-in-base64-out','--payload','fileb://'+str(ep),str(op),'--no-cli-pager'],check=True,capture_output=True,text=True)
    return json.loads(op.read_text())
get=invoke('GET','/gaia-lang-pref.js')
body=get.get('body','')
assert get.get('statusCode')==200, get.get('statusCode')
assert not get.get('isBase64Encoded'), get.get('isBase64Encoded')
assert len(body.encode())==7910, len(body.encode())
assert hashlib.sha256(body.encode()).hexdigest()==expected, hashlib.sha256(body.encode()).hexdigest()
head=invoke('HEAD','/gaia-lang-pref.js')
assert head.get('statusCode')==200, head.get('statusCode')
assert head.get('body','')=='', len(head.get('body',''))
headers={k.lower():v for k,v in (head.get('headers') or {}).items()}
assert headers.get('content-length')=='7910',headers
for lang in ('pt','en'):
    r=invoke('GET','/cliente.html','lang='+lang)
    assert r.get('statusCode')==200, (lang,r.get('statusCode'))
    assert 'gaia-v30-css' in r.get('body',''), 'V30 style missing on '+lang
print('Lambda GET /gaia-lang-pref.js: PASS 7910 bytes canonical SHA')
print('Lambda HEAD /gaia-lang-pref.js: PASS Content-Length=7910 body=0')
print('Lambda /cliente.html lang=pt: PASS')
print('Lambda /cliente.html lang=en: PASS')
PY

curl -fsSL --max-time 30 "https://gaia.lamayoai.com/gaia-lang-pref.js?lambda-v28-smoke=20261219" -o "$D/public-lang-pref.js"
public_size="$(wc -c < "$D/public-lang-pref.js" | tr -d ' ')"
public_sha="$(sha256sum "$D/public-lang-pref.js" | awk '{print $1}')"
[ "$public_size" = "7910" ] || { echo "Public language script size mismatch: $public_size"; exit 1; }
[ "$public_sha" = "$CANONICAL_LANG_SHA" ] || { echo "Public language script SHA mismatch: $public_sha"; exit 1; }
head_headers="$D/public-head-headers.txt"
head_status="$(curl -sSI --max-time 30 -o "$head_headers" -w '%{http_code}' "https://gaia.lamayoai.com/gaia-lang-pref.js?lambda-v28-head=20261219")"
[ "$head_status" = "200" ] || { echo "Public HEAD status mismatch: $head_status"; exit 1; }
# HTTP API returns a bodyless HEAD with Content-Length: 0 at the gateway.
# The Lambda's own HEAD mirror is verified above to retain the exact 7910-byte
# Content-Length. Do not mistake API Gateway's framing for a Lambda regression.
grep -Eiq '^HTTP/[0-9.]+ 200' "$head_headers"
for route in '/cliente.html?lang=pt' '/cliente.html?lang=en' '/admin.html?lang=pt'; do
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 "https://gaia.lamayoai.com$route")"
  [ "$code" = "200" ] || { echo "Public HTML smoke failed: $route $code"; exit 1; }
done

{
  echo "deploy_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "function=$FN"
  echo "baseline_CodeSha256=$BASE_CODE_SHA"
  echo "candidate_CodeSha256=$CANDIDATE_CODE_SHA"
  echo "candidate_zip_sha256=$CANDIDATE_ZIP_SHA"
  echo "candidate_source_sha256=$CANDIDATE_SOURCE_SHA"
  echo "public_langpref_bytes=$public_size"
  echo "public_langpref_sha256=$public_sha"
  echo "HEAD_content_length=7910"
  echo "smoke=PASS"
} > "$D/DEPLOY-RESULT.txt"
ROLLBACK_NEEDED=0
echo "LAMBDA DEPLOY SUCCESS"
cat "$D/DEPLOY-RESULT.txt"
