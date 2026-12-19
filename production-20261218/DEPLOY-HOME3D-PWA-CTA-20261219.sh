#!/usr/bin/env bash
set -Eeuo pipefail

# Follow-up for the Home 3D PWA modal install CTA.
# Only the customer-portal Lambda's injected gaia-v30-css is changed.

FN="gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ"
REGION="us-east-1"
BASE_CODE_SHA="Lat4je+EQoLZhb2FZJ25d/kTAlgsHSWdIc5K7vaF0Wc="
BASE_REVISION="7308872b-2d67-47ae-95ff-032fdd2b64a3"
BASE_ZIP="/opt/backups-gaia/lambda-home3d-cta-20261219T055432Z/candidate/function.zip"
BASE_SOURCE="/opt/backups-gaia/lambda-home3d-cta-20261219T055432Z/candidate/index.py"
BASE_ZIP_SHA="2dab788def844282d985bd85649db977f91302582c1d259d21ce4aeef685d167"
BASE_SOURCE_SHA="9a07cead6f5b594bbae2bbf6a5acf1b95eb6cca4c78296733bbed2901c3f68f3"
LOCK="/run/lock/gaia-lambda-customer-portal.lock"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
D="/opt/backups-gaia/lambda-home3d-pwa-cta-$STAMP"
mkdir -p "$D/base" "$D/candidate" "$(dirname "$LOCK")"
exec 9>"$LOCK"
flock -n 9 || { echo "LOCK_BUSY"; exit 20; }
exec > >(tee -a "$D/deploy.log") 2>&1

fail() { echo "FAIL: $*"; exit 1; }
echo "START_UTC=$STAMP"
echo "BACKUP_DIR=$D"

[[ -f "$BASE_ZIP" && -f "$BASE_SOURCE" ]] || fail "BASE_PACKAGE_MISSING"
[[ "$(sha256sum "$BASE_ZIP" | awk '{print $1}')" == "$BASE_ZIP_SHA" ]] || fail "BASE_ZIP_SHA_MISMATCH"
[[ "$(sha256sum "$BASE_SOURCE" | awk '{print $1}')" == "$BASE_SOURCE_SHA" ]] || fail "BASE_SOURCE_SHA_MISMATCH"

aws lambda get-function-configuration --function-name "$FN" --region "$REGION" > "$D/pre-config.json"
CURRENT_CODE_SHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["CodeSha256"])' "$D/pre-config.json")"
CURRENT_REVISION="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["RevisionId"])' "$D/pre-config.json")"
[[ "$CURRENT_CODE_SHA" == "$BASE_CODE_SHA" ]] || fail "LAMBDA_CODE_SHA_DRIFT"
[[ "$CURRENT_REVISION" == "$BASE_REVISION" ]] || fail "LAMBDA_REVISION_DRIFT"
ALIAS_COUNT="$(aws lambda list-aliases --function-name "$FN" --region "$REGION" --query 'length(Aliases)' --output text)"
[[ "$ALIAS_COUNT" == "0" ]] || fail "UNEXPECTED_LAMBDA_ALIASES"

cp -p "$BASE_ZIP" "$D/base/function.zip"
cp -p "$BASE_SOURCE" "$D/base/index.py"

python3 - "$D" <<'PY'
import base64, hashlib, json, sys, zipfile
from pathlib import Path
root=Path(sys.argv[1])
base_zip=root/"base/function.zip"
base_src=root/"base/index.py"
cand_dir=root/"candidate"
cand_dir.mkdir(exist_ok=True)
cand_src=cand_dir/"index.py"
cand_zip=cand_dir/"function.zip"

needle='html:not([data-theme="light"]):not([data-gaia-theme="light"]) .drawer-link--accent *{color:#07111f!important}</style>'
addition='html:not([data-theme="light"]):not([data-gaia-theme="light"]) #pwa-trigger-install-btn{background:linear-gradient(135deg,#00e5ff,#38bdf8)!important;border-color:#00e5ff!important;color:#07111f!important;box-shadow:0 10px 28px -10px rgba(0,229,255,.55)!important}html:not([data-theme="light"]):not([data-gaia-theme="light"]) #pwa-trigger-install-btn:hover{background:linear-gradient(135deg,#67e8f9,#22d3ee)!important;border-color:#67e8f9!important;color:#07111f!important}'
src=base_src.read_text(encoding="utf-8")
if src.count(needle)!=1:
    raise SystemExit(f"PATCH_ANCHOR_COUNT={src.count(needle)}")
patched=src.replace(needle,needle[:-len("</style>")]+addition+"</style>",1)
compile(patched,str(cand_src),"exec")
cand_src.write_text(patched,encoding="utf-8")

with zipfile.ZipFile(base_zip,"r") as zin,zipfile.ZipFile(cand_zip,"w") as zout:
    if "index.py" not in zin.namelist():
        raise SystemExit("INDEX_PY_MISSING")
    for info in zin.infolist():
        data=patched.encode("utf-8") if info.filename=="index.py" else zin.read(info.filename)
        zout.writestr(info,data)
with zipfile.ZipFile(base_zip,"r") as a,zipfile.ZipFile(cand_zip,"r") as b:
    if a.namelist()!=b.namelist():
        raise SystemExit("ZIP_MEMBER_SET_CHANGED")
    changed=[n for n in a.namelist() if a.read(n)!=b.read(n)]
    if changed!=["index.py"]:
        raise SystemExit(f"UNEXPECTED_ZIP_CHANGES={changed}")

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
ev={
 "status":"prepared",
 "changed_zip_members":["index.py"],
 "base_source_sha256":sha(base_src),
 "candidate_source_sha256":sha(cand_src),
 "base_zip_sha256":sha(base_zip),
 "candidate_zip_sha256":sha(cand_zip),
 "candidate_code_sha256_base64":base64.b64encode(hashlib.sha256(cand_zip.read_bytes()).digest()).decode(),
 "pwa_cta_marker":"#pwa-trigger-install-btn",
}
(root/"PREPARE-RESULT.json").write_text(json.dumps(ev,indent=2)+"\n",encoding="utf-8")
print(json.dumps(ev))
PY

CANDIDATE_ZIP="$D/candidate/function.zip"
CANDIDATE_CODE_SHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["candidate_code_sha256_base64"])' "$D/PREPARE-RESULT.json")"
echo "CANDIDATE_CODE_SHA=$CANDIDATE_CODE_SHA"

rollback() {
  echo "ROLLBACK_START"
  local rev sha
  rev="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query RevisionId --output text)"
  aws lambda update-function-code --function-name "$FN" --region "$REGION" --revision-id "$rev" --zip-file "fileb://$D/base/function.zip" > "$D/rollback-response.json"
  aws lambda wait function-updated --function-name "$FN" --region "$REGION"
  sha="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query CodeSha256 --output text)"
  [[ "$sha" == "$BASE_CODE_SHA" ]] || fail "ROLLBACK_CODE_SHA_MISMATCH"
  echo "ROLLBACK_PASS"
}

if ! aws lambda update-function-code --function-name "$FN" --region "$REGION" --revision-id "$CURRENT_REVISION" --zip-file "fileb://$CANDIDATE_ZIP" > "$D/update-response.json"; then
  fail "LAMBDA_UPDATE_CALL_FAILED"
fi
if ! aws lambda wait function-updated --function-name "$FN" --region "$REGION"; then
  rollback
  fail "LAMBDA_UPDATE_NOT_SUCCESSFUL"
fi
aws lambda get-function-configuration --function-name "$FN" --region "$REGION" > "$D/post-config.json"
NEW_CODE_SHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["CodeSha256"])' "$D/post-config.json")"
NEW_REVISION="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["RevisionId"])' "$D/post-config.json")"
if [[ "$NEW_CODE_SHA" != "$CANDIDATE_CODE_SHA" ]]; then
  rollback
  fail "DEPLOYED_CODE_SHA_MISMATCH"
fi

if ! python3 - "$FN" "$REGION" "$D" <<'PY'
import base64,json,subprocess,sys
from pathlib import Path
fn,region,d=sys.argv[1],sys.argv[2],Path(sys.argv[3])
def invoke(path):
    event={"version":"2.0","routeKey":"GET "+path,"rawPath":path,"rawQueryString":"","headers":{"host":"gaia.lamayoai.com"},"requestContext":{"http":{"method":"GET","path":path,"protocol":"HTTP/1.1","sourceIp":"127.0.0.1","userAgent":"gaia-pwa-cta-smoke"}},"isBase64Encoded":False}
    inp=d/("invoke-"+path.strip("/").replace("/","_")+".json")
    out=inp.with_suffix(".out.json")
    inp.write_text(json.dumps(event),encoding="utf-8")
    p=subprocess.run(["aws","lambda","invoke","--function-name",fn,"--region",region,"--cli-binary-format","raw-in-base64-out","--payload",inp.read_text(),"--cli-read-timeout","30",str(out)],capture_output=True,text=True)
    if p.returncode: raise SystemExit("INVOKE_FAILED "+p.stderr[-500:])
    res=json.loads(out.read_text()); body=res.get("body","")
    if res.get("isBase64Encoded"): body=base64.b64decode(body).decode("utf-8","replace")
    return res,body
home,body=invoke("/")
if home.get("statusCode")!=200 or "#pwa-trigger-install-btn" not in body:
    raise SystemExit("PWA_CTA_DIRECT_SMOKE_FAILED")
if "linear-gradient(135deg,#00e5ff,#38bdf8)" not in body:
    raise SystemExit("PWA_CTA_GRADIENT_MISSING")
print("DIRECT_PWA_CTA=PASS")
PY
then
  rollback
  fail "DIRECT_PWA_CTA_SMOKE_FAILED"
fi

if ! curl -fsSL --max-time 25 -H 'Cache-Control: no-cache' "https://gaia.lamayoai.com/?pwa-cta-smoke=$STAMP" -o "$D/public-home.html"; then
  rollback
  fail "PUBLIC_HOME_FAILED"
fi
grep -q "#pwa-trigger-install-btn" "$D/public-home.html" || { rollback; fail "PUBLIC_PWA_CTA_MARKER_MISSING"; }
echo "PUBLIC_PWA_CTA=PASS"
echo "NEW_CODE_SHA=$NEW_CODE_SHA"
echo "NEW_REVISION=$NEW_REVISION"
echo "NO_RESTART=YES"
echo "DEPLOY_HOME3D_PWA_CTA=PASS"
echo "BACKUP_DIR=$D"
