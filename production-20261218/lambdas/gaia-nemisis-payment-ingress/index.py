"""Public offer page. Items and amounts are set exclusively by Pandora."""
import base64
import hashlib
import html
import re
import time
from urllib.parse import parse_qs, urlsplit
import boto3
from botocore.exceptions import ClientError

TABLE="gaia-nemisis-ofertas-v1"
ORIGIN="https://igmixxbch2.execute-api.us-east-1.amazonaws.com"
def offer_page(status,body,refresh=False):
    css="body{font:18px system-ui;background:#0d1424;color:#eef3ff;max-width:42rem;margin:8vh auto;padding:1.5rem}main{background:#152034;border:1px solid #35445d;border-radius:18px;padding:2rem}input,button,.pay{font:inherit;padding:.8rem;margin:.6rem 0}input{max-width:100%;box-sizing:border-box}button,.pay{display:inline-block;background:#6745ce;color:white;border:0;border-radius:.6rem;cursor:pointer;text-decoration:none}small{color:#59e0e8}a{color:#82e6ee}h1{overflow-wrap:anywhere}"
    headers={"content-type":"text/html; charset=utf-8","cache-control":"no-store","referrer-policy":"strict-origin","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}
    head=''
    if refresh:
        headers["refresh"]="8"
        head='<meta http-equiv="refresh" content="8">'
        body+='<p>Atualizando a cada 8 segundos.</p><p><a href="">Atualizar agora</a></p>'
    return {"statusCode":status,"headers":headers,"body":'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Oferta | GAIA NEMESIS</title>'+head+'<style>'+css+'</style></head><body><main><small>GAIA NEMESIS</small>'+body+'</main></body></html>'}

def offer_handler(event):
    token=(event.get("pathParameters") or {}).get("token","")
    if not re.fullmatch(r"[a-f0-9]{64}",token): return offer_page(404,"<h1>Oferta indispon\xedvel</h1>")
    key={"id":hashlib.sha256(token.encode()).hexdigest()}
    table=boto3.resource("dynamodb").Table(TABLE)
    item=table.get_item(Key=key,ConsistentRead=True).get("Item")
    now=int(time.time())
    if not item or int(item["expires"])<=now: return offer_page(404,"<h1>Oferta indispon\xedvel</h1>")
    state=item["stage"]
    form_key=hashlib.sha256(("gaia-oferta:"+token).encode()).hexdigest()
    if state=="menu":
        if event.get("routeKey","").startswith("POST"): return offer_page(405,"<h1>Selecione um produto</h1>")
        body="<h1>Planos e servi\xe7os</h1><p>Escolha um produto para ver o pre\xe7o final e as condi\xe7\xf5es.</p><ul>"
        for v in item["items"]:
            value=f"{int(v['cents'])/100:,.2f}".replace(",","X").replace(".",",").replace("X",".")
            body+="<li><p><a href='"+html.escape(v["url"],quote=True)+"'>"+html.escape(v["title"])+"</a> \u00b7 R$ "+value+(" por m\xeas" if v["monthly"] else "")+"</p></li>"
        return offer_page(200,body+"</ul>")
    if event.get("routeKey","").startswith("POST"):
        h={k.lower():v for k,v in event.get("headers",{}).items()}
        if h.get("origin") not in (ORIGIN,"https://gaia.lamayoai.com","null",None) or not h.get("content-type","").startswith("application/x-www-form-urlencoded"):
            return offer_page(403,"<h1>Abra a oferta novamente</h1>")
        b=event.get("body") or ""
        if len(b)>2048: return offer_page(413,"<h1>Formul\xe1rio inv\xe1lido</h1>")
        if event.get("isBase64Encoded"): b=base64.b64decode(b,validate=True).decode()
        fields=parse_qs(b,max_num_fields=4)
        if fields.get("form_key")!=[form_key] or fields.get("aceite")!=["sim"]: return offer_page(400,"<h1>Confirme a oferta</h1>")
        vals={":open":"open",":queued":"queued",":now":now}
        expr="SET #s=:queued, due_at=:now"
        if item["model"]=="mensal":
            email=fields.get("email",[""])[0].strip()
            if len(email)>254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+",email):
                return offer_page(400,"<h1>Informe um e-mail v\xe1lido e volte \xe0 oferta</h1>")
            vals[":email"]=email;expr+=", buyer_email=:email"
        try:
            table.update_item(Key=key,UpdateExpression=expr,ConditionExpression="#s=:open AND expires>:now",ExpressionAttributeNames={"#s":"stage"},ExpressionAttributeValues=vals)
        except ClientError as exc:
            if exc.response["Error"]["Code"]!="ConditionalCheckFailedException": raise
        return {"statusCode":303,"headers":{"location":"/oferta/"+token,"cache-control":"no-store","referrer-policy":"strict-origin"},"body":""}
    price=f"{int(item['cents'])/100:,.2f}".replace(",","X").replace(".",",").replace("X",".")
    monthly=item["model"]=="mensal"
    body="<h1>"+html.escape(item["title"])+"</h1><p><strong>R$ "+price+("</strong> por m\xeas" if monthly else "</strong> \u00b7 pagamento \xfanico")+"</p>"
    if state=="open":
        email='<label>E-mail do assinante<br><input name=email autocomplete=email type=email maxlength=254 required></label><br>' if monthly else ''
        body+='<form method=post><input type=hidden name=form_key value="'+form_key+'">'+email+'<button name=aceite value=sim>'+("Ativar plano gratuito" if not item["cents"] else "Continuar para o Mercado Pago")+'</button></form>'
        if monthly: body+='<p>Voc\xea autoriza a cobran\xe7a mensal na pr\xf3xima etapa, no Mercado Pago.</p>'
    elif state=="ready":
        url=item.get("checkout","")
        qs=event.get("queryStringParameters") or {}
        if item.get("access_state")=="active" and item["cents"]:
            body+='<p>Pagamento confirmado pela GAIA.</p>'
        elif item.get("access_state") in ("canceled","cancelled","expired","refunded","charged_back","past_due","failed"):
            body+='<p>Este pedido requer acompanhamento. Consulte a GAIA antes de tentar pagar novamente.</p>'
        elif not item["cents"]: body+='<p>Plano gratuito ativado.</p>'
        elif urlsplit(url).scheme=="https" and urlsplit(url).netloc=="www.mercadopago.com.br":
            if qs.get("status")!="1" and item.get("access_state") in ("pending",None):
                return {"statusCode":303,"headers":{"location":url,"cache-control":"no-store","referrer-policy":"strict-origin","x-content-type-options":"nosniff"},"body":""}
            body+='<a class=pay rel=noreferrer href="'+html.escape(url,quote=True)+'">Abrir pagamento no Mercado Pago</a>'
    elif state=="review": body+='<p>A GAIA est\xe1 verificando a emiss\xe3o deste pedido.</p>'
    else: body+='<p>A Pandora est\xe1 preparando seu pedido. Esta p\xe1gina se atualiza automaticamente.</p>'
    return offer_page(200,body,state in ("queued","working") or (state=="ready" and bool(item["cents"]) and item.get("access_state") in ("pending",None)))

import base64
import hashlib
import hmac
import json
import os
import re
from urllib.parse import parse_qs

import boto3

def respond(status, reason):
    print(json.dumps({"status": status, "outcome": reason}))
    return {"statusCode": status, "headers": {"content-type":"application/json", "cache-control":"no-store"},
            "body": json.dumps({"outcome":reason})}

def handler(event, context):
    route = event.get("routeKey", "")
    if route == "GET /pagamentos/retorno":
        return {"statusCode":200,"headers":{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"},"body":"GAIA NEMESIS | Retorno do Mercado Pago. A GAIA verifica o pagamento antes de liberar o acesso."}
    if route in ("GET /oferta/{token}", "POST /oferta/{token}"):
        return offer_handler(event)
    if route == "GET /health":
        return respond(200, "online")
    modes = {"POST /webhooks/mercadopago/live":"live", "POST /webhooks/mercadopago/test":"test"}
    mode = modes.get(route)
    if not mode:
        return respond(404, "not_found")
    try:
        headers = {k.lower():v for k,v in (event.get("headers") or {}).items()}
        query = parse_qs(event.get("rawQueryString",""), keep_blank_values=True, max_num_fields=24)
        ids = query.get("data.id", [])
        if len(ids) != 1 or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", ids[0]):
            return respond(400, "missing_or_invalid_resource_id")
        oid = ids[0]
        parts = {}
        for entry in headers.get("x-signature","").split(","):
            key, sep, value = entry.strip().partition("=")
            if not sep or key in parts:
                return respond(401, "missing_or_invalid_signature")
            parts[key] = value
        ts = parts.get("ts","")
        sig = parts.get("v1","")
        rid = headers.get("x-request-id","")
        if not re.fullmatch(r"[0-9]{10}(?:[0-9]{3})?",ts) or not re.fullmatch(r"[a-fA-F0-9]{64}",sig):
            return respond(401, "invalid_signature_format")
        if rid and not re.fullmatch(r"[A-Za-z0-9_.:-]{1,160}",rid):
            return respond(400,"invalid_request_id")
        manifest = "id:"+oid.lower()+";" + ("request-id:"+rid+";" if rid else "") + "ts:"+ts+";"
        parameter = os.environ["WEBHOOK_"+mode.upper()+"_PARAMETER"]
        key = boto3.client("ssm").get_parameter(Name=parameter,WithDecryption=True)["Parameter"]["Value"]
        # Mercado Pago Orders signs the identifier exactly as received.
        # Keep the previous case-normalized HMAC solely for compatible deliveries.
        raw_manifest = "id:"+oid+";" + ("request-id:"+rid+";" if rid else "") + "ts:"+ts+";"
        expected = hmac.new(key.encode(),raw_manifest.encode(),hashlib.sha256).hexdigest()
        verified = hmac.compare_digest(expected,sig.lower())
        if not verified and raw_manifest != manifest:
            previous = hmac.new(key.encode(),manifest.encode(),hashlib.sha256).hexdigest()
            verified = hmac.compare_digest(previous,sig.lower())
        if not verified:
            return respond(401,"signature_mismatch")
        raw = event.get("body") or ""
        if len(raw)>65536:
            return respond(413,"body_too_large")
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw,validate=True)
        body = json.loads(raw)
        if not isinstance(body,dict) or not isinstance(body.get("data"),dict):
            return respond(400,"invalid_notification")
        if str(body["data"].get("id","")).lower()!=oid.lower():
            return respond(400,"resource_mismatch")
        topic = body.get("type") or body.get("topic")
        if topic not in ("order","payment","subscription_preapproval","subscription_authorized_payment"):
            return respond(200,"ignored_topic")
        if mode == "test" and body.get("live_mode") is True:
            return respond(400,"wrong_environment")
        if mode == "live" and body.get("live_mode") is False:
            return respond(200,"validated_simulation")
        fingerprint = hashlib.sha256((mode+"|"+topic+"|"+manifest).encode()).hexdigest()
        data = {"mode":mode,"topic":topic,"resource_id":oid,"verification":"pending_provider_reconciliation","fingerprint":fingerprint}
        if topic == "order": data["order_id"] = oid
        boto3.client("sqs").send_message(QueueUrl=os.environ[mode.upper()+"_QUEUE"],MessageGroupId=oid,MessageDeduplicationId=fingerprint,MessageBody=json.dumps(data))
        return respond(200,"queued")
    except (ValueError, TypeError, AttributeError):
        return respond(400,"invalid_notification")
    except Exception as exc:
        print(type(exc).__name__)
        return respond(503,"ingress_unavailable")


# GAIA_FAST_WAIT_V1
import hashlib as _gaia_wait_hash
import base64 as _gaia_wait_base64
import re as _gaia_wait_re
import html as _gaia_wait_html
_gaia_wait_original=handler
def handler(event,context):
    result=_gaia_wait_original(event,context)
    route=event.get("routeKey","")
    if route not in ("GET /oferta/{token}","GET /contratacao/{token}") or result.get("statusCode") not in (200,202):
        return result
    body=result.get("body","")
    if not isinstance(body,str): return result
    path=event.get("rawPath","")
    if not _gaia_wait_re.fullmatch(r"/(?:oferta|contratacao)/[a-f0-9]{64}",path): return result
    headers={k.lower():v for k,v in result.get("headers",{}).items()}
    pending=result.get("statusCode")==202 or "preparando" in body.lower()
    checkout=bool(_gaia_wait_re.search(r'href=["\x27]https://www\.mercadopago\.com\.br/',body))
    if not pending and not checkout: return result
    headers["cache-control"]="no-store, no-cache, must-revalidate, max-age=0"
    headers.pop("refresh",None)
    body=_gaia_wait_re.sub(r'<meta\b[^>]*http-equiv=["\x27]?refresh["\x27]?[^>]*>',"",body,flags=_gaia_wait_re.I)
    body=body.replace('<p>Atualizando a cada 8 segundos.</p><p><a href="">Atualizar agora</a></p>',"")
    if pending and not checkout:
        # Back off after ten attempts; no reload loop on payment checkout.
        query=event.get("queryStringParameters") or {}
        try: count=max(0,min(1000,int(query.get("wait","0"))))
        except (ValueError,TypeError): count=0
        delay_ms=1500 if count<15 else 8000
        refresh_sec=2 if count<15 else 8
        url=path+"?wait="+str(count+1)
        script="setTimeout(function(){location.replace("+__import__("json").dumps(url)+");},"+str(delay_ms)+");"
        digest=_gaia_wait_base64.b64encode(_gaia_wait_hash.sha256(script.encode()).digest()).decode()
        policy=headers.get("content-security-policy","default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
        parts=[x.strip() for x in policy.split(";") if x.strip() and not x.strip().startswith("script-src")]
        parts.append("script-src 'sha256-"+digest+"'")
        headers["content-security-policy"]="; ".join(parts)
        headers["refresh"]=str(refresh_sec)+"; url="+url
        extra='<p role="status">Redirecionando para o Mercado Pago...</p><p><a class="pay" href="'+_gaia_wait_html.escape(url,quote=True)+'">Abrir checkout agora</a></p><script>'+script+'</script>'
    else:
        extra='<p><a href="'+_gaia_wait_html.escape(path,quote=True)+'">Consultar situa&ccedil;&atilde;o do pagamento</a></p>'
    if "</main>" in body: body=body.replace("</main>",extra+"</main>",1)
    elif "</body>" in body: body=body.replace("</body>",extra+"</body>",1)
    else: body+=extra
    result["headers"]=headers
    result["body"]=body
    return result

#xxxxxxxxxxxxxxxxxxxxxxxxxx00000000038

#xxxxxxxxxxxxxxxxxxxxxxxxxx00000000058
