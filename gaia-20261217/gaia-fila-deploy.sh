#!/bin/bash
set -u
exec 9>/tmp/gaia-deploy.lock
flock -w 900 9 || { echo LOCK_FAIL; exit 1; }
echo LOCK_OK $(date -Is)
TS=$(date +%Y%m%d-%H%M%S); BK=/root/backup-fila-$TS; mkdir -p "$BK/ec2"; echo BACKUP=$BK
printf '%s' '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' | base64 -d | gzip -d > /tmp/wrap_fila.py
printf '%s' 'H4sIAFqCJGsC/4VX63KcNhT+v0+BndaADSxsnRuUthnHnulM0nbqtH+cjSuQFjQWEpXEXsLyCn2F/ukD9hF6BHtz4rjLDqvbOTqXT+fTjk+tAlHkzyhD/jyyrt+9+vWdhZEqM4EkVmeVyCgjZ3Px0Todj5xZw3NNBXfcVstVS2fOgnIsFsHtrdFzBWpcSXQjefLZRBolozmSFkO8SDlZWL/9+uaaIJmXvyCJKuUwkSOjPFD9qBsURDu2WW67aZrahNvfm1ds19pORvc2+F3QnKStWRybl1drWDa7xUIi2yM8ttHstgS92vbmZm2/aqd1N7kX6gZrc6VSLPKmIlwHuSRIk0tGTM+xlV4xYrsJrAkoTu3DUPowaPczmiz1heAaRNI/RqWu2A1GGvm6BDXpMaNFqY+nVkyVE+QQdC+oESfMu8kZUuo0NWPTXa+fm7ptLpiQ8ZPo3Dzd42rLyCsnXvnNTirMzHNEq1pIjbjuRv3OMalqvdrsP3TainK/JEZZHO4Fks0QarQ4VKNID48bChZXiPJW5VIw5ldIFqBIizp++axedqOtOwsh71SNcjJta6GoEY6VBhjkB5tVaOkvKNZlHIXh13th1RQFUXpwsvZAD/eyRmvB3VaAUqpXcdSNnvR5UYQRLaTfcJqLdlFSTfx+55iLhUT1wS45YrkDW80Xlm9Nzuul+6AS6wZJGKslUYrg9FjLhhxP2xnk2l8M8XkRhonJv49JDqDq3Ws4JpJRTrrRDxXBFFnOfuvnz17Adq1Jp5cJvGrFnMgZEwt/GZcUY8K3phj8+kOovKBY9n3vIVd3cZ3RJcEHYTXZiMJ6mcje1mgCTUZmQ1YfDUfyQPg++nAeyTJ+CZ9uNKTBQ0Gm+SGGzkE8Mf1BtekC+HYFxy8khQOQMwqnhWx6CBsB027Ny9eATAbn0Ac0NxVXcTSTB24VqO596UYaZYy0mCpYvoozqC93yUE8ezchU9kd1f5ufEAshTqiRZOXcLSiIaWKfiQxIK+qnQkkyXsxX3jnoYmGSebWwSiIuhzxOVLtPdjOF11QEin8b3C7XRqGal4mB9F5OgF93R4XAK0ZkcqXBDc5wX4l+kQOXbc9bRGnVY8qHzcbeAVhVKnDLEvEBwB8cU3X/ZGMdkUOCiEOUF0Tji9KyrADRcxNRtvSb8EUWwEBjKydyJ8NkatrQF0OsHvFmGOjmxJs/5Aej4+nthvMhLxEebnnDzQQiKmwzZYMHBQYIW/HAwKASbmbAM0cNRtWGLjikBrc9pM5tZvzzNtNBr1pA4VNlxxV5GwrAY0SsNdByjSYBzHtOvDV6nmqqdKdvbnb21qlTr5e2+BR1QuM3+OzcTFYWG2YzwqTTSOYRJNnp9VNOD0LnkdPJ9CMoBk+n5jmZAoU81gMt2XbK8+92mPUQ5vq1le6h6JKmGs4mbDAUAHEISgMHa3XRzB0wEOBlrRy3C1Vf7oemNo4q1KI8oWo6kYTfG24zmzgZUWqggzld4UUUMsuDKWYAGTFyUlWHAGlyiJDTuhZm69rn5y8hcgHKAOSbypHBT0Pub7pZIXrfvssdMGInk+HuXQz9V10Hn5vP4miCKj5yeypeeykz9EjkaP/F6Hxh5v3zWUYhv775urF1RW8r65ev1fTs6/GECilnfsB63N+cgKDuTkSkvCAEV7oEm4Qodsa24l+pSGskCEC8DfEMNRr27MNMcA14b7K1AY/9mATQGU4HSvgErBzDbWpXGtxR/iYDgbtLyFC3FHiJub8bMSGH0jzkTk77BrigApiDsmPUCyd/mJyu1FtuwdgH1kGuYO4+0hAt+X8sZCSZV9O5Josc9ZQGZxihIVaD+NrbEiJmEGNtj7dj4i7x8CmZqc2F5z8f7435t1A5Sbp0Jl+yVQTbZ0+lN8z27LPzETxeS4Zygiz3X6dAfu4osATwAtk3bfq0jT//fuvf7a+bdz5kirv3v3z7U4HwPztVjVsZTzvRrDhznu4guLVNfA+MdJMIExNFdzNI4wv59B4QxV4RqRjv/757cbNN7CaYNvrS7gBpCLbcp7A3U2/oxURjXb6MQ8uL27y2ejkqRke3auYRnz8yV+Jy59ew1+G/wCkzbASYQwAAA==' | base64 -d | gzip -d > /tmp/gaia-fila-overlay.js
echo overlay_bytes=$(wc -c </tmp/gaia-fila-overlay.js)
for n in gaia-nemisis-public-checkout gaia-nemisis-public-catalog gaia-tax-edge-proxy gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ; do
 url=$(aws lambda get-function --region us-east-1 --function-name "$n" --query 'Code.Location' --output text) || { echo GET_FAIL $n; exit 1; }
 curl -s "$url" -o "$BK/$n.zip"; echo "zip $n $(wc -c <"$BK/$n.zip")"; done
cat > /tmp/patch_fila.py <<'PYEOF'
import zipfile,os,sys
bk=sys.argv[1]; wrap=open('/tmp/wrap_fila.py').read()
for name in sorted(n for n in os.listdir(bk) if n.endswith('.zip')):
 zin=zipfile.ZipFile(os.path.join(bk,name)); s=zin.read('index.py').decode('utf-8','ignore')
 if 'gaia-fila-v1 wrapper' in s: print('already',name); continue
 ns=s.rstrip()+'\n'+wrap; compile(ns,'index.py','exec')
 out='/tmp/'+name.replace('.zip','-fila.zip'); zout=zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED)
 for it in zin.infolist():
  if '__pycache__' in it.filename: continue
  zout.writestr(it,ns.encode() if it.filename=='index.py' else zin.read(it.filename))
 zout.close(); print('PATCHED',name)
PYEOF
python3 /tmp/patch_fila.py "$BK" || { echo PATCH_FAIL_NO_DEPLOY; exit 1; }
rollback(){ echo ROLLBACK; for z in "$BK"/*.zip; do n=$(basename "$z" .zip); aws lambda update-function-code --region us-east-1 --function-name "$n" --zip-file "fileb://$z" >/dev/null && aws lambda wait function-updated --region us-east-1 --function-name "$n" 2>/dev/null; echo restored $n; done; for f in "$BK"/ec2/*; do [ -e "$f" ] && cp -a "$f" "$CUR/$(basename "$f")"; done; }
for z in /tmp/gaia-*-fila.zip; do [ -e "$z" ] || continue; n=$(basename "$z" -fila.zip); echo UPDATE $n
 aws lambda update-function-code --region us-east-1 --function-name "$n" --zip-file "fileb://$z" --query LastModified --output text || echo UPDATE_FAIL $n
 aws lambda wait function-updated --region us-east-1 --function-name "$n" 2>/dev/null || sleep 5; done
CUR=$(readlink -f /opt/gaia-nemisis-client/current 2>/dev/null || echo /opt/gaia-nemisis-client/current); echo CUR=$CUR
for f in index.html cliente.html cadastro.html admin.html termos.html privacidade.html gaia-lang-pref.js; do [ -f "$CUR/$f" ] && cp -a "$CUR/$f" "$BK/ec2/$f" && echo "ec2 backup $f"; done
python3 - "$CUR" <<'PYEOF'
import os,sys
cur=sys.argv[1]
for f in ['index.html','cliente.html','cadastro.html','admin.html','termos.html','privacidade.html']:
 p=os.path.join(cur,f)
 if not os.path.isfile(p): continue
 s=open(p,errors='ignore').read(); o=s.replace('20261217v12','20261217fila1')
 if o!=s: open(p,'w').write(o); print('ec2 patched',f)
p=os.path.join(cur,'gaia-lang-pref.js')
if os.path.isfile(p):
 s=open(p,errors='ignore').read()
 if 'gaia-fila-v1' not in s: open(p,'w').write(s.rstrip()+'\n'+open('/tmp/gaia-fila-overlay.js').read()); print('ec2 asset fila appended')
PYEOF
sleep 3; fail=0
for u in "/gaia-lang-pref.js?v=20261217fila1" "/" "/?lang=en" "/planos?lang=pt" "/planos?lang=en" "/assinaturas?lang=pt" "/assinaturas?lang=en" "/tax?lang=pt" "/tax?lang=en" "/cliente?lang=pt" "/cliente?lang=en" "/pandora-one?lang=pt" "/pandora-one?lang=en" "/cadastro.html?lang=en" "/admin.html?lang=en" "/termos.html?lang=en" "/privacidade.html?lang=pt"; do
 code=$(curl -sk -o /tmp/sm.out -w '%{http_code}' "https://gaia.lamayoai.com$u"); echo "SMOKE $u $code bytes=$(wc -c </tmp/sm.out) fila=$(grep -o gaia-fila-v1 /tmp/sm.out | wc -l)"
 [ "$code" = 200 ] || [ "$code" = 302 ] || fail=1; done
echo "HEAD / $(curl -skI https://gaia.lamayoai.com/ | head -1)"
echo "404 $(curl -sk -o /tmp/404.out -w '%{http_code} %{content_type}' https://gaia.lamayoai.com/rota-inexistente-fila?lang=en) $(head -c 80 /tmp/404.out)"
curl -skI "https://gaia.lamayoai.com/planos?lang=en" | grep -iE 'permissions-policy|strict-transport|content-security|cache-control|x-content' || true
curl -sk "https://gaia.lamayoai.com/gaia-lang-pref.js?v=20261217fila1" -o /tmp/asset.out; echo asset_fila=$(grep -o gaia-fila-v1 /tmp/asset.out | wc -l) bytes=$(wc -c </tmp/asset.out)
grep -q gaia-fila-v1 /tmp/asset.out || fail=1
if [ $fail = 1 ]; then rollback; echo FILA_FAIL_ROLLBACK; exit 1; fi
echo FILA_OK backup=$BK
