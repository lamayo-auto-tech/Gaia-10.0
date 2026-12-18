"""Gaia Stripe Intl TEST webhook ingress. Additive/isolated from Mercado Pago.
Verifies Stripe signature, enqueues verified events to a dedicated SQS FIFO queue.
Flag STRIPE_INTL_ENABLED must be 'true' or requests get 503."""
import base64, hashlib, hmac, json, os, time
import boto3

ALLOWED = {
    "checkout.session.completed", "invoice.paid", "invoice.payment_failed",
    "customer.subscription.updated", "customer.subscription.deleted",
    "charge.refunded", "charge.dispute.created",
}
_ssm = boto3.client("ssm")
_sqs = boto3.client("sqs")
_secret_cache = {}

def _resp(code, obj):
    return {"statusCode": code, "headers": {"Content-Type": "application/json"},
            "body": json.dumps(obj)}

def _secret():
    name = os.environ["STRIPE_LIVE_PARAMETER"]
    if name not in _secret_cache:
        _secret_cache[name] = _ssm.get_parameter(Name=name, WithDecryption=True)["Parameter"]["Value"]
    return _secret_cache[name]

def _verify(raw, header, secret, tolerance=300):
    parts = {}
    for item in (header or "").split(","):
        if "=" in item:
            k, v = item.split("=", 1)
            parts.setdefault(k.strip(), []).append(v.strip())
    if "t" not in parts or "v1" not in parts:
        return False
    try:
        ts = int(parts["t"][0])
    except ValueError:
        return False
    if abs(time.time() - ts) > tolerance:
        return False
    signed = str(ts).encode() + b"." + raw
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, sig) for sig in parts["v1"])

def handler(event, context):
    path = (event.get("rawPath") or event.get("path") or "")
    method = ((event.get("requestContext") or {}).get("http") or {}).get("method") or event.get("httpMethod") or ""
    if path != "/webhooks/stripe/live" or method != "POST":
        return _resp(404, {"ok": False, "error": "not_found"})
    if os.environ.get("STRIPE_INTL_ENABLED", "false").lower() != "true":
        return _resp(503, {"ok": False, "error": "stripe_intl_disabled"})
    body = event.get("body") or ""
    raw = base64.b64decode(body) if event.get("isBase64Encoded") else body.encode()
    headers = {str(k).lower(): v for k, v in (event.get("headers") or {}).items()}
    if not _verify(raw, headers.get("stripe-signature", ""), _secret()):
        return _resp(400, {"ok": False, "error": "invalid_signature"})
    try:
        payload = json.loads(raw.decode("utf-8"))
    except Exception:
        return _resp(400, {"ok": False, "error": "invalid_json"})
    etype = payload.get("type")
    eid = payload.get("id")
    if not eid or not etype:
        return _resp(400, {"ok": False, "error": "missing_event_id_or_type"})
    if payload.get("livemode") is not True:
        return _resp(400, {"ok": False, "error": "test_event_on_live_route"})
    if etype not in ALLOWED:
        return _resp(200, {"ok": True, "ignored": etype})
    obj = ((payload.get("data") or {}).get("object") or {})
    group = str(obj.get("subscription") or obj.get("id") or eid)[:128]
    msg = {"provider": "stripe", "mode": "live", "received_at": int(time.time()), "event": payload}
    _sqs.send_message(QueueUrl=os.environ["STRIPE_LIVE_QUEUE"],
                      MessageBody=json.dumps(msg, separators=(",", ":")),
                      MessageGroupId=group, MessageDeduplicationId=str(eid)[:128])
    return _resp(200, {"ok": True, "queued": True, "event_id": eid, "type": etype})
