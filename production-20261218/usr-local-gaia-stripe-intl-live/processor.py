#!/usr/bin/env python3
"""Gaia Stripe Intl TEST processor. Additive/isolated from Mercado Pago.
Polls dedicated SQS FIFO queue, writes BOTH records:
 1) SQLite billing_orders/billing_cycles (access/quota; remote=NULL so the
    Mercado Pago sweep in billing.py never queries Stripe IDs at MP)
 2) Postgres gaia_portal_v1.subscription_entitlements_mirror (customer area)
Idempotent by Stripe event.id. Flag STRIPE_INTL_ENABLED=false by default."""
import hashlib, json, os, sqlite3, subprocess, sys, time
from datetime import datetime, timezone

PLANS = {"starter": 990, "pro": 2990, "studio": 7990, "tax-individual": 990, "tax-contador": 1990, "tax-advocacia": 2990, "tax-escritorio": 5990, "tax-empresarial": 11990}
# Canonical daily call quotas: Free=10 total, Starter=50/day, Pro=150/day, Studio=400/day, Tax paid=300/day
LIMITS = {
    "starter": (1, 3, 50),
    "pro": (2, 6, 150),
    "studio": (5, 12, 400),
    "tax-individual": (1, 1, 300),
    "tax-contador": (10, 3, 300),
    "tax-advocacia": (15, 5, 300),
    "tax-escritorio": (50, 10, 300),
    "tax-empresarial": (150, 25, 300),
}
TAX_LIMITS = {"tax-individual": {"cnpj": 1, "xml_month": 100, "simulations": 100, "users": 1, "batch": 25}, "tax-contador": {"cnpj": 10, "xml_month": 1000, "simulations": 500, "users": 3, "batch": 25}, "tax-advocacia": {"cnpj": 15, "xml_month": 1500, "simulations": 1000, "users": 5, "batch": 25}, "tax-escritorio": {"cnpj": 50, "xml_month": 5000, "simulations": 2500, "users": 10, "batch": 25}, "tax-empresarial": {"cnpj": 150, "xml_month": 15000, "simulations": 7500, "users": 25, "batch": 25}}
# Canonical EN USD single-service amounts (all 15 services from content/prices.json)
SERVICE_AMOUNTS = {590, 890, 990, 1490, 2900, 2990, 4400, 5900, 14900, 23900, 29900, 74900, 99900}
ORDERS_DB = "/var/lib/gaia-nemisis-payments/orders.sqlite3"
STATE_DB = os.environ.get("STRIPE_STATE_DB", "/var/lib/gaia-stripe-intl-live/state.sqlite3")
QUEUE = os.environ.get("STRIPE_TEST_QUEUE_URL", "")
REGION = os.environ.get("AWS_REGION", "us-east-1")

def now(): return int(time.time())
def iso(ts): return datetime.fromtimestamp(int(ts), timezone.utc).isoformat()

def state():
    os.makedirs(os.path.dirname(STATE_DB), exist_ok=True)
    c = sqlite3.connect(STATE_DB, timeout=30)
    c.row_factory = sqlite3.Row
    c.executescript("""
    CREATE TABLE IF NOT EXISTS stripe_events(event_id TEXT PRIMARY KEY, type TEXT,
      status TEXT, detail TEXT, received_at INTEGER, processed_at INTEGER);
    CREATE TABLE IF NOT EXISTS stripe_orders(subscription_id TEXT PRIMARY KEY,
      customer_id TEXT, email TEXT, account_subject TEXT, customer_uuid TEXT,
      plan TEXT, ref TEXT, status TEXT, amount_cents INTEGER, currency TEXT,
      current_period_end INTEGER, updated_at INTEGER);
    CREATE TABLE IF NOT EXISTS stripe_pending(event_id TEXT PRIMARY KEY, email TEXT,
      client_reference_id TEXT, reason TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS webhook_events(event_id TEXT PRIMARY KEY, type TEXT, livemode INTEGER, payload TEXT, status TEXT, result TEXT, attempts INTEGER DEFAULT 0, received_at INTEGER, processed_at INTEGER);
    """)
    return c

def psql(sql, variables=None):
    cmd = ["sudo", "-u", "postgres", "psql", "-h", "/var/run/postgresql",
           "-d", "gaia_nemisis", "-v", "ON_ERROR_STOP=1", "-At", "-F", "\t"]
    for k, v in (variables or {}).items():
        cmd += ["-v", f"{k}={v}"]
    r = subprocess.run(cmd, input=sql, capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        raise RuntimeError("psql_failed: " + r.stderr.strip()[:300])
    return [line.split("\t") for line in r.stdout.strip().splitlines() if line]

def find_link(ref, email=None):
    rows = psql("select l.issuer,l.account_subject,l.customer_id::text from "
                "gaia_portal_v1.account_customer_links l "
                "left join nemisis_lab.customers c on c.id=l.customer_id "
                "where l.account_subject=:'ref' or l.customer_id::text=:'ref' "
                "or (:'email' <> '' and lower(c.email)=lower(:'email')) limit 1",
                {"ref": str(ref or ""), "email": str(email or "")})
    return rows[0] if rows else None

def write_mirror(subject, plan, status, period_end, ref, period_start=None):
    start = int(period_start or now())
    brands, channels, tasks = LIMITS[plan]
    period_key = datetime.fromtimestamp(start, timezone.utc).strftime("%Y-%m")
    psql("insert into gaia_portal_v1.subscription_entitlements_mirror"
         "(account_subject,order_ref,plan_sku,status,period_key,period_start,period_end,"
         "brands_limit,channels_limit,tasks_limit,source,is_test_isolation,synced_at) "
         "values (:'subject',:'ref',:'plan',:'status',:'pkey',:'pstart'::timestamptz,"
         ":'pend'::timestamptz,:'brands'::int,:'channels'::int,:'tasks'::int,'stripe_live',false,now()) "
         "on conflict (account_subject) do update set order_ref=excluded.order_ref,"
         "plan_sku=excluded.plan_sku,status=excluded.status,period_key=excluded.period_key,"
         "period_start=excluded.period_start,period_end=excluded.period_end,"
         "brands_limit=excluded.brands_limit,channels_limit=excluded.channels_limit,"
         "tasks_limit=excluded.tasks_limit,source=excluded.source,"
         "is_test_isolation=excluded.is_test_isolation,synced_at=now()",
         {"subject": subject, "plan": plan, "status": status, "pkey": period_key,
          "pstart": iso(start), "pend": iso(period_end), "ref": ref,
          "brands": brands, "channels": channels, "tasks": tasks})

def write_billing(ref, customer_uuid, email, plan, amount, agreement,
                  cycle_state, start, until, payment_id, audit_event, detail, kind="plan"):
    c = sqlite3.connect(ORDERS_DB, timeout=30)
    try:
        c.execute("insert into billing_orders(ref,customer,sku,cents,currency,version,kind,"
                  "remote,url,agreement,phase,device,checked,created) "
                  "values (?,?,?,?,?,'2026-11-30.1',?,NULL,NULL,?,'issued',NULL,?,?) "
                  "on conflict(ref) do update set customer=excluded.customer,sku=excluded.sku,"
                  "cents=excluded.cents,currency=excluded.currency,kind=excluded.kind,"
                  "agreement=excluded.agreement,checked=excluded.checked",
                  (ref, customer_uuid, plan, amount, "USD", kind, agreement, now(), now()))
        if cycle_state:
            c.execute("insert into billing_cycles(invoice,payment,ref,start,until,state,updated) "
                      "values (?,?,?,?,?,?,?) "
                      "on conflict(invoice) do update set payment=excluded.payment,ref=excluded.ref,"
                      "start=excluded.start,until=excluded.until,state=excluded.state,updated=excluded.updated",
                      (payment_id, payment_id, ref, int(start), int(until), cycle_state, iso(now())))
        evt = audit_event + ":" + str(detail.get("event_id") or "")
        c.execute("insert or ignore into billing_audit(ref,evt,ts) values (?,?,?)",
                  (ref, evt[:200], now()))
        c.commit()
    finally:
        c.close()

def dig(obj, *keys):
    cur = obj
    for k in keys:
        if not isinstance(cur, dict): return None
        cur = cur.get(k)
    return cur

def first(*vals):
    for v in vals:
        if v not in (None, ""): return v
    return None

def extract(event):
    obj = dig(event, "data", "object") or {}
    lines = dig(obj, "lines", "data") or []
    line0 = lines[0] if lines else {}
    items = dig(obj, "items", "data") or []
    item0 = items[0] if items else {}
    plan = first(dig(obj, "metadata", "gaia_plan"),
                 dig(obj, "subscription_details", "metadata", "gaia_plan"),
                 dig(line0, "metadata", "gaia_plan"),
                 dig(line0, "price", "metadata", "gaia_plan"),
                 dig(item0, "price", "metadata", "gaia_plan"))
    tax_plan = first(dig(obj, "metadata", "gaia_tax_plan"), dig(obj, "subscription_details", "metadata", "gaia_tax_plan"), dig(line0, "metadata", "gaia_tax_plan"), dig(line0, "price", "metadata", "gaia_tax_plan"), dig(item0, "price", "metadata", "gaia_tax_plan"))
    kind = first(dig(obj, "metadata", "gaia_kind"), dig(obj, "subscription_details", "metadata", "gaia_kind"), dig(line0, "metadata", "gaia_kind"), dig(item0, "price", "metadata", "gaia_kind"))
    if not plan and tax_plan:
        plan = "tax-" + str(tax_plan)
    customer = obj.get("customer")
    if isinstance(customer, dict): customer = customer.get("id")
    subscription = obj.get("subscription")
    if isinstance(subscription, dict): subscription = subscription.get("id")
    if not subscription and str(obj.get("id", "")).startswith("sub_"):
        subscription = obj.get("id")
    email = first(dig(obj, "customer_details", "email"), obj.get("customer_email"),
                  dig(obj, "billing_details", "email"), obj.get("email"))
    client_ref = first(obj.get("client_reference_id"),
                       dig(obj, "metadata", "gaia_subject"),
                       dig(obj, "metadata", "account_subject"))
    amount = first(obj.get("amount_total"), obj.get("amount_paid"),
                   obj.get("amount_refunded"), obj.get("amount"),
                   dig(item0, "price", "unit_amount"), dig(line0, "amount"))
    period_start = first(obj.get("current_period_start"), dig(line0, "period", "start"), now())
    period_end = first(obj.get("current_period_end"), dig(line0, "period", "end"),
                       int(period_start) + 30 * 86400)
    payment_id = first(obj.get("payment_intent"), obj.get("id"))
    if isinstance(payment_id, dict): payment_id = payment_id.get("id")
    return {"obj": obj, "plan": plan, "kind": kind, "tax_plan": tax_plan, "customer_id": customer,
            "subscription_id": subscription, "email": email,
            "client_ref": client_ref, "amount": amount,
            "currency": str(obj.get("currency") or "usd").upper(),
            "period_start": int(period_start), "period_end": int(period_end),
            "payment_id": str(payment_id or event.get("id"))}

def process(event):
    if event.get("livemode") is not True:
        print(json.dumps({"event_id": event.get("id"), "type": event.get("type"), "result": "ignored_not_live"}))
        return "ignored_not_live"
    eid, etype = event.get("id"), event.get("type")
    st = state()
    existing = st.execute("select status from stripe_events where event_id=?", (eid,)).fetchone()
    if existing and existing[0] == "processed":
        print(json.dumps({"event_id": eid, "result": "duplicate_skipped"}))
        return "duplicate"
    if existing:
        st.execute("delete from stripe_events where event_id=?", (eid,))
    cur = st.execute("insert into stripe_events(event_id,type,status,received_at) "
                     "values (?,?,?,?)", (eid, etype, "processing", now()))
    st.commit()
    if cur.rowcount == 0:
        print(json.dumps({"event_id": eid, "result": "duplicate_skipped"}))
        return "duplicate"
    x = extract(event)
    prior = None
    if x["subscription_id"]:
        prior = st.execute("select * from stripe_orders where subscription_id=?",
                           (x["subscription_id"],)).fetchone()
    if prior is None and x["customer_id"]:
        prior = st.execute("select * from stripe_orders where customer_id=? "
                           "order by updated_at desc limit 1", (x["customer_id"],)).fetchone()
    link = find_link(x["client_ref"], x["email"])
    if link:
        subject, customer_uuid = link[1], link[2]
    elif prior:
        subject, customer_uuid = prior["account_subject"], prior["customer_uuid"]
    else:
        subject = customer_uuid = None
    plan = x["plan"] or (prior["plan"] if prior else None)
    if x.get("kind") == "service" and etype in ("checkout.session.completed", "invoice.paid"):
        amount = x.get("amount")
        if not subject or amount not in SERVICE_AMOUNTS or (x.get("currency") or "").lower() != "usd":
            reason = "service_unknown_or_amount"
            st.execute("insert or replace into stripe_pending values (?,?,?,?,?)", (eid, x["email"], x["client_ref"], reason, now()))
            st.execute("update stripe_events set status='pending',detail=?,processed_at=? where event_id=?", (reason, now(), eid))
            st.commit(); print(json.dumps({"event_id": eid, "result": "pending", "reason": reason})); return "pending"
        ref = "stripe-live-service-" + hashlib.sha256(str(x["obj"].get("id") or eid).encode()).hexdigest()[:40]
        detail = {"source": "stripe_live", "mode": "live", "kind": "service", "event_id": eid, "delivery": "manual"}
        write_billing(ref, customer_uuid, x["email"], "service-%s" % amount, amount, "pending", None, now(), now(), x.get("payment_id"), "service_paid", detail, kind="service")
        st.execute("insert or replace into stripe_orders(subscription_id,customer_id,email,account_subject,customer_uuid,plan,ref,status,amount_cents,currency,current_period_end,updated_at) values (?,?,?,?,?,?,?,?,?,?,?,?)", (str(x["obj"].get("id") or eid), x.get("customer_id"), x["email"], subject, customer_uuid, "service-%s" % amount, ref, "paid", amount, "usd", now(), now()))
        st.execute("delete from stripe_pending where event_id=?", (eid,))
        st.execute("update stripe_events set status='processed',detail=?,processed_at=? where event_id=?", (json.dumps(detail), now(), eid))
        st.commit(); print(json.dumps({"event_id": eid, "type": etype, "result": "service_recorded", "ref": ref})); return "service_recorded"
    if not subject or plan not in PLANS or not x["subscription_id"]:
        reason = ("no_account_match" if not subject else
                  "unknown_plan" if plan not in PLANS else "no_subscription_id")
        st.execute("insert or replace into stripe_pending values (?,?,?,?,?)",
                   (eid, x["email"], x["client_ref"], reason, now()))
        st.execute("update stripe_events set status='pending',detail=?,processed_at=? where event_id=?",
                   (reason, now(), eid))
        st.commit()
        print(json.dumps({"event_id": eid, "result": "pending", "reason": reason}))
        return "pending"
    amount = int(x["amount"]) if x["amount"] is not None else PLANS[plan]
    email = x["email"] or (prior["email"] if prior else None)
    ref = "stripe-live-" + hashlib.sha256(x["subscription_id"].encode()).hexdigest()[:40]
    status_obj = str(x["obj"].get("status") or "")
    if etype in ("checkout.session.completed", "invoice.paid") or \
       (etype == "customer.subscription.updated" and status_obj in ("active", "trialing")):
        agreement, cycle, mirror, ostate = "authorized", "approved", "active", "active"
        until = x["period_end"]
    elif etype == "invoice.payment_failed" or \
         (etype == "customer.subscription.updated" and status_obj in ("past_due", "unpaid", "incomplete")):
        agreement, cycle, mirror, ostate = "authorized", "approved", "past_due", "past_due"
        until = prior["current_period_end"] if prior else x["period_end"]
    elif etype == "charge.refunded":
        agreement, cycle, mirror, ostate, until = "cancelled", "refunded", "refunded", "refunded", now()
    elif etype == "charge.dispute.created":
        agreement, cycle, mirror, ostate, until = "cancelled", "disputed", "disputed", "disputed", now()
    else:
        agreement, cycle, mirror, ostate, until = "cancelled", "cancelled", "canceled", "canceled", now()
    detail = {"provider": "stripe", "mode": "live", "event_id": eid, "type": etype,
              "stripe_customer_id": x["customer_id"], "stripe_subscription_id": x["subscription_id"],
              "plan": plan, "amount_cents": amount, "currency": "USD"}
    detail["source"] = "stripe_live"
    if plan in TAX_LIMITS:
        detail["tax_limits"] = TAX_LIMITS[plan]
    write_billing(ref, customer_uuid, email, plan, amount, agreement, cycle,
                  x["period_start"], until, x["payment_id"], "stripe_" + etype, detail)
    write_mirror(subject, plan, mirror, until, ref, x["period_start"])
    st.execute("insert into stripe_orders values (?,?,?,?,?,?,?,?,?,?,?,?) "
               "on conflict(subscription_id) do update set customer_id=excluded.customer_id,"
               "email=excluded.email,account_subject=excluded.account_subject,"
               "customer_uuid=excluded.customer_uuid,plan=excluded.plan,ref=excluded.ref,"
               "status=excluded.status,amount_cents=excluded.amount_cents,"
               "currency=excluded.currency,current_period_end=excluded.current_period_end,"
               "updated_at=excluded.updated_at",
               (x["subscription_id"], x["customer_id"], email, subject, customer_uuid,
                plan, ref, ostate, amount, "USD", int(until), now()))
    st.execute("update stripe_events set status='processed',detail=?,processed_at=? where event_id=?",
               (ostate, now(), eid))
    st.commit()
    print(json.dumps({"event_id": eid, "type": etype, "result": ostate,
                      "ref": ref, "plan": plan, "subject": subject}))
    return ostate

def drain_local():
    c = state(); total = 0
    rows = c.execute("select event_id,payload,attempts from webhook_events where attempts < 100 and (status='queued' or (status='pending' and (attempts < 3 or processed_at < ?))) order by received_at limit 50", (int(time.time())-3600,)).fetchall()
    for event_id, payload, attempts in rows:
        try:
            result = process(json.loads(payload))
        except Exception as e:
            result = "error:" + type(e).__name__
            print(json.dumps({"event_id": event_id, "result": result}))
        status = "pending" if str(result).startswith("pending") else ("failed" if str(result).startswith("error") and attempts + 1 >= 100 else ("queued" if str(result).startswith("error") else "processed"))
        c.execute("update webhook_events set status=?,result=?,attempts=attempts+1,processed_at=? where event_id=?", (status, str(result), int(time.time()), event_id))
        c.commit(); total += 1
    c.close(); return total

def main():
    if os.environ.get("STRIPE_INTL_ENABLED", "false").lower() != "true":
        print(json.dumps({"result": "disabled", "flag": "STRIPE_INTL_ENABLED=false"}))
        return 0
    local_total = drain_local()
    import boto3
    sqs = boto3.client("sqs", region_name=REGION)
    total = 0
    for _ in range(10):
        r = sqs.receive_message(QueueUrl=QUEUE, MaxNumberOfMessages=10,
                                WaitTimeSeconds=5, VisibilityTimeout=120)
        msgs = r.get("Messages", [])
        if not msgs: break
        for m in msgs:
            body = json.loads(m["Body"])
            process(body.get("event", body))
            sqs.delete_message(QueueUrl=QUEUE, ReceiptHandle=m["ReceiptHandle"])
            total += 1
    print(json.dumps({"result": "done", "messages": total, "local": local_total}))
    return 0

if __name__ == "__main__":
    sys.exit(main())
