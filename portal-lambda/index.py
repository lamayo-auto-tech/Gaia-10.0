import os,ssl,http.client,base64,json,re,gzip
EXTRA_ROUTES={
    'GET /manifest.webmanifest','GET /sw.js','GET /favicon.ico',
    'GET /gaia-experience.js','GET /gaia-experience.css','GET /gaia-experience-worker.js',
    'GET /apple-touch-icon.png','GET /pandora-one/icon-maskable-512.png'
}
ROUTES=set(json.loads(os.environ['ROUTES']))|EXTRA_ROUTES
BODY_LIMITS={'/api/pandora-one/files/upload':8000000,'/api/pandora-one/voice/transcribe':2100000}
DEFAULT_BODY_LIMIT=1048576

CTX=ssl.create_default_context(cadata=os.environ['PINNED_CERT'])
CTX.minimum_version=ssl.TLSVersion.TLSv1_2
def fail(code):return {'statusCode':code,'headers':{'content-type':'application/json','cache-control':'no-store','strict-transport-security':'max-age=31536000; includeSubDomains'},'body':'{"success":false}'}
def handler(event,context):
    route=event.get('routeKey',''); path=event.get('rawPath',''); method=event.get('requestContext',{}).get('http',{}).get('method','')
    if route not in ROUTES:return fail(404)
    if route=='GET /api/portal/entregas/{key}':
        if method!='GET' or not re.fullmatch(r'/api/portal/entregas/[a-f0-9]{64}',path):return fail(404)
    elif route!=method+' '+path:return fail(404)
    if method=='GET' and path=='/pandora-one/manifest.webmanifest':return _manifest()
    q=event.get('rawQueryString','')
    q='&'.join(x for x in q.split('&') if x.split('=',1)[0] not in {'fbclid','gclid','utm_source','utm_medium','utm_campaign','utm_term','utm_content','ref','mc_cid','mc_eid'}) if q else q
    if q and not (method=='GET' and path.endswith(('.js','.css','.html','.png','.ico')) and re.fullmatch(r'v=[a-zA-Z0-9._-]{1,80}',q)):return fail(400)
    incoming={str(k).lower():str(v) for k,v in (event.get('headers') or {}).items()}
    headers={'Accept':'application/json,text/html,application/zip,application/manifest+json,image/png,image/x-icon,*/*'}
    if incoming.get('origin'):headers['Origin']=incoming['origin']
    if incoming.get('authorization'):headers['Authorization']=incoming['authorization']
    if event.get('cookies'):headers['Cookie']='; '.join(str(c) for c in event['cookies'])
    elif incoming.get('cookie'):headers['Cookie']=incoming['cookie']
    body=None
    if method=='POST':
        ct=incoming.get('content-type','').split(';')[0].strip().lower()
        try:raw_b=base64.b64decode(event.get('body') or '',validate=True) if event.get('isBase64Encoded') else (event.get('body') or '').encode()
        except Exception:return fail(400)
        if route=='POST /auth/logout' and len(raw_b)==0:
            body=b'{}'; headers['Content-Type']='application/json'
        else:
            if ct!='application/json':return fail(415)
            if not 2<=len(raw_b)<=BODY_LIMITS.get(path,DEFAULT_BODY_LIMIT):return fail(400)
            body=raw_b; headers['Content-Type']='application/json'
    conn=http.client.HTTPSConnection(os.environ['TARGET_IP'],8445,timeout=28,context=CTX)
    try:
        conn.request(method,path+('?' + q if q else ''),body=body,headers=headers)
        r=conn.getresponse();data=r.read(4000001)
        if len(data)>4000000 or 300<=r.status<400:return fail(502)
        keep={'content-type','content-disposition','content-security-policy','x-content-type-options','x-frame-options','referrer-policy','cache-control','service-worker-allowed'}
        h={k.lower():v for k,v in r.getheaders() if k.lower() in keep}
        h['strict-transport-security']='max-age=31536000; includeSubDomains'
        is_versioned_static=(method=='GET' and r.status==200 and bool(q) and path.endswith(('.css','.js','.png','.ico')))
        if 'content-disposition' in h:
            h['cache-control']='private, no-store'
        elif is_versioned_static:
            h['cache-control']='public, max-age=86400'
        else:
            h['cache-control']='no-store'
        ctype=h.get('content-type','').lower()
        if (method=='GET' and r.status==200 and 'content-disposition' not in h
            and len(data)>=512 and any(t in ctype for t in ('text/html','text/css','javascript','application/json'))
            and 'gzip' in incoming.get('accept-encoding','').lower()):
            data=gzip.compress(data,compresslevel=6)
            h['content-encoding']='gzip'
            h['vary']='Accept-Encoding'
        out={'statusCode':r.status,'headers':h,'body':base64.b64encode(data).decode(),'isBase64Encoded':True}
        sc=[v for k,v in r.getheaders() if k.lower()=='set-cookie']
        if sc:out['cookies']=sc
        return out
    except Exception:return fail(503)
    finally:conn.close()

def _manifest():
    body=json.dumps({
        'name':'GAIA NEMISIS — Automação IA, TAX & Pandora One',
        'short_name':'GAIA NEMISIS',
        'description':'Plataforma corporativa GAIA-NEMISIS, GAIA TAX (CBS/IBS/IS) e Pandora One.',
        'start_url':'/',
        'scope':'/',
        'display':'standalone',
        'orientation':'any',
        'background_color':'#050507',
        'theme_color':'#050507',
        'icons':[
            {'src':'/pandora-one/icon-192.png?v=gaia-g-20261214','sizes':'192x192','type':'image/png','purpose':'any'},
            {'src':'/pandora-one/icon-512.png?v=gaia-g-20261214','sizes':'512x512','type':'image/png','purpose':'any'},
            {'src':'/pandora-one/icon-maskable-512.png?v=gaia-g-20261214','sizes':'512x512','type':'image/png','purpose':'maskable'}
        ]
    }).encode()
    return {'statusCode':200,'headers':{'content-type':'application/manifest+json','cache-control':'no-store','x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000; includeSubDomains'},'body':base64.b64encode(body).decode(),'isBase64Encoded':True}
