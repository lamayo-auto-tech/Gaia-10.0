#!/usr/bin/env python3
"""GAIA Closed-Arithmetic Prospection & Marketing Batch Report.
Strictly separates:
  - Channel A: Gmail Prospection (usaesuporte@gmail.com / /opt/gaia-outreach-ai/)
  - Channel B: Mautic 5 + Azure Email (mail.lamayoai.com / /opt/gaia-marketing/)
Never sums the two channels without explicit separation. Never exposes PII or secrets.
"""
from __future__ import annotations

import json
import sqlite3
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path

OUTREACH_DB = Path("/var/lib/gaia-outreach-ai/outreach_ai.sqlite3")
SES_DB = Path("/var/lib/gaia-ses-bridge/ses_state.sqlite3")


def _psql(sql: str, db: str = "gaia_nemisis") -> str:
    r = subprocess.run(
        ["/usr/sbin/runuser", "-u", "postgres", "--", "/usr/bin/psql", "-XqAt", "-d", db],
        input=sql, text=True, capture_output=True, timeout=20,
    )
    return r.stdout.strip()


def _mariadb(sql: str) -> str:
    r = subprocess.run(
        ["mysql", "-N", "-B", "gaia_mautic", "-e", sql],
        text=True, capture_output=True, timeout=20,
    )
    return r.stdout.strip()


def generate_report() -> dict:
    now = int(time.time())
    since_24h = now - 86400

    # --- Channel A: Gmail Prospection (nemisis_lab.private_opportunities + outreach_ai.sqlite3) ---
    opp_status_raw = _psql("""
        SELECT coalesce(json_object_agg(status, cnt), '{}')
        FROM (SELECT status, count(*)::int AS cnt FROM nemisis_lab.private_opportunities WHERE is_test_isolation = false GROUP BY status) s;
    """)
    opp_by_status = json.loads(opp_status_raw or "{}")
    captured_total = sum(opp_by_status.values())

    test_opps = int(_psql("SELECT count(*)::int FROM nemisis_lab.private_opportunities WHERE lower(coalesce(contact_email,'')) ~ '(@example\\.|\\.test$|^e2e\\.)';") or "0")
    test_custs = int(_psql("SELECT count(*)::int FROM nemisis_lab.customers WHERE lower(coalesce(email,'')) ~ '(@example\\.|\\.test$|^e2e\\.)';") or "0")
    real_customers = int(_psql("SELECT count(*)::int FROM nemisis_lab.customers WHERE lower(coalesce(email,'')) !~ '(@example\\.|\\.test$|^e2e\\.)';") or "0")
    paying_orders = int(_psql("SELECT count(*)::int FROM nemisis_lab.orders WHERE status IN ('paid','active','approved','delivered','completed');") or "0")

    b2b_total_pt = b2b_total_en = b2b_24h_pt = b2b_24h_en = 0
    held_unknown_lang = int(opp_by_status.get("held_unknown_lang", 0))
    replies_total = replies_24h = 0
    suppressions_list = []
    blocked_550 = bounce_perm = 0
    batches_24h = []

    if OUTREACH_DB.is_file():
        c = sqlite3.connect(f"file:{OUTREACH_DB}?mode=ro", uri=True, timeout=10)
        try:
            for lg, cnt in c.execute("SELECT lang, count(*) FROM b2b_outreach_sent GROUP BY lang").fetchall():
                if lg == "pt":
                    b2b_total_pt = cnt
                elif lg == "en":
                    b2b_total_en = cnt
            for lg, cnt in c.execute("SELECT lang, count(*) FROM b2b_outreach_sent WHERE sent_at >= ? GROUP BY lang", (since_24h,)).fetchall():
                if lg == "pt":
                    b2b_24h_pt = cnt
                elif lg == "en":
                    b2b_24h_en = cnt
            # Group 24h sends into 15-minute windows
            for win, lg, cnt in c.execute(
                "SELECT strftime('%Y-%m-%d %H:%M UTC', (sent_at/900)*900, 'unixepoch') AS win, lang, count(*) "
                "FROM b2b_outreach_sent WHERE sent_at >= ? GROUP BY win, lang ORDER BY win ASC",
                (since_24h,),
            ).fetchall():
                batches_24h.append({"window": win, "lang": lg, "sent": cnt})
            replies_total = c.execute("SELECT count(*) FROM ai_replies").fetchone()[0]
            replies_24h = c.execute("SELECT count(*) FROM ai_replies WHERE sent_at >= ?", (since_24h,)).fetchone()[0]
            if c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='outreach_suppressions'").fetchone():
                for row in c.execute(
                    "SELECT email_masked, domain, reason, smtp_code, source, created_iso, substr(email_sha256,1,16) "
                    "FROM outreach_suppressions ORDER BY created_at DESC LIMIT 50"
                ).fetchall():
                    suppressions_list.append({
                        "email_masked": row[0], "domain": row[1], "reason": row[2],
                        "smtp_code": row[3], "source": row[4], "created_iso": row[5], "sha256_prefix": row[6],
                    })
                    if "550" in str(row[3] or ""):
                        blocked_550 += 1
                    if "bounce" in str(row[2] or "").lower() or "550" in str(row[3] or "") or "rejected" in str(row[2] or "").lower():
                        bounce_perm += 1
        finally:
            c.close()

    sent_total = b2b_total_pt + b2b_total_en
    sent_24h = b2b_24h_pt + b2b_24h_en
    delivered_no_known_bounce_total = max(0, sent_total - bounce_perm)
    delivered_no_known_bounce_24h = max(0, sent_24h - blocked_550)

    # --- Channel B: Mautic 5 + Azure Email (mail.lamayoai.com / gaia_marketing) ---
    gm_supp = int(_psql("SELECT count(*)::int FROM gaia_marketing.suppression;") or "0")
    gm_log_raw = _psql("""
        SELECT coalesce(json_object_agg(status, cnt), '{}')
        FROM (SELECT status, count(*)::int AS cnt FROM gaia_marketing.send_log GROUP BY status) s;
    """)
    gm_send_log = json.loads(gm_log_raw or "{}")
    mautic_segs = {}
    try:
        out_m = _mariadb(
            "SELECT l.alias, COUNT(ll.lead_id) FROM lead_lists l "
            "LEFT JOIN lead_lists_leads ll ON ll.leadlist_id = l.id AND ll.manually_removed = 0 "
            "GROUP BY l.alias ORDER BY l.alias;"
        )
        for ln in out_m.splitlines():
            parts = ln.split("\t")
            if len(parts) == 2:
                mautic_segs[parts[0]] = int(parts[1])
    except Exception:
        pass
    mautic_sent = mautic_failed = mautic_read = 0
    try:
        ms = _mariadb("SELECT COUNT(*), SUM(is_failed), SUM(is_read) FROM email_stats;")
        p = ms.split("\t")
        if len(p) >= 3:
            mautic_sent = int(p[0] or 0)
            mautic_failed = int(p[1] or 0)
            mautic_read = int(p[2] or 0)
    except Exception:
        pass

    return {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "note_separation": "Channel A (Gmail usaesuporte@gmail.com) and Channel B (Mautic 5 + Azure Email mail.lamayoai.com) are reported strictly separately.",
        "channel_a_gmail_prospection": {
            "captured_total_non_test": captured_total,
            "opportunities_by_status": opp_by_status,
            "classified_sent_pt_total": b2b_total_pt,
            "classified_sent_en_total": b2b_total_en,
            "held_unknown_lang": held_unknown_lang,
            "sent_total": sent_total,
            "sent_24h": sent_24h,
            "sent_24h_pt": b2b_24h_pt,
            "sent_24h_en": b2b_24h_en,
            "batches_24h": batches_24h,
            "delivered_without_known_bounce_total": delivered_no_known_bounce_total,
            "delivered_without_known_bounce_24h": delivered_no_known_bounce_24h,
            "blocked_550": blocked_550,
            "permanent_bounces": bounce_perm,
            "suppressed_outreach_count": len(suppressions_list),
            "suppressions_detail": suppressions_list,
            "replies_total": replies_total,
            "replies_24h": replies_24h,
            "crm_real_customers": real_customers,
            "paying_orders_total": paying_orders,
            "synthetic_test_records_remaining": {"private_opportunities": test_opps, "customers": test_custs},
            "arithmetic_check_total": f"sent_total({sent_total}) = pt({b2b_total_pt}) + en({b2b_total_en}); delivered_no_bounce({delivered_no_known_bounce_total}) + perm_bounces({bounce_perm}) = {delivered_no_known_bounce_total + bounce_perm}",
        },
        "channel_b_mautic_azure_email": {
            "sender_domain": "mail.lamayoai.com",
            "segments": mautic_segs,
            "segments_total_members": sum(mautic_segs.values()),
            "mautic_email_stats_sent": mautic_sent,
            "mautic_email_stats_failed": mautic_failed,
            "mautic_email_stats_read": mautic_read,
            "acs_bridge_send_log_by_status": gm_send_log,
            "global_suppression_hashes": gm_supp,
        },
    }


if __name__ == "__main__":
    print(json.dumps(generate_report(), indent=2, ensure_ascii=False))
