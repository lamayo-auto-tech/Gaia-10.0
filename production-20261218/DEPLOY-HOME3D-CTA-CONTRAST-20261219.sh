#!/usr/bin/env bash
set -Eeuo pipefail

# Surgical visual correction for the Home 3D primary CTAs.
# Updates only the customer-portal Lambda's injected gaia-v30-css block.
# No API Gateway, backend, auth, prices, quotas, payments, or provider changes.

FN="gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ"
REGION="us-east-1"
BASE_CODE_SHA="bWqL5rybYtH6+9f7IzyP2DjSjJPu0tbjCKT0PdAddEU="
BASE_REVISION="0b2fe38d-1541-4af6-8b71-f78132480b49"
BASE_ZIP="/opt/backups-gaia/lambda-reconcile-20261219T041833Z/candidate/function.zip"
BASE_SOURCE="/opt/backups-gaia/lambda-reconcile-20261219T041833Z/candidate/index.py"
BASE_ZIP_SHA="6d6a8be6bc9b62d1fafbd7fb233c8fd838d28c93eed2d6e308a4f43dd01d7445"
BASE_SOURCE_SHA="7bf643ee56270fbcbd283d062bb27d91964877bbc1134fe609fee775353141a8"
LOCK="/run/lock/gaia-lambda-customer-portal.lock"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
D="/opt/backups-gaia/lambda-home3d-cta-$STAMP"
mkdir -p "$D/base" "$D/candidate" "$(dirname "$LOCK")"
exec 9>"$LOCK"
flock -n 9 || { echo "LOCK_BUSY"; exit 20; }
exec > >(tee -a "$D/deploy.log") 2>&1

echo "START_UTC=$STAMP"
echo "FUNCTION=$FN"
echo "BACKUP_DIR=$D"

fail() { echo "FAIL: $*"; exit 1; }

# Exact production baseline guard.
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

root = Path(sys.argv[1])
base_zip = root / "base/function.zip"
base_src = root / "base/index.py"
cand_dir = root / "candidate"
cand_dir.mkdir(exist_ok=True)
cand_src = cand_dir / "index.py"
cand_zip = cand_dir / "function.zip"

old = "css='<style id=\"gaia-v30-css\">a[href*=\"cadastro\"],button[type=\"submit\"],.btn-primary,.cta-primary{color:#0b1020!important}a[href*=\"cadastro\"] *{color:#0b1020!important}</style>'"
new = "css='<style id=\"gaia-v30-css\">a[href*=\"cadastro\"],button[type=\"submit\"],.btn-primary,.cta-primary{color:#0b1020!important}a[href*=\"cadastro\"] *{color:#0b1020!important}html:not([data-theme=\"light\"]):not([data-gaia-theme=\"light\"]) .story-copy a.cta-primary,html:not([data-theme=\"light\"]):not([data-gaia-theme=\"light\"]) .story-copy a.cta-primary *{color:#07111f!important;background:linear-gradient(135deg,#00e5ff,#38bdf8)!important;border-color:#00e5ff!important;box-shadow:0 10px 28px -10px rgba(0,229,255,.55)!important}html:not([data-theme=\"light\"]):not([data-gaia-theme=\"light\"]) .story-copy a.cta-primary:hover{background:linear-gradient(135deg,#67e8f9,#22d3ee)!important;border-color:#67e8f9!important;color:#07111f!important}html:not([data-theme=\"light\"]):not([data-gaia-theme=\"light\"]) .drawer-link--accent{background:linear-gradient(135deg,#00e5ff,#38bdf8)!important;border-color:#00e5ff!important;color:#07111f!important;box-shadow:0 10px 28px -10px rgba(0,229,255,.55)!important}html:not([data-theme=\"light\"]):not([data-gaia-theme=\"light\"]) .drawer-link--accent *{color:#07111f!important}</style>'"

src = base_src.read_text(encoding="utf-8")
if src.count(old) != 1:
    raise SystemExit(f"PATCH_ANCHOR_COUNT={src.count(old)}")
patched = src.replace(old, new, 1)
compile(patched, str(cand_src), "exec")
cand_src.write_text(patched, encoding="utf-8")

with zipfile.ZipFile(base_zip, "r") as zin, zipfile.ZipFile(cand_zip, "w") as zout:
    names = zin.namelist()
    if len(names) != len(set(names)):
        raise SystemExit("DUPLICATE_ZIP_MEMBERS")
    if "index.py" not in names:
        raise SystemExit("INDEX_PY_MISSING_FROM_ZIP")
    for info in zin.infolist():
        data = patched.encode("utf-8") if info.filename == "index.py" else zin.read(info.filename)
        zout.writestr(info, data)

with zipfile.ZipFile(base_zip, "r") as a, zipfile.ZipFile(cand_zip, "r") as b:
    if a.namelist() != b.namelist():
        raise SystemExit("ZIP_MEMBER_SET_CHANGED")
    changed = [n for n in a.namelist() if a.read(n) != b.read(n)]
    if changed != ["index.py"]:
        raise SystemExit(f"UNEXPECTED_ZIP_CHANGES={changed}")

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

evidence = {
    "status": "prepared",
    "changed_zip_members": ["index.py"],
    "base_source_sha256": sha(base_src),
    "candidate_source_sha256": sha(cand_src),
    "base_zip_sha256": sha(base_zip),
    "candidate_zip_sha256": sha(cand_zip),
    "candidate_code_sha256_base64": base64.b64encode(hashlib.sha256(cand_zip.read_bytes()).digest()).decode(),
    "cta_rule_marker": "story-copy a.cta-primary",
    "cta_gradient_marker": "linear-gradient(135deg,#00e5ff,#38bdf8)",
}
(root / "PREPARE-RESULT.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
print(json.dumps(evidence))
PY

CANDIDATE_ZIP="$D/candidate/function.zip"
CANDIDATE_CODE_SHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["candidate_code_sha256_base64"])' "$D/PREPARE-RESULT.json")"
echo "CANDIDATE_CODE_SHA=$CANDIDATE_CODE_SHA"

rollback() {
  echo "ROLLBACK_START"
  local rev
  rev="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query RevisionId --output text)"
  aws lambda update-function-code --function-name "$FN" --region "$REGION" \
    --revision-id "$rev" --zip-file "fileb://$D/base/function.zip" > "$D/rollback-response.json"
  aws lambda wait function-updated --function-name "$FN" --region "$REGION"
  local sha
  sha="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query CodeSha256 --output text)"
  [[ "$sha" == "$BASE_CODE_SHA" ]] || fail "ROLLBACK_CODE_SHA_MISMATCH"
  echo "ROLLBACK_PASS"
}

# Update $LATEST only. No publish, alias, API Gateway, or service restart.
if ! aws lambda update-function-code \
  --function-name "$FN" --region "$REGION" \
  --revision-id "$CURRENT_REVISION" \
  --zip-file "fileb://$CANDIDATE_ZIP" > "$D/update-response.json"; then
  fail "LAMBDA_UPDATE_CALL_FAILED"
fi
if ! aws lambda wait function-updated --function-name "$FN" --region "$REGION"; then
  rollback
  fail "LAMBDA_UPDATE_NOT_SUCCESSFUL"
fi

NEW_CONFIG="$D/post-config.json"
if ! aws lambda get-function-configuration --function-name "$FN" --region "$REGION" > "$NEW_CONFIG"; then
  rollback
  fail "POST_CONFIG_READ_FAILED"
fi
NEW_CODE_SHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["CodeSha256"])' "$NEW_CONFIG")"
NEW_REVISION="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["RevisionId"])' "$NEW_CONFIG")"
if [[ "$NEW_CODE_SHA" != "$CANDIDATE_CODE_SHA" ]]; then
  rollback
  fail "DEPLOYED_CODE_SHA_MISMATCH"
fi

# Direct Lambda smoke: Home HTML and unchanged portal/language routes.
if ! python3 - "$FN" "$REGION" "$D" <<'PY'
import base64, json, subprocess, sys
from pathlib import Path
fn, region, d = sys.argv[1], sys.argv[2], Path(sys.argv[3])

def invoke(path, method="GET", query=""):
    event = {
        "version": "2.0",
        "routeKey": f"{method} {path}",
        "rawPath": path,
        "rawQueryString": query,
        "headers": {"host": "gaia.lamayoai.com", "user-agent": "gaia-home-cta-smoke"},
        "requestContext": {"http": {"method": method, "path": path, "protocol": "HTTP/1.1", "sourceIp": "127.0.0.1", "userAgent": "gaia-home-cta-smoke"}},
        "isBase64Encoded": False
    }
    name = (method.lower() + "-" + path.strip("/").replace("/", "_").replace(".", "_") + ("-" + query.replace("=", "_").replace("&", "_") if query else ""))
    inp, out = d / (name + ".json"), d / (name + ".out.json")
    inp.write_text(json.dumps(event), encoding="utf-8")
    p = subprocess.run(["aws","lambda","invoke","--function-name",fn,"--region",region,"--cli-binary-format","raw-in-base64-out","--payload",inp.read_text(),"--cli-read-timeout","30",str(out)],capture_output=True,text=True)
    if p.returncode:
        raise SystemExit("LAMBDA_INVOKE_FAILED " + p.stderr[-500:])
    result = json.loads(out.read_text())
    body = result.get("body","")
    if result.get("isBase64Encoded"):
        body = base64.b64decode(body).decode("utf-8","replace")
    return result, body

home, body = invoke("/")
if home.get("statusCode") != 200:
    raise SystemExit(f"HOME_STATUS={home.get('statusCode')}")
if "story-copy a.cta-primary" not in body or "linear-gradient(135deg,#00e5ff,#38bdf8)" not in body:
    raise SystemExit("HOME_CTA_CSS_MARKER_MISSING")
print("DIRECT_HOME_HTML=PASS")

lang, js = invoke("/gaia-lang-pref.js")
if lang.get("statusCode") != 200 or len(js.encode()) != 7910:
    raise SystemExit(f"LANG_PREF_SMOKE_FAIL status={lang.get('statusCode')} bytes={len(js.encode())}")
print("DIRECT_LANG_PREF=PASS")

for locale in ("pt","en"):
    page, html = invoke("/cliente.html", "GET", f"lang={locale}")
    if page.get("statusCode") != 200 or "gaia-v30-css" not in html:
        raise SystemExit(f"CLIENT_{locale.upper()}_SMOKE_FAIL status={page.get('statusCode')}")
    print(f"DIRECT_CLIENT_{locale.upper()}=PASS")
PY
then
  rollback
  fail "DIRECT_LAMBDA_SMOKE_FAILED"
fi

# Public HTTP smoke on API Gateway and the customer domain.
if ! curl -fsSL --max-time 25 -H 'Cache-Control: no-cache' \
  "https://igmixxbch2.execute-api.us-east-1.amazonaws.com/?home-cta-smoke=$STAMP" \
  -o "$D/public-home-api.html"; then
  rollback
  fail "PUBLIC_API_HOME_FAILED"
fi
if ! grep -q "story-copy a.cta-primary" "$D/public-home-api.html" || ! grep -q "linear-gradient(135deg,#00e5ff,#38bdf8)" "$D/public-home-api.html"; then
  rollback
  fail "PUBLIC_API_CTA_RULE_MISSING"
fi

if ! curl -fsSL --max-time 25 -H 'Cache-Control: no-cache' \
  "https://gaia.lamayoai.com/?home-cta-smoke=$STAMP" \
  -o "$D/public-home-domain.html"; then
  rollback
  fail "PUBLIC_DOMAIN_HOME_FAILED"
fi
if ! grep -q "story-copy a.cta-primary" "$D/public-home-domain.html"; then
  rollback
  fail "PUBLIC_DOMAIN_CTA_RULE_MISSING"
fi

echo "PUBLIC_HOME_API=PASS"
echo "PUBLIC_HOME_DOMAIN=PASS"
echo "NEW_CODE_SHA=$NEW_CODE_SHA"
echo "NEW_REVISION=$NEW_REVISION"
echo "NO_RESTART=YES"
echo "DEPLOY_HOME3D_CTA=PASS"
echo "BACKUP_DIR=$D"
