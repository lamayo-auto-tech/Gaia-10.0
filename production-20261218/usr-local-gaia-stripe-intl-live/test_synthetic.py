#!/usr/bin/env python3
import hashlib,hmac,json,os,sqlite3,subprocess,sys,time,urllib.request,urllib.error
BASE=os.environ.get('WEBHOOK_BASE','http://127.0.0.1:8095')
SECRET=open('/etc/gaia-stripe-intl-live/webhook-secret').read().strip()
SUFFIX=sys.argv[1]
SUBJECT=f'synthetic-stripe-live-{SUFFIX}'
EMAIL=f'synthetic-stripe-live-{SUFFIX}@example.invalid'
def post(event,valid=True):
    raw=json.dumps(event,separators=(',',':')).encode(); ts=str(int(time.time()))
    sig=hmac.new(SECRET.encode(),ts.encode()+b'.'+raw,hashlib.sha256).hexdigest() if valid else '0'*64
    req=urllib.request.Request(BASE+'/api/webhooks/stripe-live',data=raw,headers={'Content-Type':'application/json','Stripe-Signature':f't={ts},v1={sig}'},method='POST')
    try:
        with urllib.request.urlopen(req,timeout=10) as r: return r.status,json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read())
def checkout(eid,sub,amount,md,ref=SUBJECT,email=EMAIL,customer=None):
    return {"id":eid,"type":"checkout.session.completed","livemode":True,"created":int(time.time()),"data":{"object":{"id":"cs_synth_"+eid,"mode":"subscription","payment_status":"paid","status":"complete","amount_total":amount,"currency":"usd","client_reference_id":ref,"customer":customer or "cus_synth_"+SUFFIX,"customer_details":{"email":email},"subscription":sub,"metadata":md}}}
def deleted(eid,sub,md):
    return {"id":eid,"type":"customer.subscription.deleted","livemode":True,"created":int(time.time()),"data":{"object":{"id":sub,"status":"canceled","customer":"cus_synth_"+SUFFIX,"customer_email":EMAIL,"current_period_start":int(time.time())-86400,"current_period_end":int(time.time()),"metadata":md,"items":{"data":[{"price":{"metadata":md}}]}}}}
def run_processor():
    env=dict(os.environ)
    for line in open('/etc/gaia-stripe-intl-live.env'):
        if '=' in line and not line.startswith('#'):
            k,v=line.rstrip('\n').split('=',1); env[k]=v
    r=subprocess.run(['/usr/bin/python3','/usr/local/lib/gaia-stripe-intl-live/processor.py'],env=env,capture_output=True,text=True,timeout=120)
    print('processor_rc',r.returncode); print(r.stdout.strip())
    if r.stderr.strip(): print('processor_stderr',r.stderr.strip()[-500:])
    assert r.returncode==0
def psql(q):
    return subprocess.check_output(['sudo','-u','postgres','psql','-h','/var/run/postgresql','-d','gaia_nemisis','-qAt','-F','|','-v',f'subject={SUBJECT}'],input=q,text=True).strip()
def billing(q,args=()):
    c=sqlite3.connect('file:/var/lib/gaia-nemisis-payments/orders.sqlite3?mode=ro',uri=True); rows=c.execute(q,args).fetchall(); c.close(); return rows
def state(q,args=()):
    c=sqlite3.connect('file:/var/lib/gaia-stripe-intl-live/state.sqlite3?mode=ro',uri=True); rows=c.execute(q,args).fetchall(); c.close(); return rows
# disposable user
out=psql("insert into nemisis_lab.customers(name,email,source,do_not_contact) values('Synthetic Stripe Live Test',:'subject'||'@example.invalid','synthetic-stripe-live-test',true) returning id")
# email above uses subject localpart matching EMAIL
cust=out.splitlines()[-1].strip()
subprocess.run(['sudo','-u','postgres','psql','-h','/var/run/postgresql','-d','gaia_nemisis','-v','ON_ERROR_STOP=1','-qAt','-v',f'subject={SUBJECT}','-v',f'cust={cust}'],input="insert into gaia_portal_v1.account_customer_links(issuer,account_subject,customer_id,verification_reference) values('synthetic-stripe-live-test',:'subject',:'cust'::uuid,'synthetic-test-'||:'subject')",text=True,check=True)
print('disposable_subject',SUBJECT,'customer_uuid',cust)
# 1 invalid signature
print('invalid_signature',post(checkout(f'evt_synth_{SUFFIX}_invalid','sub_synth_'+SUFFIX,990,{"gaia_source":"stripe_intl","gaia_plan":"starter"}),valid=False))
# 2 unknown user pending
print('unknown_post',post(checkout(f'evt_synth_{SUFFIX}_unknown','sub_synth_unknown_'+SUFFIX,990,{"gaia_source":"stripe_intl","gaia_plan":"starter"},ref='unknown-'+SUFFIX,email=f'unknown-{SUFFIX}@example.invalid',customer='cus_synth_unknown_'+SUFFIX)))
run_processor(); print('unknown_state',state("select status,result from webhook_events where event_id=?",(f'evt_synth_{SUFFIX}_unknown',)))
# 3 disposable unlock Nemesis starter
EV=checkout(f'evt_synth_{SUFFIX}_checkout','sub_synth_'+SUFFIX,990,{"gaia_source":"stripe_intl","gaia_plan":"starter"})
print('checkout_post',post(EV)); run_processor()
print('mirror_after_unlock',psql("select plan_sku,status,source,is_test_isolation,brands_limit,channels_limit,tasks_limit from gaia_portal_v1.subscription_entitlements_mirror where account_subject=:'subject'"))
print('billing_after_unlock',billing("select sku,cents,currency,kind,remote,agreement from billing_orders where customer=?",(cust,)))
print('cycles_after_unlock',billing("select c.state from billing_cycles c join billing_orders o on o.ref=c.payment where o.customer=?",(cust,)))
# 4 resend duplicate
print('resend_post',post(EV)); run_processor()
print('billing_count_after_resend',billing("select count(*) from billing_orders where customer=?",(cust,)))
# 5 cancel Nemesis
print('deleted_post',post(deleted(f'evt_synth_{SUFFIX}_deleted','sub_synth_'+SUFFIX,{"gaia_source":"stripe_intl","gaia_plan":"starter"}))); run_processor()
print('mirror_after_cancel',psql("select plan_sku,status,source from gaia_portal_v1.subscription_entitlements_mirror where account_subject=:'subject'"))
print('billing_after_cancel',billing("select sku,kind,agreement from billing_orders where customer=? order by created",(cust,)))
# 6 Tax unlock + cancel
print('tax_post',post(checkout(f'evt_synth_{SUFFIX}_tax','sub_synth_tax_'+SUFFIX,990,{"gaia_source":"stripe_intl","gaia_tax_plan":"individual"}))); run_processor()
print('mirror_after_tax',psql("select plan_sku,status,source,brands_limit,channels_limit,tasks_limit from gaia_portal_v1.subscription_entitlements_mirror where account_subject=:'subject'"))
print('tax_deleted_post',post(deleted(f'evt_synth_{SUFFIX}_tax_deleted','sub_synth_tax_'+SUFFIX,{"gaia_source":"stripe_intl","gaia_tax_plan":"individual"}))); run_processor()
print('mirror_after_tax_cancel',psql("select plan_sku,status,source from gaia_portal_v1.subscription_entitlements_mirror where account_subject=:'subject'"))
# 7 service one-off, no entitlement
print('service_post',post(checkout(f'evt_synth_{SUFFIX}_service','sub_synth_service_'+SUFFIX,2900,{"gaia_source":"stripe_intl","gaia_kind":"service"}))); run_processor()
print('billing_final',billing("select sku,cents,currency,kind,remote,agreement from billing_orders where customer=? order by created",(cust,)))
print('mirror_final',psql("select plan_sku,status,source from gaia_portal_v1.subscription_entitlements_mirror where account_subject=:'subject'"))
print('webhook_events',state("select type,status,result,attempts from webhook_events where event_id like ? order by received_at",(f'evt_synth_{SUFFIX}%',)))
print('SYNTHETIC_TEST_DONE',SUFFIX)
