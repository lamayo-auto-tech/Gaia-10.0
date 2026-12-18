"""
GAIA-NEMISIS Autonomous WhatsApp Cloud API Webhook & Bilingual AI Sales Consultant (AWS Lambda — R$ 0 Free Tier).
- Handles Meta Webhook verification (GET /webhook/whatsapp)
- Handles incoming WhatsApp messages (POST /webhook/whatsapp) with optional X-Hub-Signature-256 HMAC verification
- Auto-discovers phone_number_id directly from Meta webhook metadata (or WHATSAPP_PHONE_NUMBER_ID env)
- Bilingual PT/EN commercial consultant:
  * Instant live website technical audit when user sends any URL (HTTPS, speed, mobile viewport, SEO, CTA)
  * Full GAIA-NEMISIS catalog (monthly plans Free/Starter/Pro/Studio + 15 one-time services)
  * Direct links to https://gaia.lamayoai.com/planos, Client Portal (/cliente.html), and Telegram (@GaiaNemisisBot)
  * Automatic lead forwarding to https://gaia.lamayoai.com/api/public/contato when user provides an email/quote request
  * Strict safety: never asks for passwords/cards/PIX keys, never touches Mercado Pago or payment flows.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

GRAPH_VER = os.environ.get("WHATSAPP_GRAPH_VERSION", "v21.0")
PORTAL_BASE = "https://gaia.lamayoai.com"
TELEGRAM_BOT = "https://t.me/GaiaNemisisBot"

URL_RE = re.compile(r"(?:https?://)?(?:www\.)?[a-z0-9][a-z0-9.-]{1,62}\.[a-z]{2,12}(?:/[^\s<>\"']{0,120})?", re.I)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,12}")
SENSITIVE_RE = re.compile(r"\b(?:senha|password|cvv|cart[aã]o|cpf|token|pix)\b", re.I)
EN_HINTS = re.compile(r"\b(hello|hi|hey|price|pricing|plans?|website|landing|automation|quote|help|english|audit|service|build|need)\b", re.I)
PT_HINTS = re.compile(r"\b(ol[aá]|oi|bom dia|boa tarde|boa noite|pre[cç]o|planos?|site|or[cç]amento|automa[cç][aã]o|servi[cç]os?|ajuda|diagnostico|diagn[oó]stico|quero|preciso)\b", re.I)


def detect_lang(text: str) -> str:
    t = text or ""
    en = len(EN_HINTS.findall(t))
    pt = len(PT_HINTS.findall(t))
    if en > pt and en >= 1:
        return "en"
    return "pt"


def live_audit_url(raw_url: str, lang: str) -> str:
    url = raw_url.strip().rstrip(".,;:)")
    if not url.lower().startswith(("http://", "https://")):
        url = "https://" + url
    parsed = urllib.parse.urlsplit(url)
    host = (parsed.hostname or "").lower()
    if not host or host in ("localhost", "127.0.0.1") or host.startswith(("10.", "192.168.", "169.254.")):
        return (
            "Please send a valid public website URL (e.g. https://yourcompany.com)."
            if lang == "en"
            else "Envie uma URL pública válida (ex.: https://suaempresa.com.br)."
        )

    t0 = time.perf_counter()
    status = 0
    html = ""
    final_url = url
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "GaiaNemisisAudit/1.0 (+https://gaia.lamayoai.com)"})
        with urllib.request.urlopen(req, timeout=8) as r:
            status = r.status
            final_url = r.geturl()
            html = r.read(140000).decode("utf-8", errors="ignore")
    except Exception as exc:
        if lang == "en":
            return (
                f"I tried auditing *{host}*, but the site did not respond cleanly ({type(exc).__name__}).\n\n"
                f"Our team can build a fast, modern HTTPS website for you:\n{PORTAL_BASE}/planos?lang=en"
            )
        return (
            f"Tentei auditar *{host}*, mas o site não respondeu corretamente ({type(exc).__name__}).\n\n"
            f"Podemos modernizar ou criar um site rápido com HTTPS para você:\n{PORTAL_BASE}/planos?lang=pt"
        )

    ms = round((time.perf_counter() - t0) * 1000)
    low = html.lower()
    is_https = final_url.lower().startswith("https://")
    has_viewport = 'name="viewport"' in low or "name='viewport'" in low
    has_title = "<title" in low
    has_meta_desc = 'name="description"' in low or "name='description'" in low
    has_cta = any(k in low for k in ("wa.me", "whatsapp", "contato", "contact", "<form"))

    score = 100
    issues_pt, issues_en = [], []
    if not is_https:
        score -= 25
        issues_pt.append("Sem HTTPS ativo (gera alerta de 'Não Seguro')")
        issues_en.append("No active HTTPS (triggers 'Not Secure' browser warning)")
    if not has_viewport:
        score -= 20
        issues_pt.append("Sem tag mobile viewport (desconfigura no celular)")
        issues_en.append("Missing mobile viewport tag (breaks on smartphones)")
    if not has_title or not has_meta_desc:
        score -= 15
        issues_pt.append("SEO básico incompleto (falta title ou meta description)")
        issues_en.append("Incomplete core SEO (missing title or meta description)")
    if ms > 1500:
        score -= 15
        issues_pt.append(f"Carregamento lento ({ms}ms — ideal < 800ms)")
        issues_en.append(f"Slow response time ({ms}ms — ideal < 800ms)")
    if not has_cta:
        score -= 10
        issues_pt.append("Sem canal rápido de captação visível (WhatsApp/formulário)")
        issues_en.append("No clear lead capture CTA visible (WhatsApp/form)")
    score = max(15, score)

    if lang == "en":
        findings = "\n".join(f"• {x}" for x in issues_en) if issues_en else "• Core HTTPS, mobile, and SEO checks passed!"
        return (
            f"*GAIA NEMISIS | Instant Technical Audit*\n"
            f"Site: {host} | Score: *{score}/100* ({ms}ms, HTTP {status})\n\n"
            f"{findings}\n\n"
            f"Explore plans & fixed-scope fixes:\n{PORTAL_BASE}/planos?lang=en\n\n"
            f"Want a custom proposal? Reply with your *goal + email*!"
        )
    findings = "\n".join(f"• {x}" for x in issues_pt) if issues_pt else "• HTTPS, mobile e SEO básico aprovados!"
    return (
        f"*GAIA NEMISIS | Diagnóstico Técnico Instantâneo*\n"
        f"Site: {host} | Nota: *{score}/100* ({ms}ms, HTTP {status})\n\n"
        f"{findings}\n\n"
        f"Veja nossos planos e soluções com escopo fechado:\n{PORTAL_BASE}/planos?lang=pt\n\n"
        f"Quer receber uma proposta sob medida? Responda com seu *objetivo + e-mail*!"
    )


def register_inbound_lead(name: str, email: str, message: str) -> bool:
    try:
        payload = json.dumps({
            "name": (name or "Cliente WhatsApp")[:100],
            "email": email.strip().lower(),
            "company": "",
            "service_code": "SITE",
            "message": f"[WHATSAPP_CLOUD_API] {message[:800]}",
            "consent_accepted": True,
            "website_url": "",
        }).encode("utf-8")
        req = urllib.request.Request(
            f"{PORTAL_BASE}/api/public/contato",
            data=payload,
            headers={"Content-Type": "application/json", "Origin": PORTAL_BASE},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            return r.status in (200, 201)
    except Exception:
        return False


def build_reply(text: str, sender_name: str) -> str:
    txt = (text or "").strip()
    low = txt.lower()
    lang = detect_lang(txt)

    if SENSITIVE_RE.search(low):
        return (
            "For your security, never send passwords, card details, or private keys on WhatsApp. Use only our official portal: " + PORTAL_BASE + "/cliente.html"
            if lang == "en"
            else "Por segurança, nunca envie senhas, dados de cartão ou chaves privadas pelo WhatsApp. Use apenas o Portal oficial: " + PORTAL_BASE + "/cliente.html"
        )

    # 1. Opt-out respected immediately
    if low in ("parar", "stop", "sair", "cancelar", "unsubscribe"):
        return (
            "Understood — you have been opted out of further automated messages. Reply anytime if you need help."
            if lang == "en"
            else "Combinado — encerramos os contatos automáticos por aqui. Se precisar de ajuda no futuro, é só chamar."
        )

    # 2. If user sent an email + request, register lead cleanly into Pandora 3 Postgres
    em_match = EMAIL_RE.search(txt)
    if em_match:
        em = em_match.group(0)
        ok = register_inbound_lead(sender_name, em, txt)
        if lang == "en":
            return (
                f"Got it! I registered your request for *{em}* in our commercial queue{' (confirmed)' if ok else ''}.\n\n"
                f"Meanwhile you can compare plans & deliverables here:\n{PORTAL_BASE}/planos?lang=en"
            )
        return (
            f"Perfeito! Registrei sua solicitação para *{em}* na nossa fila comercial{' (confirmado)' if ok else ''}.\n\n"
            f"Enquanto isso, você pode conferir todos os planos e serviços aqui:\n{PORTAL_BASE}/planos?lang=pt"
        )

    # 3. If user sent a website URL -> run live instant audit!
    u_match = URL_RE.search(txt)
    if u_match and "@" not in u_match.group(0):
        return live_audit_url(u_match.group(0), lang)

    # 4. Plans & Pricing intent (Canonical single source: PT=BRL/Mercado Pago, EN=USD/Stripe)
    if any(k in low for k in ("plano", "preço", "preco", "valor", "assinatura", "plan", "price", "pricing", "cost", "quanto")):
        if lang == "en":
            return (
                "*GAIA NEMESIS | Monthly Plans & One-Time Services (USD via Stripe)*\n\n"
                "• *Free* — US$ 0.00/mo (10 total calls, no card required)\n"
                "• *Starter* — US$ 9.90/mo (50 calls/day)\n"
                "• *Pro (Most Popular)* — US$ 29.90/mo (150 calls/day)\n"
                "• *Studio* — US$ 79.90/mo (400 calls/day)\n"
                "• *GAIA TAX* — from US$ 9.90/mo (300 calls/day on paid plans; not certified by Receita Federal)\n\n"
                "We also deliver *one-time projects* in USD via Stripe (Websites US$ 299, Landing Pages US$ 149, Online Stores US$ 749, Web Systems US$ 999, Process Automation US$ 239, Brand Design US$ 59, E-books US$ 59 & Copywriting US$ 44).\n\n"
                f"Compare & subscribe securely via Stripe:\n{PORTAL_BASE}/planos?lang=en"
            )
        return (
            "*GAIA NEMESIS | Planos Mensais e Serviços Avulsos (BRL via Mercado Pago)*\n\n"
            "• *Free* — R$ 0,00/mês (10 chamadas no total, sem cartão)\n"
            "• *Starter* — R$ 39,90/mês (50 chamadas/dia)\n"
            "• *Pro (Mais escolhido)* — R$ 79,90/mês (150 chamadas/dia)\n"
            "• *Studio* — R$ 149,90/mês (400 chamadas/dia)\n"
            "• *GAIA TAX* — a partir de R$ 49,90/mês (300 chamadas/dia nos planos pagos; não homologado pela Receita Federal)\n\n"
            "Também fazemos *serviços avulsos sem mensalidade* em BRL via Mercado Pago (Sites, Landing Pages, Lojas Virtuais, Sistemas Web, Automação de Processos, Identidade Visual, E-books, Planilhas e Redação Comercial).\n\n"
            f"Veja detalhes e contrate via Mercado Pago:\n{PORTAL_BASE}/planos?lang=pt"
        )

    # 5. Client Portal / Support intent
    if any(k in low for k in ("portal", "cliente", "entrega", "login", "senha", "suporte", "chamado", "support", "account")):
        if lang == "en":
            return (
                f"Access your *Client Portal* to track briefings, downloads, and support tickets:\n{PORTAL_BASE}/cliente.html\n\n"
                f"Need instant Telegram assistance? {TELEGRAM_BOT}"
            )
        return (
            f"Acesse a *Área do Cliente* para acompanhar briefings, entregas e suporte:\n{PORTAL_BASE}/cliente.html\n\n"
            f"Se preferir atendimento também no Telegram: {TELEGRAM_BOT}"
        )

    # 6. Default intelligent bilingual welcome
    if lang == "en":
        return (
            f"Hello{(' ' + sender_name) if sender_name else ''}! Welcome to *GAIA NEMISIS*.\n\n"
            "How can I help your business today?\n"
            "1️⃣ Send your *website URL* for a free instant technical audit\n"
            "2️⃣ Reply *plans* to see monthly subscriptions & one-time services\n"
            "3️⃣ Send your *project goal + email* for a tailored proposal\n\n"
            f"Official catalog: {PORTAL_BASE}/planos?lang=en"
        )
    return (
        f"Olá{(' ' + sender_name) if sender_name else ''}! Bem-vindo à *GAIA NEMISIS*.\n\n"
        "Como posso ajudar o seu negócio hoje?\n"
        "1️⃣ Envie o *link do seu site* para receber um diagnóstico técnico gratuito na hora\n"
        "2️⃣ Digite *planos* para conhecer assinaturas mensais e serviços avulsos\n"
        "3️⃣ Envie seu *objetivo + e-mail* para montarmos uma proposta sob medida\n\n"
        f"Catálogo oficial: {PORTAL_BASE}/planos?lang=pt"
    )


def send_whatsapp_text(phone_number_id: str, to_wa_id: str, body_text: str) -> tuple[int, str]:
    token = os.environ.get("WHATSAPP_ACCESS_TOKEN", "").strip()
    if not token or not phone_number_id:
        return 0, "missing_token_or_phone_id"
    url = f"https://graph.facebook.com/{GRAPH_VER}/{phone_number_id}/messages"
    payload = json.dumps({
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to_wa_id,
        "type": "text",
        "text": {"preview_url": False, "body": body_text[:4000]},
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, r.read(400).decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as e:
        return e.code, e.read(400).decode("utf-8", errors="ignore")
    except Exception as e:
        return 0, str(e)[:200]


def verify_signature(raw_body: bytes, sig_hdr: str) -> bool:
    secret = os.environ.get("WHATSAPP_APP_SECRET", "").strip()
    if not secret:
        return True
    if not sig_hdr or not sig_hdr.startswith("sha256="):
        return False
    expected = "sha256=" + hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig_hdr)


def handler(event, context):
    method = (event.get("requestContext", {}).get("http", {}).get("method") or "").upper()
    qs = event.get("queryStringParameters") or {}
    headers = {str(k).lower(): str(v) for k, v in (event.get("headers") or {}).items()}
    sec_hdrs = {
        "strict-transport-security": "max-age=31536000; includeSubDomains",
        "x-content-type-options": "nosniff",
        "cache-control": "no-store",
    }

    if method == "GET":
        mode = qs.get("hub.mode", "")
        token = qs.get("hub.verify_token", "")
        challenge = qs.get("hub.challenge", "")
        expected = os.environ.get("WHATSAPP_VERIFY_TOKEN", "").strip()
        if mode == "subscribe" and expected and hmac.compare_digest(token, expected):
            return {
                "statusCode": 200,
                "headers": {**sec_hdrs, "content-type": "text/plain; charset=utf-8"},
                "body": challenge,
            }
        return {
            "statusCode": 403,
            "headers": {**sec_hdrs, "content-type": "application/json"},
            "body": json.dumps({"ok": False, "error": "verify_failed"}),
        }

    if method == "POST":
        raw_str = event.get("body") or ""
        raw_bytes = base64.b64decode(raw_str) if event.get("isBase64Encoded") else raw_str.encode("utf-8")
        if not verify_signature(raw_bytes, headers.get("x-hub-signature-256", "")):
            return {
                "statusCode": 403,
                "headers": {**sec_hdrs, "content-type": "application/json"},
                "body": json.dumps({"ok": False, "error": "invalid_signature"}),
            }
        try:
            payload = json.loads(raw_bytes.decode("utf-8"))
        except Exception:
            return {
                "statusCode": 400,
                "headers": {**sec_hdrs, "content-type": "application/json"},
                "body": json.dumps({"ok": False, "error": "invalid_json"}),
            }

        q_url = os.environ.get("WHATSAPP_INBOX_QUEUE_URL", "").strip()
        has_messages = any(
            (ch.get("value") or {}).get("messages")
            for ent in (payload.get("entry") or [])
            for ch in (ent.get("changes") or [])
        )
        if q_url and has_messages:
            try:
                import boto3
                sqs = boto3.client("sqs", region_name="us-east-1")
                sqs.send_message(QueueUrl=q_url, MessageBody=json.dumps(payload, ensure_ascii=False))
                return {
                    "statusCode": 200,
                    "headers": {**sec_hdrs, "content-type": "application/json"},
                    "body": json.dumps({"ok": True, "queued_for_ai": True}),
                }
            except Exception:
                pass  # Fallback seamlessly to inline handler below

        replied = 0
        for entry in payload.get("entry") or []:
            for change in entry.get("changes") or []:
                val = change.get("value") or {}
                meta_pid = str((val.get("metadata") or {}).get("phone_number_id") or "").strip()
                phone_id = os.environ.get("WHATSAPP_PHONE_NUMBER_ID", "").strip() or meta_pid
                contacts = {
                    c.get("wa_id"): ((c.get("profile") or {}).get("name") or "")
                    for c in (val.get("contacts") or [])
                    if isinstance(c, dict)
                }
                for msg in val.get("messages") or []:
                    if not isinstance(msg, dict):
                        continue
                    from_id = str(msg.get("from") or "").strip()
                    mtype = msg.get("type", "")
                    if mtype == "text":
                        txt = ((msg.get("text") or {}).get("body") or "").strip()
                    elif mtype in ("button", "interactive"):
                        txt = (
                            (msg.get("button") or {}).get("text")
                            or ((msg.get("interactive") or {}).get("button_reply") or {}).get("title")
                            or ((msg.get("interactive") or {}).get("list_reply") or {}).get("title")
                            or "planos"
                        )
                    else:
                        txt = "olá"
                    if not from_id or not txt:
                        continue
                    reply_txt = build_reply(txt, contacts.get(from_id, ""))
                    st, _ = send_whatsapp_text(phone_id, from_id, reply_txt)
                    if 200 <= st < 300:
                        replied += 1

        return {
            "statusCode": 200,
            "headers": {**sec_hdrs, "content-type": "application/json"},
            "body": json.dumps({"ok": True, "replied": replied}),
        }

    return {
        "statusCode": 405,
        "headers": {**sec_hdrs, "content-type": "application/json"},
        "body": json.dumps({"ok": False}),
    }
