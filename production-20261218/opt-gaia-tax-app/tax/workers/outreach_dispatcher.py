"""Despachante autonomo GAIA TAX via canal autorizado (Gmail OAuth + WhatsApp Meta API) com opt-out, dedup e cap diario."""
import base64
import hashlib
import json
import os
import re
import sqlite3
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from email.headerregistry import Address
from email.message import EmailMessage
from email.utils import parseaddr
from pathlib import Path
from typing import Any

from tax.domain.db import system_tx
from tax.domain.flags import load_flags
from tax.domain.types import sanitize_log_text
from tax.prospecting.qualifier import email_sha256, qualify_and_store_lead

MAILBOX = "usaesuporte@gmail.com"
OUTREACH_AI_DB = Path("/var/lib/gaia-outreach-ai/outreach_ai.sqlite3")
STATUS_FILE = Path("/var/lib/gaia-tax/outreach_status.json")
WA_ENV_FILE = Path("/var/lib/gaia-tax/whatsapp-meta.env")
WA_DATA_DIR = Path("/var/lib/gaia-tax/whatsapp")
WA_LEADS_FILE = Path("/var/lib/gaia-tax/whatsapp_tax_leads.json")
WA_PHONE_RE = re.compile(r"(?:wa\.me/|whatsapp\.com/send\?phone=)(\d{10,15})")
OPTOUT_RE = re.compile(
    r"\b(parar|pare|descadastrar|cancelar\s+inscricao|unsubscribe|nao\s+quero|remover|opt[- ]?out|stop)\b",
    re.I,
)

# Mapa enxuto DDD -> UF para inferir UF de leads inbound do WhatsApp
_DDD_UF = {
    "11": "SP", "12": "SP", "13": "SP", "14": "SP", "15": "SP", "16": "SP", "17": "SP", "18": "SP", "19": "SP",
    "21": "RJ", "22": "RJ", "24": "RJ", "27": "ES", "28": "ES",
    "31": "MG", "32": "MG", "33": "MG", "34": "MG", "35": "MG", "37": "MG", "38": "MG",
    "41": "PR", "42": "PR", "43": "PR", "44": "PR", "45": "PR", "46": "PR",
    "47": "SC", "48": "SC", "49": "SC", "51": "RS", "53": "RS", "54": "RS", "55": "RS",
    "61": "DF", "62": "GO", "63": "TO", "64": "GO", "65": "MT", "66": "MT", "67": "MS", "68": "AC", "69": "RO",
    "71": "BA", "73": "BA", "74": "BA", "75": "BA", "77": "BA", "79": "SE",
    "81": "PE", "82": "AL", "83": "PB", "84": "RN", "85": "CE", "86": "PI", "87": "PE", "88": "CE", "89": "PI",
    "91": "PA", "92": "AM", "93": "PA", "94": "PA", "95": "RR", "96": "AP", "97": "AM", "98": "MA", "99": "MA",
}


def _load_gmail_access_token() -> str:
    cred_dir = os.environ.get("CREDENTIALS_DIRECTORY", "").strip()
    cred_path = Path(cred_dir) / "gaia-comercial-oauth" if cred_dir else Path("/etc/credstore/gaia-comercial-oauth")
    if not cred_path.is_file():
        raise RuntimeError("MISSING_GMAIL_OAUTH_CREDENTIAL")
    d = json.loads(cred_path.read_text(encoding="utf-8"))
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=urllib.parse.urlencode({
            "client_id": d["client_id"],
            "client_secret": d["client_secret"],
            "refresh_token": d["refresh_token"],
            "grant_type": "refresh_token",
        }).encode("utf-8"),
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        tok = json.load(resp)
    access = str(tok.get("access_token") or "").strip()
    if not access:
        raise RuntimeError("EMPTY_GMAIL_ACCESS_TOKEN")
    return access


def _gmail_api(token: str, path: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    url = f"https://gmail.googleapis.com/gmail/v1/users/me/{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    hdrs = {"Authorization": f"Bearer {token}"}
    if payload is not None:
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=hdrs, method=("POST" if payload is not None else "GET"))
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.load(resp)


def _sync_gmail_optouts(token: str) -> int:
    """Sincroniza pedidos recentes de 'parar'/descadastro na caixa comercial antes de qualquer envio."""
    updated = 0
    try:
        q = urllib.parse.quote("in:inbox newer_than:4d -from:me")
        listing = _gmail_api(token, f"messages?q={q}&maxResults=15")
        for it in listing.get("messages") or []:
            mid = it.get("id")
            if not mid:
                continue
            m = _gmail_api(token, f"messages/{urllib.parse.quote(mid, safe='')}?format=metadata&metadataHeaders=From&metadataHeaders=Subject")
            snippet = str(m.get("snippet") or "")
            hdrs = {h["name"].lower(): h["value"] for h in (m.get("payload") or {}).get("headers") or []}
            subj = str(hdrs.get("subject") or "")
            if not OPTOUT_RE.search(f"{subj} {snippet}"):
                continue
            sender = parseaddr(hdrs.get("from", ""))[1].strip().lower()
            if not sender or sender == MAILBOX:
                continue
            sh = email_sha256(sender)
            with system_tx() as conn:
                conn.execute(
                    """
                    UPDATE gaia_tax.prospecting_leads
                    SET opt_out = true, stage = 'BLOCKED_OPTOUT_OR_UNAUTH', updated_at = now()
                    WHERE contact_email_hash = %s AND opt_out IS FALSE
                    """,
                    (sh,),
                )
                conn.execute(
                    """
                    UPDATE gaia_tax.outreach_drafts
                    SET authorizer_state = 'blocked_optout', dispatch_status = 'skipped_optout', target_email = NULL
                    WHERE contact_email_hash = %s AND external_sends = 0
                    """,
                    (sh,),
                )
            updated += 1
    except Exception:
        pass
    return updated


def _already_in_outreach_ai(em_hash: str) -> bool:
    if not OUTREACH_AI_DB.is_file():
        return False
    try:
        c = sqlite3.connect(f"file:{OUTREACH_AI_DB}?mode=ro", uri=True, timeout=4)
        try:
            if c.execute("SELECT 1 FROM b2b_outreach_sent WHERE email_sha256 = ? LIMIT 1", (em_hash,)).fetchone():
                return True
        finally:
            c.close()
    except Exception:
        pass
    return False


def _send_gmail_message(token: str, *, to_addr: str, subject: str, text_body: str, html_body: str | None) -> str:
    msg = EmailMessage()
    msg["From"] = Address("Equipe GAIA Nemisis - GAIA TAX", addr_spec=MAILBOX)
    msg["To"] = Address(addr_spec=to_addr)
    msg["Subject"] = subject
    msg["List-Unsubscribe"] = f"<mailto:{MAILBOX}?subject=parar>"
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
    out = _gmail_api(token, "messages/send", {"raw": raw})
    return str(out.get("id") or "")


def _read_wa_env() -> dict[str, str]:
    env_p = Path(os.environ.get("GAIA_TAX_WA_ENV_FILE", str(WA_ENV_FILE)))
    out: dict[str, str] = {}
    if not env_p.is_file():
        return out
    for line in env_p.read_text(encoding="utf-8", errors="replace").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def _uf_from_br_phone(digits: str) -> str:
    d = re.sub(r"\D+", "", digits or "")
    if d.startswith("55") and len(d) >= 12:
        return _DDD_UF.get(d[2:4], "SP")
    if len(d) >= 10:
        return _DDD_UF.get(d[:2], "SP")
    return "SP"


def _write_json_atomic(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8")
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), prefix=f".{path.name}.")
    try:
        os.write(fd, raw)
        os.close(fd)
        os.chmod(tmp_name, 0o660)
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _check_meta_template_status(tok: str, waba_id: str, tmpl: str) -> tuple[str, str, str]:
    """Consulta o status atual do template na Meta Graph API v21.0."""
    if not waba_id or not tok or not tmpl:
        return "UNKNOWN", "", ""
    try:
        q_ep = (
            f"https://graph.facebook.com/v21.0/{urllib.parse.quote(waba_id, safe='')}/message_templates"
            f"?name={urllib.parse.quote(tmpl, safe='')}&fields=id,name,status,language,rejected_reason&limit=10"
        )
        t_req = urllib.request.Request(q_ep, headers={"Authorization": f"Bearer {tok}"}, method="GET")
        with urllib.request.urlopen(t_req, timeout=10) as t_resp:
            t_data = (json.load(t_resp).get("data") or [])
        matched = next((x for x in t_data if str(x.get("name") or "") == tmpl), None)
        if matched:
            return (
                str(matched.get("status") or "UNKNOWN").upper(),
                str(matched.get("rejected_reason") or ""),
                str(matched.get("id") or ""),
            )
        return "NOT_FOUND", "", ""
    except Exception:
        return "CHECK_ERROR", "", ""


def run_whatsapp_automation(
    *,
    max_batch: int | None = None,
    ignore_auto_flag: bool = False,
    max_elapsed_sec: float | None = None,
) -> dict[str, Any]:
    """Sincroniza capturas inbound do WhatsApp e executa disparos ativos aprovados via Meta Cloud API."""
    started = time.monotonic()
    wa_dir = Path(os.environ.get("GAIA_TAX_WA_DATA_DIR", str(WA_DATA_DIR)))
    opt_file = wa_dir / "optouts.json"
    optouts: set[str] = set()
    if opt_file.is_file():
        try:
            raw_opt = json.loads(opt_file.read_text(encoding="utf-8"))
            if isinstance(raw_opt, list):
                optouts = {re.sub(r"\D+", "", str(x)) for x in raw_opt if x}
        except Exception:
            pass

    inbound_synced = 0
    cap_file = wa_dir / "inbound_captures.jsonl"
    if cap_file.is_file():
        for ln in cap_file.read_text(encoding="utf-8", errors="replace").splitlines():
            if not ln.strip():
                continue
            try:
                rec = json.loads(ln)
            except Exception:
                continue
            digits = re.sub(r"\D+", "", str(rec.get("phone") or ""))
            if not digits or len(digits) < 10:
                continue
            ph_hash = hashlib.sha256(digits.encode("utf-8")).hexdigest()
            is_opt = bool(rec.get("opt_out")) or (digits in optouts)
            is_tax = rec.get("intent") == "gaia_tax"
            cname = str(rec.get("profile_name") or "").strip()[:80]
            label = f"WhatsApp Inbound ({cname or ('***' + digits[-4:])})"
            try:
                qualify_and_store_lead(
                    source_channel="cadastro_inbound_consentido",
                    source_ref=f"wa-in-{ph_hash[:24]}",
                    uf=_uf_from_br_phone(digits),
                    entity_name=label,
                    entity_kind="escritorio_contabil" if is_tax else "empresa_privada",
                    segment="escritorio_contabil_pequeno_medio" if is_tax else "departamento_fiscal_empresarial",
                    estimated_cnpjs=5 if is_tax else 1,
                    legal_basis="Contato inbound espontaneo via WhatsApp Business Cloud API (LGPD Art. 7 V/IX) com opt-out imediato",
                    opt_out=is_opt,
                    contact_whatsapp_url=f"https://wa.me/{digits}",
                    source_kind="inbound_whatsapp",
                    metadata_json={"last_intent": rec.get("intent") or "general", "captured_at": rec.get("at") or ""},
                )
                inbound_synced += 1
            except Exception:
                pass

    env = _read_wa_env()
    tok = env.get("WHATSAPP_ACCESS_TOKEN", "").strip()
    pid = env.get("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    if not tok or not pid:
        return {"configured": False, "inbound_synced": inbound_synced, "sent": 0, "skipped": 0, "failed": 0}

    auto_on = str(env.get("WHATSAPP_AUTO_PROSPECTING", "")).lower() in ("1", "true", "yes", "on")
    tmpl = env.get("WHATSAPP_TEMPLATE_NAME", "").strip()
    tlang = env.get("WHATSAPP_TEMPLATE_LANG", "pt_BR").strip() or "pt_BR"
    waba_id = env.get("WHATSAPP_WABA_ID", "").strip()
    if (not auto_on and not ignore_auto_flag) or not tmpl:
        return {
            "configured": True,
            "auto_prospecting": auto_on,
            "template_configured": bool(tmpl),
            "template_name": tmpl,
            "inbound_synced": inbound_synced,
            "sent": 0,
            "skipped": 0,
            "failed": 0,
        }

    tpl_status, rejected_reason, tpl_id = _check_meta_template_status(tok, waba_id, tmpl)
    if waba_id and tpl_status != "APPROVED":
        return {
            "configured": True,
            "auto_prospecting": auto_on,
            "template_configured": True,
            "template_name": tmpl,
            "template_id": tpl_id,
            "template_status": tpl_status,
            "waiting_approval": tpl_status in ("PENDING", "IN_APPEAL"),
            "rejected_reason": rejected_reason,
            "inbound_synced": inbound_synced,
            "sent": 0,
            "skipped": 0,
            "failed": 0,
        }

    try:
        daily_cap = max(1, min(200, int(env.get("WHATSAPP_DAILY_CAP") or "20")))
    except ValueError:
        daily_cap = 20

    sent_file = wa_dir / "sent_log.json"
    sent_log: dict[str, Any] = {}
    if sent_file.is_file():
        try:
            d = json.loads(sent_file.read_text(encoding="utf-8"))
            if isinstance(d, dict):
                sent_log = d
        except Exception:
            pass

    today_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    sent_today = sum(1 for v in sent_log.values() if isinstance(v, dict) and str(v.get("at") or "").startswith(today_utc))
    remaining = max(0, daily_cap - sent_today)
    effective_limit = remaining if max_batch is None else min(remaining, max(1, min(20, int(max_batch))))

    leads_file = Path(os.environ.get("GAIA_TAX_WA_LEADS_FILE", str(WA_LEADS_FILE)))
    leads: list[dict[str, Any]] = []
    if leads_file.is_file():
        try:
            leads = json.loads(leads_file.read_text(encoding="utf-8")).get("leads") or []
        except Exception:
            leads = []

    wa_sent = 0
    wa_skipped = 0
    wa_failed = 0
    last_error = ""
    for ld in leads:
        if wa_sent >= effective_limit:
            break
        if max_elapsed_sec is not None and (time.monotonic() - started) >= max_elapsed_sec:
            break
        m = WA_PHONE_RE.search(str(ld.get("wa_click_url") or ""))
        if not m:
            continue
        digits = m.group(1)
        if not digits.startswith("55") and len(digits) in (10, 11):
            digits = "55" + digits
        ph_hash = hashlib.sha256(digits.encode("utf-8")).hexdigest()
        if digits in optouts or ph_hash in sent_log:
            wa_skipped += 1
            continue
        payload = {
            "messaging_product": "whatsapp",
            "to": digits,
            "type": "template",
            "template": {"name": tmpl, "language": {"code": tlang}},
        }
        req = urllib.request.Request(
            f"https://graph.facebook.com/v21.0/{urllib.parse.quote(pid, safe='')}/messages",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                rjson = json.load(resp)
            mid = ((rjson.get("messages") or [{}])[0] or {}).get("id") or ""
            sent_log[ph_hash] = {"at": datetime.now(timezone.utc).isoformat(), "uf": ld.get("uf") or "", "message_id": mid}
            wa_sent += 1
        except urllib.error.HTTPError as he:
            wa_failed += 1
            raw_err = he.read(512).decode("utf-8", errors="replace").replace(tok, "[REDACTED]")
            err_s = sanitize_log_text(f"HTTP_{he.code}:{raw_err}")[:200]
            last_error = err_s
            with system_tx() as conn:
                conn.execute(
                    """
                    INSERT INTO gaia_tax.audit_log(action, target_type, target_id, details_json, is_test_isolation)
                    VALUES ('tax.outreach.whatsapp_error', 'whatsapp_leads', %s, %s::jsonb, false)
                    """,
                    (ph_hash[:24], json.dumps({"error": err_s})),
                )
        except Exception as exc:
            wa_failed += 1
            err_s = sanitize_log_text(str(exc).replace(tok, "[REDACTED]"))[:160]
            last_error = err_s
            with system_tx() as conn:
                conn.execute(
                    """
                    INSERT INTO gaia_tax.audit_log(action, target_type, target_id, details_json, is_test_isolation)
                    VALUES ('tax.outreach.whatsapp_error', 'whatsapp_leads', %s, %s::jsonb, false)
                    """,
                    (ph_hash[:24], json.dumps({"error": err_s})),
                )

    if wa_sent > 0:
        _write_json_atomic(sent_file, sent_log)

    return {
        "configured": True,
        "auto_prospecting": auto_on,
        "template_configured": True,
        "template_name": tmpl,
        "template_id": tpl_id,
        "template_status": tpl_status,
        "daily_cap": daily_cap,
        "sent_today_before": sent_today,
        "sent_today_after": sent_today + wa_sent,
        "remaining_daily_cap": max(0, daily_cap - (sent_today + wa_sent)),
        "leads_ready": len(leads),
        "inbound_synced": inbound_synced,
        "sent": wa_sent,
        "skipped": wa_skipped,
        "failed": wa_failed,
        "last_error": last_error,
    }


def send_whatsapp_template_single(to_phone: str) -> dict[str, Any]:
    """Envia 1 template aprovado da Meta para um numero especifico informado pelo administrador."""
    digits = re.sub(r"\D+", "", str(to_phone or ""))
    if not digits.startswith("55") and len(digits) in (10, 11):
        digits = "55" + digits
    if not (10 <= len(digits) <= 15):
        raise ValueError("INVALID_WHATSAPP_PHONE")

    env = _read_wa_env()
    tok = env.get("WHATSAPP_ACCESS_TOKEN", "").strip()
    pid = env.get("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    tmpl = env.get("WHATSAPP_TEMPLATE_NAME", "").strip()
    tlang = env.get("WHATSAPP_TEMPLATE_LANG", "pt_BR").strip() or "pt_BR"
    waba_id = env.get("WHATSAPP_WABA_ID", "").strip()
    if not tok or not pid or not tmpl:
        return {"ok": False, "error": "MISSING_WHATSAPP_CREDENTIALS_OR_TEMPLATE"}

    tpl_status, rejected_reason, tpl_id = _check_meta_template_status(tok, waba_id, tmpl)
    if waba_id and tpl_status != "APPROVED":
        return {
            "ok": False,
            "error": "TEMPLATE_NOT_APPROVED",
            "template_name": tmpl,
            "template_id": tpl_id,
            "template_status": tpl_status,
            "rejected_reason": rejected_reason,
            "waiting_approval": tpl_status in ("PENDING", "IN_APPEAL"),
        }

    masked = f"{digits[:4]}***{digits[-4:]}"
    payload = {
        "messaging_product": "whatsapp",
        "to": digits,
        "type": "template",
        "template": {"name": tmpl, "language": {"code": tlang}},
    }
    req = urllib.request.Request(
        f"https://graph.facebook.com/v21.0/{urllib.parse.quote(pid, safe='')}/messages",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            rjson = json.load(resp)
        mid = ((rjson.get("messages") or [{}])[0] or {}).get("id") or ""
        return {
            "ok": True,
            "message_id": mid,
            "to_masked": masked,
            "template_name": tmpl,
            "template_status": tpl_status,
        }
    except urllib.error.HTTPError as he:
        raw_err = he.read(512).decode("utf-8", errors="replace").replace(tok, "[REDACTED]")
        return {
            "ok": False,
            "error": sanitize_log_text(f"META_HTTP_{he.code}:{raw_err}")[:220],
            "to_masked": masked,
            "template_name": tmpl,
            "template_status": tpl_status,
        }
    except Exception as exc:
        return {
            "ok": False,
            "error": sanitize_log_text(str(exc).replace(tok, "[REDACTED]"))[:200],
            "to_masked": masked,
            "template_name": tmpl,
            "template_status": tpl_status,
        }


def run_outreach_cycle() -> dict[str, Any]:
    fl = load_flags()
    if not (fl.is_enabled("TAX_PROSPECTING") and fl.is_enabled("TAX_OUTREACH")):
        return {"status": "skipped_flags_disabled", "sent": 0}

    daily_cap = max(1, min(150, int(os.environ.get("TAX_OUTREACH_DAILY_CAP", "25"))))
    token = _load_gmail_access_token()
    optouts_synced = _sync_gmail_optouts(token)

    with system_tx(read_only=True) as conn:
        sent_today = int(conn.execute(
            """
            SELECT count(*)::int AS cnt
            FROM gaia_tax.outreach_drafts
            WHERE is_test_isolation IS FALSE
              AND external_sends = 1
              AND dispatched_at >= date_trunc('day', now() AT TIME ZONE 'UTC')
            """
        ).fetchone()["cnt"])

    remaining = max(0, daily_cap - sent_today)
    if remaining <= 0:
        out = {"status": "daily_cap_reached", "sent_today": sent_today, "daily_cap": daily_cap, "sent": 0}
        STATUS_FILE.write_text(json.dumps(out, indent=2), encoding="utf-8")
        return out

    with system_tx(read_only=True) as conn:
        candidates = conn.execute(
            """
            SELECT d.id, d.lead_id, d.sku, d.subject, d.body, d.html_body,
                   d.contact_email_hash, d.target_email, l.opt_out, l.uf
            FROM gaia_tax.outreach_drafts d
            JOIN gaia_tax.prospecting_leads l ON l.id = d.lead_id
            WHERE d.is_test_isolation IS FALSE
              AND d.authorizer_state = 'approved_for_authorized_channel'
              AND d.guardian_passed IS TRUE
              AND d.quality_passed IS TRUE
              AND d.dispatch_status = 'pending'
              AND d.external_sends = 0
              AND d.target_email IS NOT NULL
              AND l.opt_out IS FALSE
            ORDER BY l.fit_score DESC, d.created_at ASC
            LIMIT %s
            """,
            (min(8, remaining),),
        ).fetchall()

    sent_count = 0
    skipped_count = 0
    failed_count = 0

    for row in candidates:
        did = str(row["id"])
        em = str(row["target_email"] or "").strip().lower()
        eh = row["contact_email_hash"] or (email_sha256(em) if em else "")
        if not em or not eh:
            continue

        with system_tx(read_only=True) as conn:
            sup = bool(conn.execute("SELECT gaia_tax.is_email_suppressed(%s) AS sup", (eh,)).fetchone()["sup"])
        if sup or _already_in_outreach_ai(eh):
            with system_tx() as conn:
                conn.execute(
                    "UPDATE gaia_tax.outreach_drafts SET dispatch_status='skipped_duplicate', target_email=NULL WHERE id=%s AND external_sends=0",
                    (did,),
                )
            skipped_count += 1
            continue

        # Reserva atomica antes de disparar no Gmail (idempotencia contra duplo disparo)
        with system_tx() as conn:
            reserved = conn.execute(
                """
                UPDATE gaia_tax.outreach_drafts
                SET dispatch_status = 'reserved'
                WHERE id = %s AND dispatch_status = 'pending' AND external_sends = 0
                RETURNING id
                """,
                (did,),
            ).fetchone()
        if not reserved:
            continue

        try:
            gmail_id = _send_gmail_message(
                token,
                to_addr=em,
                subject=row["subject"],
                text_body=row["body"],
                html_body=row["html_body"],
            )
            with system_tx() as conn:
                conn.execute(
                    """
                    UPDATE gaia_tax.outreach_drafts
                    SET external_sends = 1, dispatch_status = 'sent', dispatched_at = now(), gmail_message_id = %s
                    WHERE id = %s
                    """,
                    (gmail_id, did),
                )
                conn.execute(
                    """
                    INSERT INTO gaia_tax.audit_log(action, target_type, target_id, details_json, is_test_isolation)
                    VALUES ('tax.outreach.sent_gmail', 'outreach_drafts', %s, %s::jsonb, false)
                    """,
                    (did, json.dumps({"uf": row["uf"], "sku": row["sku"], "gmail_id": gmail_id})),
                )
            sent_count += 1
        except Exception as exc:
            failed_count += 1
            with system_tx() as conn:
                conn.execute(
                    """
                    UPDATE gaia_tax.outreach_drafts
                    SET dispatch_status = 'failed', last_dispatch_error = %s
                    WHERE id = %s AND external_sends = 0
                    """,
                    (sanitize_log_text(exc)[:220], did),
                )

    try:
        wa_summary = run_whatsapp_automation()
    except Exception as exc:
        wa_summary = {"error": sanitize_log_text(exc)[:180]}

    out = {
        "status": "ok",
        "at": datetime.now(timezone.utc).isoformat(),
        "optouts_synced": optouts_synced,
        "sent_today_before": sent_today,
        "daily_cap": daily_cap,
        "candidates": len(candidates),
        "sent": sent_count,
        "skipped": skipped_count,
        "failed": failed_count,
        "whatsapp": wa_summary,
    }
    try:
        STATUS_FILE.parent.mkdir(parents=True, exist_ok=True)
        STATUS_FILE.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass
    return out


if __name__ == "__main__":
    print(json.dumps(run_outreach_cycle(), ensure_ascii=False))
    sys.exit(0)
