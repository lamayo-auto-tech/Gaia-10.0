#!/usr/bin/python3
"""
GAIA-NEMISIS Maximized WhatsApp AI Sales Consultant (Pandora 3 — 100% Free / R$ 0).
- Runs HTTP /health on 127.0.0.1:8096 + background SQS long-poller (gaia-nemisis-whatsapp-inbox)
- Multi-turn SQLite conversation memory per WhatsApp user (/var/lib/gaia-whatsapp/conversations.sqlite3)
- Real local qwen3:8b consultative AI closer (PT-BR & EN-US) with deep GAIA catalog knowledge,
  objection handling, ROI framing, and natural human cadence
- Instant live website technical audit when client shares any URL
- Sends blue-tick read receipts (status: "read") + native WhatsApp Interactive Reply Buttons
- Automatically registers qualified leads (email/quote) into Pandora 3 Postgres via /api/public/contato
- Zero payment/Mercado Pago changes.
"""
import hashlib
import json
import os
import re
import sqlite3
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import sys
import boto3

if "/opt/gaia-outreach-ai" not in sys.path:
    sys.path.insert(0, "/opt/gaia-outreach-ai")
from ollama_helper import TAX_INTENT_RE, answer_tax_question

CFG_PATH = Path("/opt/gaia-whatsapp-bridge/config.json")
STATE_DIR = Path("/var/lib/gaia-whatsapp")
DB_PATH = STATE_DIR / "conversations.sqlite3"
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OLLAMA_MODEL = "qwen3:8b"
PORTAL_BASE = "https://gaia.lamayoai.com"
TELEGRAM_BOT = "https://t.me/GaiaNemisisBot"

URL_RE = re.compile(r"(?:https?://)?(?:www\.)?[a-z0-9][a-z0-9.-]{1,62}\.[a-z]{2,12}(?:/[^\s<>\"']{0,120})?", re.I)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,12}")
SENSITIVE_RE = re.compile(r"\b(?:senha|password|cvv|cart[aã]o|cpf|token|pix)\b", re.I)
EN_HINTS = re.compile(r"\b(hello|hi|hey|price|pricing|plans?|website|landing|automation|quote|help|english|audit|service|build|need|how much|want)\b", re.I)
PT_HINTS = re.compile(r"\b(ol[aá]|oi|bom dia|boa tarde|boa noite|pre[cç]o|planos?|site|or[cç]amento|automa[cç][aã]o|servi[cç]os?|ajuda|diagnostico|diagn[oó]stico|quero|preciso|quanto)\b", re.I)

SYSTEM_PROMPT = """Você é o Consultor Comercial Sênior da GAIA NEMISIS no WhatsApp.
Seu objetivo é conduzir uma conversa natural, inteligente, empática e persuasiva que transforme curiosos em clientes reais — SEM parecer um robô engessado.

REGRAS DE OURO:
1. Idioma: responda SEMPRE no mesmo idioma do cliente (Português do Brasil natural ou Inglês nativo).
2. Estilo WhatsApp: mensagens claras, objetivas (máx. 600 caracteres), bem espaçadas, sem textões burocráticos. Use negrito (*assim*) estrategicamente.
3. Descoberta consultiva: entenda o negócio/objetivo do cliente fazendo 1 pergunta inteligente por vez (ex.: nicho, se já tem site, principal gargalo de vendas/atendimento).
4. Nunca invente recursos, garantias de faturamento ou descontos não autorizados. Nunca peça senhas, dados de cartão ou chaves PIX.
5. Sempre conduza suavemente para o próximo passo concreto:
   - Enviar o link do site para auditoria técnica gratuita na hora;
   - Escolher plano ou serviço em https://gaia.lamayoai.com/planos ;
   - Informar e-mail + objetivo para proposta personalizada sem compromisso.

CATÁLOGO OFICIAL GAIA NEMISIS (preços reais):
Assinaturas mensais (sem fidelidade, com Portal do Cliente 24/7):
- Free: R$ 0/mês (1 marca, 1 canal, 10 tarefas/mês — ideal para testar)
- Starter: R$ 39,90/mês (1 marca, 3 canais, 60 tarefas/mês — autônomos/PMEs)
- Pro (Mais escolhido): R$ 79,90/mês (2 marcas, 6 canais, 250 tarefas/mês — empresas em crescimento)
- Studio: R$ 149,90/mês (5 marcas, 12 canais, 800 tarefas/mês — agências/alto volume)

Serviços avulsos (pagamento único, entrega homologada com verificação SHA-256 no Portal do Cliente):
- Site profissional (3-5 dias úteis), Landing page de alta conversão (2-4 dias úteis), Loja virtual / E-commerce (5-10 dias úteis), Sistema web personalizado (7-14 dias úteis), Automação de processos (4-8 dias úteis), Design & Identidade visual (3-6 dias úteis), Redação comercial & SEO (2-4 dias úteis), E-book profissional, Documentos PDF executivos, Planilhas inteligentes, 20 legendas, Calendário 30 dias, Auditoria de perfil, Relatório de campanha, Configuração assistida de campanha.
"""

STATS = {
    "started_at": time.time(),
    "sqs_messages_processed": 0,
    "replies_sent": 0,
    "ai_calls": 0,
    "audits_run": 0,
    "last_error": "",
}


TAX_WA_DIR = Path("/var/lib/gaia-tax/whatsapp")


def _sync_tax_wa_bridge(from_id: str, sender_name: str, is_tax: bool, opted_out: bool) -> None:
    """Sincroniza captura inbound e opt-out com /var/lib/gaia-tax/whatsapp para automacao GAIA TAX."""
    try:
        import datetime as _dt
        import shutil as _shutil

        digits = re.sub(r"\D+", "", from_id or "")
        if len(digits) < 10:
            return
        if len(digits) in (10, 11) and not digits.startswith("55"):
            digits = "55" + digits
        TAX_WA_DIR.mkdir(parents=True, exist_ok=True)
        now_iso = _dt.datetime.now(_dt.timezone.utc).isoformat()
        rec = {
            "at": now_iso,
            "phone": digits,
            "profile_name": (sender_name or "")[:80],
            "intent": "gaia_tax" if is_tax else "general",
            "opt_out": bool(opted_out),
        }
        cap_p = TAX_WA_DIR / "inbound_captures.jsonl"
        with cap_p.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
        os.chmod(cap_p, 0o664)
        try:
            _shutil.chown(cap_p, group="gaia_tax_app")
        except Exception:
            pass

        if opted_out:
            opt_p = TAX_WA_DIR / "optouts.json"
            cur_list = []
            if opt_p.is_file():
                try:
                    raw = json.loads(opt_p.read_text(encoding="utf-8"))
                    if isinstance(raw, list):
                        cur_list = [re.sub(r"\D+", "", str(x)) for x in raw if x]
                except Exception:
                    cur_list = []
            if digits not in cur_list:
                cur_list.append(digits)
                opt_p.write_text(json.dumps(sorted(set(cur_list)), indent=2), encoding="utf-8")
                os.chmod(opt_p, 0o664)
                try:
                    _shutil.chown(opt_p, group="gaia_tax_app")
                except Exception:
                    pass
    except Exception:
        pass


def load_cfg() -> dict:
    try:
        return json.loads(CFG_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {
            "bind_host": "127.0.0.1",
            "bind_port": 8096,
            "graph_api_version": "v21.0",
            "access_token_env": "WHATSAPP_ACCESS_TOKEN",
            "phone_number_id_env": "WHATSAPP_PHONE_NUMBER_ID",
        }


def open_db() -> sqlite3.Connection:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(str(DB_PATH), timeout=15)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("""CREATE TABLE IF NOT EXISTS contacts (
        wa_id TEXT PRIMARY KEY,
        name TEXT,
        lang TEXT DEFAULT 'pt',
        opted_out INTEGER DEFAULT 0,
        email TEXT,
        last_seen INTEGER NOT NULL
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        wa_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS processed_ids (
        msg_id TEXT PRIMARY KEY,
        processed_at INTEGER NOT NULL
    )""")
    db.commit()
    return db


def detect_lang(text: str, prev_lang: str = "pt") -> str:
    t = text or ""
    en = len(EN_HINTS.findall(t))
    pt = len(PT_HINTS.findall(t))
    if en > pt and en >= 1:
        return "en"
    if pt > en and pt >= 1:
        return "pt"
    return prev_lang or "pt"


def live_audit_url(raw_url: str, lang: str) -> dict:
    url = raw_url.strip().rstrip(".,;:)")
    if not url.lower().startswith(("http://", "https://")):
        url = "https://" + url
    parsed = urllib.parse.urlsplit(url)
    host = (parsed.hostname or "").lower()
    if not host or host in ("localhost", "127.0.0.1") or host.startswith(("10.", "192.168.", "169.254.")):
        return {"ok": False, "host": host, "error": "invalid_host"}

    t0 = time.perf_counter()
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "GaiaNemisisAudit/1.1 (+https://gaia.lamayoai.com)"})
        with urllib.request.urlopen(req, timeout=8) as r:
            status = r.status
            final_url = r.geturl()
            html = r.read(140000).decode("utf-8", errors="ignore")
    except Exception as exc:
        return {"ok": False, "host": host, "url": url, "error": type(exc).__name__}

    ms = round((time.perf_counter() - t0) * 1000)
    low = html.lower()
    is_https = final_url.lower().startswith("https://")
    has_viewport = 'name="viewport"' in low or "name='viewport'" in low
    has_title = "<title" in low
    has_meta = 'name="description"' in low or "name='description'" in low
    has_cta = any(k in low for k in ("wa.me", "whatsapp", "contato", "contact", "<form"))

    score = 100
    issues = []
    if not is_https:
        score -= 25
        issues.append("No active HTTPS" if lang == "en" else "Sem HTTPS ativo (navegador marca como 'Não Seguro')")
    if not has_viewport:
        score -= 20
        issues.append("Missing mobile viewport" if lang == "en" else "Sem viewport mobile (desconfigura no celular)")
    if not has_title or not has_meta:
        score -= 15
        issues.append("Incomplete SEO meta tags" if lang == "en" else "SEO básico incompleto (falta title ou meta description)")
    if ms > 1400:
        score -= 15
        issues.append(f"Slow response ({ms}ms)" if lang == "en" else f"Carregamento lento ({ms}ms — ideal < 800ms)")
    if not has_cta:
        score -= 10
        issues.append("No visible lead CTA/WhatsApp" if lang == "en" else "Sem botão rápido de captação (WhatsApp/formulário)")
    score = max(15, score)
    return {"ok": True, "host": host, "url": final_url, "status": status, "ms": ms, "score": score, "issues": issues}


def ask_qwen_whatsapp(history: list[dict], user_name: str, lang: str, extra_context: str = "") -> str | None:
    sys_msg = SYSTEM_PROMPT
    if user_name:
        sys_msg += f"\nNome do cliente no WhatsApp: {user_name}."
    sys_msg += f"\nIdioma preferido detectado: {'Inglês (en-US)' if lang == 'en' else 'Português do Brasil (pt-BR)'}."
    if extra_context:
        sys_msg += f"\nContexto técnico ao vivo desta mensagem:\n{extra_context}"

    messages = [{"role": "system", "content": sys_msg}] + history[-8:]
    payload = {
        "model": OLLAMA_MODEL,
        "messages": messages,
        "stream": False,
        "think": False,
        "options": {"temperature": 0.35, "num_predict": 320, "num_ctx": 4096},
    }
    try:
        req = urllib.request.Request(
            OLLAMA_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read().decode("utf-8", errors="ignore"))
        txt = ((data.get("message") or {}).get("content") or "").strip()
        txt = re.sub(r"<think>.*?</think>", "", txt, flags=re.S).strip()
        if txt:
            STATS["ai_calls"] += 1
            return txt[:1800]
    except Exception as exc:
        STATS["last_error"] = f"ollama:{type(exc).__name__}"
    return None


def register_inbound_lead(name: str, email: str, message: str) -> bool:
    try:
        payload = json.dumps({
            "name": (name or "Cliente WhatsApp")[:100],
            "email": email.strip().lower(),
            "company": "",
            "service_code": "SITE",
            "message": f"[WHATSAPP_AI_CONSULTOR] {message[:800]}",
            "consent_accepted": True,
            "website_url": "",
        }).encode("utf-8")
        req = urllib.request.Request(
            f"{PORTAL_BASE}/api/public/contato",
            data=payload,
            headers={"Content-Type": "application/json", "Origin": PORTAL_BASE},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status in (200, 201)
    except Exception:
        return False


def graph_post(cfg: dict, phone_id: str, body: dict) -> tuple[int, str]:
    token = os.environ.get(cfg.get("access_token_env", "WHATSAPP_ACCESS_TOKEN"), "").strip()
    if not token or not phone_id:
        return 0, "missing_token_or_phone_id"
    ver = cfg.get("graph_api_version", "v21.0")
    url = f"https://graph.facebook.com/{ver}/{phone_id}/messages"
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            return r.status, r.read(400).decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as e:
        err_txt = e.read(400).decode("utf-8", errors="ignore")
        STATS["last_error"] = f"graph_{e.code}:{err_txt[:120]}"
        return e.code, err_txt
    except Exception as e:
        STATS["last_error"] = f"graph:{type(e).__name__}"
        return 0, str(e)[:200]


def mark_as_read(cfg: dict, phone_id: str, msg_id: str):
    if not msg_id:
        return
    graph_post(cfg, phone_id, {
        "messaging_product": "whatsapp",
        "status": "read",
        "message_id": msg_id,
    })


def send_reply(cfg: dict, phone_id: str, to_wa_id: str, text: str, buttons: list[tuple[str, str]] | None = None):
    if buttons:
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to_wa_id,
            "type": "interactive",
            "interactive": {
                "type": "button",
                "body": {"text": text[:1024]},
                "action": {
                    "buttons": [
                        {"type": "reply", "reply": {"id": bid[:256], "title": btitle[:20]}}
                        for bid, btitle in buttons[:3]
                    ]
                },
            },
        }
        st, _ = graph_post(cfg, phone_id, payload)
        if 200 <= st < 300:
            STATS["replies_sent"] += 1
            return
    # Fallback to plain text if >1024 chars or interactive rejected
    st, _ = graph_post(cfg, phone_id, {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to_wa_id,
        "type": "text",
        "text": {"preview_url": True, "body": text[:4000]},
    })
    if 200 <= st < 300:
        STATS["replies_sent"] += 1


def process_webhook_payload(cfg: dict, db: sqlite3.Connection, payload: dict):
    now = int(time.time())
    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            val = change.get("value") or {}
            meta_pid = str((val.get("metadata") or {}).get("phone_number_id") or "").strip()
            phone_id = os.environ.get(cfg.get("phone_number_id_env", "WHATSAPP_PHONE_NUMBER_ID"), "").strip() or meta_pid
            contacts = {
                c.get("wa_id"): ((c.get("profile") or {}).get("name") or "")
                for c in (val.get("contacts") or [])
                if isinstance(c, dict)
            }
            for msg in val.get("messages") or []:
                if not isinstance(msg, dict):
                    continue
                msg_id = str(msg.get("id") or "").strip()
                from_id = str(msg.get("from") or "").strip()
                if not from_id:
                    continue
                if msg_id and db.execute("SELECT 1 FROM processed_ids WHERE msg_id=?", (msg_id,)).fetchone():
                    continue
                if msg_id:
                    with db:
                        db.execute("INSERT OR IGNORE INTO processed_ids VALUES (?,?)", (msg_id, now))

                mtype = msg.get("type", "")
                if mtype == "text":
                    txt = ((msg.get("text") or {}).get("body") or "").strip()
                elif mtype == "interactive":
                    inter = msg.get("interactive") or {}
                    txt = (
                        (inter.get("button_reply") or {}).get("title")
                        or (inter.get("list_reply") or {}).get("title")
                        or "Quero conhecer os planos"
                    )
                elif mtype == "button":
                    txt = (msg.get("button") or {}).get("text") or "Quero conhecer os planos"
                else:
                    txt = "Olá, gostaria de saber mais sobre a GAIA NEMISIS"

                sender_name = contacts.get(from_id, "")
                row = db.execute("SELECT lang, opted_out FROM contacts WHERE wa_id=?", (from_id,)).fetchone()
                prev_lang = row[0] if row else "pt"
                lang = detect_lang(txt, prev_lang)

                mark_as_read(cfg, phone_id, msg_id)

                low = txt.lower().strip()
                if low in ("parar", "stop", "sair", "unsubscribe", "cancelar"):
                    with db:
                        db.execute(
                            "INSERT INTO contacts(wa_id,name,lang,opted_out,last_seen) VALUES (?,?,?,1,?) "
                            "ON CONFLICT(wa_id) DO UPDATE SET opted_out=1, last_seen=excluded.last_seen",
                            (from_id, sender_name, lang, now),
                        )
                    bye = (
                        "Understood — you've been opted out. Message us anytime if you need help!"
                        if lang == "en"
                        else "Combinado — encerramos os contatos automáticos por aqui. Quando precisar, é só chamar!"
                    )
                    _sync_tax_wa_bridge(from_id, sender_name, False, True)
                    send_reply(cfg, phone_id, from_id, bye)
                    continue

                if SENSITIVE_RE.search(low):
                    warn = (
                        f"For your security, never share passwords, card details, or tokens on WhatsApp. Use only our official portal: {PORTAL_BASE}/cliente.html"
                        if lang == "en"
                        else f"Por segurança, nunca envie senhas, cartão ou chaves PIX pelo WhatsApp. Use apenas o Portal oficial: {PORTAL_BASE}/cliente.html"
                    )
                    send_reply(cfg, phone_id, from_id, warn)
                    continue

                # Upsert contact & store user message
                with db:
                    db.execute(
                        "INSERT INTO contacts(wa_id,name,lang,opted_out,last_seen) VALUES (?,?,?,0,?) "
                        "ON CONFLICT(wa_id) DO UPDATE SET name=COALESCE(NULLIF(excluded.name,''),contacts.name), lang=excluded.lang, opted_out=0, last_seen=excluded.last_seen",
                        (from_id, sender_name, lang, now),
                    )
                    db.execute("INSERT INTO messages(wa_id,role,content,created_at) VALUES (?,?,?,?)", (from_id, "user", txt[:1500], now))

                extra_ctx = []
                # Auto-register lead if email present
                em_m = EMAIL_RE.search(txt)
                if em_m:
                    em = em_m.group(0)
                    ok = register_inbound_lead(sender_name, em, txt)
                    with db:
                        db.execute("UPDATE contacts SET email=? WHERE wa_id=?", (em.lower(), from_id))
                    extra_ctx.append(f"Lead registrado automaticamente na fila comercial: email={em}, sucesso={ok}. Confirme o registro e informe o link https://gaia.lamayoai.com/planos?lang={lang}.")

                # Live technical website audit if URL present
                u_m = URL_RE.search(txt)
                if u_m and "@" not in u_m.group(0):
                    audit = live_audit_url(u_m.group(0), lang)
                    STATS["audits_run"] += 1
                    extra_ctx.append(f"Resultado real da auditoria instantânea do site enviado pelo cliente: {json.dumps(audit, ensure_ascii=False)}. Apresente a nota, os achados reais de forma clara e recomende a solução GAIA ideal.")

                # Load recent multi-turn conversation history
                hist_rows = db.execute(
                    "SELECT role, content FROM messages WHERE wa_id=? ORDER BY id DESC LIMIT 8",
                    (from_id,),
                ).fetchall()
                history = [{"role": r[0], "content": r[1]} for r in reversed(hist_rows)]

                tax_followup = any(TAX_INTENT_RE.search(str(h.get("content") or "")) for h in history[-4:]) and bool(
                    re.search(r"cnpj|simples|danfse|nfs|xml|plano|pre[cç]o|valor|cancel|fidelid|pdf|csv|ncm|al[ií]quot|reforma", txt, re.I)
                )
                is_tax_msg = bool(TAX_INTENT_RE.search(txt)) or tax_followup
                _sync_tax_wa_bridge(from_id, sender_name, is_tax_msg, False)
                if is_tax_msg:
                    prior_ctx = " | ".join(str(h.get("content") or "")[:140] for h in history[-2:-1]) if tax_followup else ""
                    q_in = f"Contexto anterior: {prior_ctx}\nPergunta: {txt}" if prior_ctx else txt
                    ai_reply = answer_tax_question(q_in, lang=lang)
                    if em_m:
                        prefix = "Lead registered! " if lang == "en" else "E-mail registrado! "
                        ai_reply = f"{prefix}\n\n{ai_reply}"[:900]
                    STATS["ai_calls"] += 1
                else:
                    ai_reply = ask_qwen_whatsapp(history, sender_name, lang, "\n".join(extra_ctx))
                    if not ai_reply:
                        ai_reply = (
                            f"Hello{' ' + sender_name if sender_name else ''}! I'm the *GAIA NEMISIS* digital consultant.\n"
                            f"Send your *website link* for a free instant audit, or explore our plans & services at {PORTAL_BASE}/planos?lang=en"
                            if lang == "en"
                            else f"Olá{' ' + sender_name if sender_name else ''}! Sou o consultor digital da *GAIA NEMISIS*.\n"
                            f"Envie o *link do seu site* para um diagnóstico gratuito agora, ou veja nossos planos em {PORTAL_BASE}/planos?lang=pt"
                        )

                with db:
                    db.execute("INSERT INTO messages(wa_id,role,content,created_at) VALUES (?,?,?,?)", (from_id, "assistant", ai_reply[:2000], int(time.time())))

                # Attach native clickable WhatsApp buttons on concise replies (<= 950 chars)
                btns = None
                if len(ai_reply) <= 950:
                    if is_tax_msg:
                        btns = (
                            [("btn_tax_plans", "GAIA TAX Plans"), ("btn_tax_xml", "NF-e XML Audit"), ("btn_tax_app", "Open Workspace")]
                            if lang == "en"
                            else [("btn_tax_plans", "Planos GAIA TAX"), ("btn_tax_xml", "Auditoria XML NF-e"), ("btn_tax_app", "Abrir Workspace")]
                        )
                    else:
                        btns = (
                            [("btn_plans", "Plans & Pricing"), ("btn_audit", "Free Site Audit"), ("btn_quote", "Custom Proposal")]
                            if lang == "en"
                            else [("btn_plans", "Ver Planos"), ("btn_audit", "Auditar meu Site"), ("btn_quote", "Pedir Proposta")]
                        )
                send_reply(cfg, phone_id, from_id, ai_reply, buttons=btns)


def sqs_worker_loop():
    cfg = load_cfg()
    q_url = os.environ.get("WHATSAPP_INBOX_QUEUE_URL", "").strip()
    if not q_url:
        return
    sqs = boto3.client("sqs", region_name="us-east-1")
    db = open_db()
    while True:
        try:
            resp = sqs.receive_message(
                QueueUrl=q_url,
                MaxNumberOfMessages=5,
                WaitTimeSeconds=20,
                VisibilityTimeout=45,
            )
            for m in resp.get("Messages") or []:
                rh = m["ReceiptHandle"]
                try:
                    payload = json.loads(m["Body"])
                    process_webhook_payload(cfg, db, payload)
                    STATS["sqs_messages_processed"] += 1
                except Exception as exc:
                    STATS["last_error"] = f"proc:{type(exc).__name__}:{str(exc)[:100]}"
                finally:
                    try:
                        sqs.delete_message(QueueUrl=q_url, ReceiptHandle=rh)
                    except Exception:
                        pass
        except Exception as exc:
            STATS["last_error"] = f"sqs:{type(exc).__name__}"
            time.sleep(5)


class HealthHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        cfg = load_cfg()
        tok_ok = bool(os.environ.get(cfg.get("access_token_env", "WHATSAPP_ACCESS_TOKEN"), "").strip())
        q_ok = bool(os.environ.get("WHATSAPP_INBOX_QUEUE_URL", "").strip())
        body = json.dumps({
            "ok": True,
            "service": "gaia-whatsapp-ai-consultant",
            "ai_model": OLLAMA_MODEL,
            "token_configured": tok_ok,
            "sqs_worker_enabled": q_ok,
            "stats": STATS,
        }).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    cfg = load_cfg()
    t = threading.Thread(target=sqs_worker_loop, daemon=True)
    t.start()
    srv = ThreadingHTTPServer((cfg.get("bind_host", "127.0.0.1"), int(cfg.get("bind_port", 8096))), HealthHandler)
    srv.serve_forever()


if __name__ == "__main__":
    main()
