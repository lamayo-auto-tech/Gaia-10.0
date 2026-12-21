#!/usr/bin/env python3
"""
GAIA Autonomous Outreach AI Engine (R$ 0):
1. Bilingual AI replies via qwen3:8b for commercial emails not matched by legacy static regex
2. Autonomous D+3 and D+7 follow-up cadence with strict opt-out / reply / suppression guards
3. Instant Inbound Website Diagnostic auto-responder for [DIAGNOSTICO_INSTANTANEO] portal leads
"""
import base64
import datetime
import hashlib
import json
import re
import runpy
import sqlite3
import subprocess
import time
from email.headerregistry import Address
from email.message import EmailMessage
from email.utils import parseaddr
from pathlib import Path
from urllib.parse import quote
import smart_b2b_sender
from ollama_helper import BLOCKED_TOPICS_RE, TAX_INTENT_RE, answer_tax_question, ask_qwen, catalog_summary, detect_lang, live_audit_url

STATE_DIR = Path("/var/lib/gaia-outreach-ai")
DB_PATH = STATE_DIR / "outreach_ai.sqlite3"
STATUS_PATH = STATE_DIR / "status.json"
GMAIL_ENVIOS_DB = Path("/var/lib/gaia-mail-comercial/envios.sqlite3")
SES_DB = Path("/var/lib/gaia-ses-bridge/ses_state.sqlite3")
MAILBOX = "usaesuporte@gmail.com"
DAILY_CAP = 22
URL_RE = re.compile(r"https?://[^\s<>\"']+|www\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:/[^\s<>\"']*)?", re.I)


def open_db() -> sqlite3.Connection:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=15)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("""CREATE TABLE IF NOT EXISTS ai_replies (
        thread_id TEXT PRIMARY KEY,
        sender_hash TEXT NOT NULL,
        lang TEXT NOT NULL,
        gmail_id TEXT,
        sent_at INTEGER NOT NULL
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS followups (
        key TEXT PRIMARY KEY,
        email_hash TEXT NOT NULL,
        stage INTEGER NOT NULL,
        gmail_id TEXT,
        sent_at INTEGER NOT NULL
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS diagnostics_sent (
        journey_id TEXT PRIMARY KEY,
        email_hash TEXT NOT NULL,
        url TEXT NOT NULL,
        gmail_id TEXT,
        sent_at INTEGER NOT NULL
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS b2b_outreach_sent (
        opp_id TEXT PRIMARY KEY,
        email_sha256 TEXT UNIQUE NOT NULL,
        organization TEXT,
        lang TEXT NOT NULL,
        gmail_id TEXT,
        sent_at INTEGER NOT NULL
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS outreach_suppressions (
        email_sha256 TEXT PRIMARY KEY,
        email_masked TEXT,
        domain TEXT,
        reason TEXT NOT NULL,
        smtp_code TEXT,
        source TEXT,
        created_at INTEGER NOT NULL,
        created_iso TEXT NOT NULL
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS outreach_lang_audit (
        opp_id TEXT PRIMARY KEY,
        email_sha256 TEXT,
        lang TEXT NOT NULL,
        reason TEXT,
        status TEXT,
        checked_at INTEGER NOT NULL
    )""")
    db.commit()
    return db


def mask_email(addr: str) -> str:
    em = (addr or "").strip().lower()
    if "@" not in em:
        return "***"
    u, d = em.rsplit("@", 1)
    return (u[:2] + "***@" + d) if len(u) > 2 else ("***@" + d)


def add_suppression(
    db: sqlite3.Connection,
    addr: str,
    reason: str,
    smtp_code: str = "",
    source: str = "outreach_ai",
    created_iso: str | None = None,
) -> str:
    em = (addr or "").strip().lower()
    if not em or "@" not in em:
        return ""
    eh = hashlib.sha256(em.encode("utf-8")).hexdigest()
    dom = em.rsplit("@", 1)[1]
    now_ts = int(time.time())
    iso = created_iso or datetime.datetime.now(datetime.timezone.utc).isoformat()
    with db:
        db.execute(
            """INSERT INTO outreach_suppressions
               (email_sha256, email_masked, domain, reason, smtp_code, source, created_at, created_iso)
               VALUES (?,?,?,?,?,?,?,?)
               ON CONFLICT(email_sha256) DO UPDATE SET
                 reason=excluded.reason,
                 smtp_code=CASE WHEN excluded.smtp_code<>'' THEN excluded.smtp_code ELSE outreach_suppressions.smtp_code END,
                 source=excluded.source""",
            (eh, mask_email(em), dom, reason[:120], (smtp_code or "")[:40], source[:80], now_ts, iso),
        )
    # Mirror to SES suppressions SQLite
    if SES_DB.is_file():
        try:
            sc = sqlite3.connect(SES_DB, timeout=5)
            try:
                with sc:
                    sc.execute(
                        "INSERT OR IGNORE INTO suppressions (email_sha256, reason, subtype, message_id, created_at) VALUES (?,?,?,?,?)",
                        (eh, reason[:80], (smtp_code or source)[:60], source[:80], now_ts),
                    )
            finally:
                sc.close()
        except Exception:
            pass
    # Mirror to PostgreSQL gaia_marketing.suppression (Mautic + Azure ACS bridge)
    try:
        r_esc = reason[:80].replace("'", "''")
        s_esc = (f"{source}:{smtp_code}" if smtp_code else source)[:80].replace("'", "''")
        run_sql(
            f"INSERT INTO gaia_marketing.suppression (email_hash, reason, source) "
            f"VALUES ('{eh}', '{r_esc}', '{s_esc}') ON CONFLICT (email_hash) DO NOTHING;"
        )
    except Exception:
        pass
    # Mark private_opportunities row if present
    try:
        b64 = base64.b64encode(em.encode("utf-8")).decode("ascii")
        st_label = "suppressed_bounce_550" if "550" in (smtp_code or "") else "suppressed_bounce"
        run_sql(
            f"UPDATE nemisis_lab.private_opportunities SET status='{st_label}', last_seen=now() "
            f"WHERE lower(btrim(contact_email))=convert_from(decode('{b64}','base64'),'UTF8');"
        )
    except Exception:
        pass
    return eh


def run_sql(q: str) -> str:
    res = subprocess.run(
        ["/usr/sbin/runuser", "-u", "postgres", "--", "/usr/bin/psql", "-XqAt", "-d", "gaia_nemisis", "-v", "ON_ERROR_STOP=1"],
        input=q, text=True, capture_output=True, check=True, timeout=20,
    )
    return res.stdout.strip()


def is_blocked_email(addr: str) -> bool:
    em = (addr or "").strip().lower()
    if smart_b2b_sender.is_test_email(em):
        return True
    eh = hashlib.sha256(em.encode()).hexdigest()
    # 1. Local permanent outreach suppressions
    if DB_PATH.is_file():
        try:
            lc = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=5)
            try:
                if lc.execute("SELECT 1 FROM outreach_suppressions WHERE email_sha256=? LIMIT 1", (eh,)).fetchone():
                    return True
            finally:
                lc.close()
        except Exception:
            pass
    # 2. CRM do_not_contact + Mautic/ACS global suppression hash table
    b64 = base64.b64encode(em.encode()).decode()
    opt = int(run_sql(f"SELECT count(*)::int FROM nemisis_lab.customers WHERE lower(btrim(email))=convert_from(decode('{b64}','base64'),'UTF8') AND do_not_contact=true;") or "0")
    if opt > 0:
        return True
    try:
        gm_s = int(run_sql(f"SELECT count(*)::int FROM gaia_marketing.suppression WHERE lower(trim(email_hash))='{eh}';") or "0")
        if gm_s > 0:
            return True
    except Exception:
        pass
    # 3. SES suppressions SQLite
    if SES_DB.is_file():
        try:
            c = sqlite3.connect(f"file:{SES_DB}?mode=ro", uri=True, timeout=5)
            try:
                if c.execute("SELECT 1 FROM suppressions WHERE email_sha256=? LIMIT 1", (eh,)).fetchone():
                    return True
            finally:
                c.close()
        except Exception:
            pass
    return False


BOUNCE_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
BOUNCE_SMTP_RE = re.compile(r"\b(5[0-9]{2}\s+5\.[0-9]+\.[0-9]+|550|551|552|553|554|NXDOMAIN|Address not found|Recipient address rejected|User unknown)\b", re.I)


def ingest_gmail_bounces(db: sqlite3.Connection, token, api, inbound) -> int:
    """Scan recent Gmail delivery-failure NDRs and permanently suppress bounced/rejected addresses."""
    added = 0
    try:
        listing = api(token, "messages?q=" + quote("from:(mailer-daemon OR postmaster) newer_than:7d") + "&maxResults=25")
    except Exception:
        return 0
    for item in listing.get("messages") or []:
        mid = item.get("id", "")
        if not mid:
            continue
        try:
            m = api(token, f"messages/{quote(mid, safe='')}?format=full")
        except Exception:
            continue
        hdrs = {x["name"].lower(): x["value"] for x in (m.get("payload") or {}).get("headers") or []}
        body = (inbound["_extract_body_from_gmail"](m.get("payload")) or str(m.get("snippet") or ""))[:4000]
        full_txt = f"{hdrs.get('subject', '')}\n{body}"
        sm = BOUNCE_SMTP_RE.search(full_txt)
        if not sm:
            continue
        smtp_code = sm.group(1)[:40]
        # Prefer explicit X-Failed-Recipients header; fallback to extracted non-system emails in body
        cands = []
        if hdrs.get("x-failed-recipients"):
            cands.extend(BOUNCE_EMAIL_RE.findall(hdrs["x-failed-recipients"]))
        if not cands:
            cands.extend(BOUNCE_EMAIL_RE.findall(body))
        for em in cands:
            em_l = em.strip().lower()
            if not em_l or em_l == MAILBOX or any(x in em_l for x in ("mailer-daemon", "postmaster", "googlemail.com", "lamayoai.com")):
                continue
            if smart_b2b_sender.is_test_email(em_l):
                continue
            eh = hashlib.sha256(em_l.encode("utf-8")).hexdigest()
            if not db.execute("SELECT 1 FROM outreach_suppressions WHERE email_sha256=? LIMIT 1", (eh,)).fetchone():
                add_suppression(db, em_l, "gmail_ndr_permanent_bounce", smtp_code=smtp_code, source=f"gmail_ndr:{mid[:16]}")
                added += 1
    return added


def get_gmail_ctx():
    inbound = runpy.run_path("/usr/local/sbin/gaia-mail-inbound", run_name="gaia_mail_reader")
    adapter = runpy.run_path("/opt/gaia-authorizer/replies.py", run_name="gaia_gmail_api")
    cred = inbound["_refresh_credstore"]()
    if not cred:
        return None, None, None
    return cred["access_token"], adapter["api"], inbound


def send_gmail(token, api, to_addr: str, subject: str, text_body: str, thread_id: str | None = None, in_reply_to: str | None = None, html_body: str | None = None, is_outreach: bool = False, lang: str = "pt") -> str:
    if smart_b2b_sender.is_test_email(to_addr):
        return "suppressed-test-recipient"
    msg = EmailMessage()
    sender_label = "GAIA Nemisis Team" if lang == "en" else "Equipe GAIA Nemisis"
    msg["From"] = Address(sender_label, addr_spec=MAILBOX)
    msg["To"] = Address(addr_spec=to_addr)
    msg["Subject"] = subject
    if not is_outreach:
        msg["Auto-Submitted"] = "auto-replied"
    opt_subj = "stop" if lang == "en" else "parar"
    msg["List-Unsubscribe"] = f"<mailto:{MAILBOX}?subject={opt_subj}>"
    if in_reply_to:
        msg["In-Reply-To"] = in_reply_to
        msg["References"] = in_reply_to
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")
    payload = {"raw": base64.urlsafe_b64encode(msg.as_bytes()).decode()}
    if thread_id:
        payload["threadId"] = thread_id
    out = api(token, "messages/send", payload)
    return str(out.get("id") or "")


def cycle_smart_replies(db, token, api, inbound, budget_left: int) -> int:
    if budget_left <= 0:
        return 0
    sent = 0
    listing = api(token, "messages?q=" + quote("in:inbox newer_than:3d -from:me -in:spam -in:trash") + "&maxResults=12")
    for item in listing.get("messages") or []:
        if sent >= min(3, budget_left):
            break
        mid = item.get("id", "")
        tid = item.get("threadId", "")
        if not mid or not tid:
            continue
        if db.execute("SELECT 1 FROM ai_replies WHERE thread_id=?", (tid,)).fetchone():
            continue
        m = api(token, f"messages/{quote(mid, safe='')}?format=full")
        hdrs = {x["name"].lower(): x["value"] for x in (m.get("payload") or {}).get("headers") or []}
        if hdrs.get("auto-submitted", "no").lower() != "no" or hdrs.get("precedence", "").lower() in ("bulk", "list", "junk") or "list-id" in hdrs:
            continue
        sender = parseaddr(hdrs.get("from", ""))[1].strip().lower()
        if not sender or sender == MAILBOX or any(x in sender for x in ("noreply", "no-reply", "mailer-daemon", "google.com", "upwork.com", "freelancer.com", "workana.com", "99freelas.com.br", "mercadopago", "amazonaws.com")):
            continue
        if is_blocked_email(sender):
            continue

        # Check if we already replied in this thread
        thr = api(token, f"threads/{quote(tid, safe='')}?format=metadata&metadataHeaders=From")
        t_msgs = thr.get("messages") or []
        if not t_msgs:
            continue
        last_from = ""
        for h in (t_msgs[-1].get("payload") or {}).get("headers") or []:
            if h["name"].lower() == "from":
                last_from = parseaddr(h["value"])[1].strip().lower()
        if last_from == MAILBOX:
            continue

        subj = hdrs.get("subject", "GAIA Nemisis")
        body = (inbound["_extract_body_from_gmail"](m.get("payload")) or str(m.get("snippet") or ""))[:2000]
        if BLOCKED_TOPICS_RE.search(f"{subj} {body}"):
            continue

        # Only reply to customers already in our authorized CRM or explicitly asking about GAIA/projects
        b64 = base64.b64encode(sender.encode()).decode()
        is_cust = int(run_sql(f"SELECT count(*)::int FROM nemisis_lab.customers WHERE lower(btrim(email))=convert_from(decode('{b64}','base64'),'UTF8') AND contact_authorized=true AND do_not_contact=false;") or "0") > 0
        asks_commercial = bool(re.search(r"gaia|tax|tribut|contab|fiscal|cbs|ibs|nf-?e|xml|reforma|orçamento|orcamento|proposta|preço|preco|plano|site|landing|automa|sistema|quote|proposal|pricing|website|project", f"{subj} {body}", re.I))
        if not is_cust and not asks_commercial:
            continue

        lang = detect_lang(f"{subj} {body}")
        if TAX_INTENT_RE.search(f"{subj} {body}"):
            ai_txt = answer_tax_question(f"Assunto: {subj}\nMensagem: {body}", lang=lang)
            opt_line = "Reply 'stop' to opt out." if lang == "en" else "Se preferir nao receber novos contatos, responda 'parar'."
            if "parar" not in ai_txt.lower() and "stop" not in ai_txt.lower():
                ai_txt = f"{ai_txt}\n\n{opt_line}"
        else:
            cat = catalog_summary(lang)
            sys_p = (
                f"You are GAIA NEMISIS commercial specialist. Reply concisely (max 120 words) in {'English' if lang=='en' else 'Portuguese (Brazil)'}. "
                f"Official catalog: {cat} "
                f"Portal link: https://gaia.lamayoai.com/planos?lang={lang} | GAIA TAX: https://gaia.lamayoai.com/tax | Telegram: https://t.me/GaiaNemisisBot?start=email_{lang} "
                "Rules: Never invent prices outside the catalog, never ask for passwords/cards/sensitive data, end with a clear next step and opt-out line ('reply stop' or 'responda parar')."
            )
            ai_txt = ask_qwen(sys_p, f"Subject: {subj}\nMessage: {body}")
        if not ai_txt:
            continue
        re_subj = subj if subj.lower().startswith("re:") else f"Re: {subj}"
        gid = send_gmail(token, api, sender, re_subj, ai_txt, thread_id=tid, in_reply_to=hdrs.get("message-id"))
        with db:
            db.execute("INSERT OR REPLACE INTO ai_replies VALUES (?,?,?,?,?)", (tid, hashlib.sha256(sender.encode()).hexdigest(), lang, gid, int(time.time())))
        sent += 1
    return sent


def cycle_followups(db, token, api, budget_left: int) -> int:
    """Send polite D+3 and D+7 follow-ups only to contacts who haven't replied or opted out."""
    if budget_left <= 0 or not GMAIL_ENVIOS_DB.is_file():
        return 0
    now = int(time.time())
    sent = 0
    raw = run_sql("""
        SELECT coalesce(json_agg(t),'[]') FROM (
            SELECT c.email, c.company, c.preferred_locale, o.id::text AS opp_id, s.name AS service_name, o.description
            FROM nemisis_lab.customers c
            JOIN nemisis_lab.opportunities o ON o.customer_id = c.id
            JOIN nemisis_lab.services s ON s.id = o.service_id
            WHERE c.contact_authorized = true AND c.do_not_contact = false
              AND NULLIF(btrim(c.email),'') IS NOT NULL
              AND lower(c.email) NOT LIKE '%.invalid'
            ORDER BY o.created_at ASC LIMIT 30
        ) t;
    """)
    candidates = json.loads(raw or "[]")
    conn = sqlite3.connect(f"file:{GMAIL_ENVIOS_DB}?mode=ro", uri=True, timeout=5)
    try:
        for c in candidates:
            if sent >= min(3, budget_left):
                break
            em = c["email"].strip().lower()
            eh = hashlib.sha256(em.encode()).hexdigest()
            row = conn.execute("SELECT data, gmail_id FROM envios WHERE contato=? AND estado='aceito' ORDER BY data DESC LIMIT 1", (eh,)).fetchone()
            if not row:
                continue
            age_days = (now - int(row[0])) / 86400.0
            if age_days < 3.0:
                continue
            stage = 2 if age_days >= 7.0 else 1
            fkey = f"{eh}:stage{stage}"
            if db.execute("SELECT 1 FROM followups WHERE key=?", (fkey,)).fetchone():
                continue
            if is_blocked_email(em):
                continue
            # Check if prospect already replied in Gmail
            chk = api(token, "messages?q=" + quote(f"from:{em} newer_than:30d -in:sent") + "&maxResults=1")
            if chk.get("messages"):
                continue

            lang = detect_lang(c.get("description") or "", c.get("preferred_locale") or "")
            svc = c.get("service_name") or "Soluções Digitais"
            comp = c.get("company") or ""
            if lang == "en":
                subj = f"Quick follow-up | {svc} — GAIA Nemisis"
                body = (
                    f"Hello{(' ' + comp) if comp else ''},\n\n"
                    f"Following up briefly on our message about {svc}. "
                    "If helpful, you can get an instant free technical audit of your website directly in our Telegram assistant "
                    "(https://t.me/GaiaNemisisBot?start=followup_en or WhatsApp (https://wa.me/5521975867586)) or compare plans at https://gaia.lamayoai.com/planos?lang=en.\n\n"
                    "If this isn't a priority right now, just reply \"stop\" and we won't follow up again.\n\n"
                    "Best regards,\nGAIA Nemisis Team"
                )
            else:
                subj = f"Acompanhamento rápido | {svc} — GAIA Nemisis"
                body = (
                    f"Olá{(' equipe ' + comp) if comp else ''},\n\n"
                    f"Passando brevemente para retomar nosso contato sobre {svc}. "
                    "Se quiser avaliar sem compromisso, você pode receber um diagnóstico técnico gratuito do seu site em segundos no nosso Telegram "
                    "(https://t.me/GaiaNemisisBot?start=followup_pt ou WhatsApp (https://wa.me/5521975867586)) ou consultar os planos e entregáveis em https://gaia.lamayoai.com/planos?lang=pt.\n\n"
                    "Caso não seja prioridade agora, basta responder \"parar\" que encerramos o contato imediatamente.\n\n"
                    "Atenciosamente,\nEquipe GAIA Nemisis"
                )
            gid = send_gmail(token, api, em, subj, body)
            with db:
                db.execute("INSERT INTO followups VALUES (?,?,?,?,?)", (fkey, eh, stage, gid, now))
            sent += 1
    finally:
        conn.close()
    return sent


def cycle_inbound_diagnostics(db, token, api, budget_left: int) -> int:
    """Auto-audit URLs submitted via the free interactive diagnostic widget on gaia.lamayoai.com."""
    if budget_left <= 0:
        return 0
    raw = run_sql("""
        SELECT coalesce(json_agg(t),'[]') FROM (
            SELECT j.id::text AS jid, c.name, lower(btrim(c.email)) AS email, c.preferred_locale,
                   coalesce(o.title,'') || ' ' || coalesce(o.description,'') AS payload_txt
            FROM nemisis_lab.lead_journeys j
            JOIN nemisis_lab.customers c ON c.id = j.customer_id
            JOIN nemisis_lab.opportunities o ON o.id = j.opportunity_id
            WHERE c.contact_authorized = true AND c.do_not_contact = false
              AND (coalesce(o.title,'') ILIKE '%DIAGNOSTICO_INSTANTANEO%' OR coalesce(o.description,'') ILIKE '%DIAGNOSTICO_INSTANTANEO%')
            ORDER BY j.created_at DESC LIMIT 10
        ) t;
    """)
    rows = json.loads(raw or "[]")
    sent = 0
    for r in rows:
        if sent >= min(3, budget_left):
            break
        jid = r["jid"]
        em = r["email"]
        if db.execute("SELECT 1 FROM diagnostics_sent WHERE journey_id=?", (jid,)).fetchone():
            continue
        if is_blocked_email(em):
            continue
        m = URL_RE.search(r.get("payload_txt") or "")
        if not m:
            continue
        target_url = m.group(0).rstrip(".,);")
        lang = detect_lang(r.get("payload_txt") or "", r.get("preferred_locale") or "")
        audit = live_audit_url(target_url, lang=lang)
        if not audit.get("ok"):
            continue
        findings_str = "\n".join(f"- {f}" for f in audit["findings"])
        recs_str = ", ".join(audit["recommended"])
        if lang == "en":
            subj = f"Your Free Technical Audit: {audit['host']} | GAIA Nemisis"
            body = (
                f"Hello {r.get('name') or ''},\n\n"
                f"Here is the automated technical diagnostic you requested for {audit['url']} (HTTP {audit['status']}, {audit['elapsed_ms']}ms):\n\n"
                f"{findings_str}\n\n"
                f"Recommended GAIA solutions: {recs_str}\n"
                f"Explore plans & deliverables: https://gaia.lamayoai.com/planos?lang=en\n"
                f"Continue in Telegram: https://t.me/GaiaNemisisBot?start=diag_en\n\n"
                "Reply to this email with your goal/timeline for a tailored proposal, or reply \"stop\" to opt out.\n\n"
                "GAIA Nemisis Team"
            )
        else:
            subj = f"Seu Diagnóstico Técnico Gratuito: {audit['host']} | GAIA Nemisis"
            body = (
                f"Olá {r.get('name') or ''},\n\n"
                f"Segue o diagnóstico técnico automático que você solicitou para {audit['url']} (HTTP {audit['status']}, {audit['elapsed_ms']}ms):\n\n"
                f"{findings_str}\n\n"
                f"Soluções recomendadas da GAIA: {recs_str}\n"
                f"Ver planos e entregáveis: https://gaia.lamayoai.com/planos?lang=pt\n"
                f"Continuar no Telegram: https://t.me/GaiaNemisisBot?start=diag_pt\n\n"
                "Responda este e-mail com seu objetivo e prazo para montarmos sua proposta, ou responda \"parar\" para encerrar o contato.\n\n"
                "Equipe GAIA Nemisis"
            )
        gid = send_gmail(token, api, em, subj, body)
        with db:
            db.execute("INSERT INTO diagnostics_sent VALUES (?,?,?,?,?)", (jid, hashlib.sha256(em.encode()).hexdigest(), audit["url"], gid, int(time.time())))
        sent += 1
    return sent


def main():
    db = open_db()
    now = int(time.time())
    used_24h = (
        db.execute("SELECT count(*) FROM ai_replies WHERE sent_at>=?", (now - 86400,)).fetchone()[0]
        + db.execute("SELECT count(*) FROM followups WHERE sent_at>=?", (now - 86400,)).fetchone()[0]
        + db.execute("SELECT count(*) FROM diagnostics_sent WHERE sent_at>=?", (now - 86400,)).fetchone()[0]
        + db.execute("SELECT count(*) FROM b2b_outreach_sent WHERE sent_at>=?", (now - 86400,)).fetchone()[0]
    )
    budget = max(0, DAILY_CAP - used_24h)
    token, api, inbound = get_gmail_ctx()
    if not token:
        out = {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(), "status": "no_oauth"}
        print(json.dumps(out))
        return

    bounces_ingested = ingest_gmail_bounces(db, token, api, inbound)
    r_sent = cycle_smart_replies(db, token, api, inbound, budget)
    budget -= r_sent
    d_sent = cycle_inbound_diagnostics(db, token, api, budget)
    budget -= d_sent
    f_sent = cycle_followups(db, token, api, budget)
    budget -= f_sent
    b2b_sent = smart_b2b_sender.run_smart_b2b_cycle(db, token, api, run_sql, is_blocked_email, send_gmail, budget)

    out = {
        "at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "status": "ok",
        "bounces_ingested": bounces_ingested,
        "ai_replies_sent": r_sent,
        "inbound_diagnostics_sent": d_sent,
        "followups_sent": f_sent,
        "smart_b2b_outreach_sent": b2b_sent,
        "used_24h": used_24h + r_sent + d_sent + f_sent + b2b_sent,
        "daily_cap": DAILY_CAP,
    }
    STATUS_PATH.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
