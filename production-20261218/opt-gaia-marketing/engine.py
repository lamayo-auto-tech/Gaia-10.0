#!/usr/bin/env python3
"""GAIA Marketing Expansion Engine (Azure Email + Mautic + Multi-Arm Prospecting).

Replaces the old Google Cloud / usaesuporte@gmail.com 60/day ceiling as operational backbone
without modifying payments, domains, or breaking legacy gaia-tax-outreach.
No secrets are ever logged, printed, or stored in source code.
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

STATUS_OUT = Path("/var/lib/gaia-marketing/status.json")
TAX_PROSPECT_STATUS = Path("/var/lib/gaia-tax/prospecting_status.json")
TAX_OUTREACH_STATUS = Path("/var/lib/gaia-tax/outreach_status.json")
SMTP_ENV_FILE = Path("/etc/gaia-mautic/smtp.env")
MAUTIC_API_ENV = Path("/etc/gaia-mautic/api.env")
DB_NAME = "gaia_nemisis"

MOTHER_SEGMENTS = [
    ("gaia-tax-pt", "pt-BR", "gaia_tax"),
    ("pandora-one-pt", "pt-BR", "pandora_one"),
    ("pandora-one-en", "en", "pandora_one"),
    ("gaia-nemesis-pt", "pt-BR", "gaia_nemesis"),
    ("gaia-nemesis-en", "en", "gaia_nemesis"),
]


def _psql(sql: str) -> str:
    cmd = ["su", "-", "postgres", "-c", f"psql -d {DB_NAME} -t -A -v ON_ERROR_STOP=1"]
    res = subprocess.run(cmd, input=sql, text=True, capture_output=True, timeout=60)
    if res.returncode != 0:
        raise RuntimeError(f"psql failed: {res.stderr.strip()[:240]}")
    return res.stdout.strip()


def _load_json(p: Path) -> dict[str, Any]:
    if not p.exists():
        return {}
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _load_env_keys(p: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not p.exists():
        return out
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def sync_suppression_from_tax() -> int:
    sql = """
    INSERT INTO gaia_marketing.suppression (email_hash, reason, source)
    SELECT DISTINCT md5(lower(trim(contact_email_hash))) || '_tax', 'legacy_opt_out', 'gaia_tax.prospecting_leads'
    FROM gaia_tax.prospecting_leads
    WHERE opt_out IS TRUE AND contact_email_hash IS NOT NULL
    ON CONFLICT (email_hash) DO NOTHING;
    SELECT count(*) FROM gaia_marketing.suppression;
    """
    raw = _psql(sql)
    for line in reversed(raw.splitlines()):
        if line.isdigit():
            return int(line)
    return 0


def sync_suppression_sha_exact() -> int:
    sql = """
    INSERT INTO gaia_marketing.suppression (email_hash, reason, source)
    SELECT DISTINCT lower(trim(contact_email_hash)), 'legacy_opt_out', 'gaia_tax.prospecting_leads'
    FROM gaia_tax.prospecting_leads
    WHERE opt_out IS TRUE AND contact_email_hash IS NOT NULL AND length(trim(contact_email_hash)) >= 16
    ON CONFLICT (email_hash) DO NOTHING;
    SELECT count(*) FROM gaia_marketing.suppression;
    """
    raw = _psql(sql)
    for line in reversed(raw.splitlines()):
        if line.isdigit():
            return int(line)
    return 0


def sync_active_tax_leads() -> int:
    sql = """
    INSERT INTO gaia_marketing.leads (
      email_hash, organization, uf, locale, country, arm, source_channel, consent_basis, quality_score, email_status
    )
    SELECT
      lower(trim(l.contact_email_hash)),
      left(coalesce(l.organization_name, ''), 160),
      coalesce(l.uf, ''),
      'pt-BR',
      'BR',
      'gaia_tax',
      coalesce(l.source_channel, 'osm_27uf'),
      'public_b2b_legitimate_interest',
      least(100, greatest(0, coalesce(l.fit_score, 50))),
      CASE WHEN l.contact_email_hash IS NOT NULL AND length(trim(l.contact_email_hash)) >= 16 THEN 'qualified' ELSE 'needs_email' END
    FROM gaia_tax.prospecting_leads l
    LEFT JOIN gaia_marketing.suppression s ON s.email_hash = lower(trim(l.contact_email_hash))
    WHERE l.opt_out IS FALSE
      AND s.email_hash IS NULL
      AND l.contact_email_hash IS NOT NULL
      AND length(trim(l.contact_email_hash)) >= 16
    ON CONFLICT (email_hash, arm) DO UPDATE SET
      quality_score = GREATEST(gaia_marketing.leads.quality_score, EXCLUDED.quality_score),
      updated_at = now();
    SELECT count(*) FROM gaia_marketing.leads;
    """
    try:
        raw = _psql(sql)
        for line in reversed(raw.splitlines()):
            if line.isdigit():
                return int(line)
    except Exception:
        # Fallback if column names differ slightly
        return int(_psql("SELECT count(*) FROM gaia_marketing.leads;") or "0")
    return 0


def compute_bottleneck(tax_p: dict[str, Any], tax_o: dict[str, Any], azure_ready: bool, mautic_ready: bool, active_leads: int, drafts_created: int) -> tuple[str, str]:
    if not azure_ready:
        return "erro_integracao", "Azure Email SMTP/ACS ainda sem credencial ou verificação de domínio vinculada."
    if not mautic_ready:
        return "motor_desligado", "Mautic isolado ainda aguardando finalização de instalação/API."
    if int(tax_o.get("daily_cap") or 0) <= 150 and int(tax_o.get("sent_today_before") or 0) >= int(tax_o.get("daily_cap") or 60):
        return "teto_legado_google", "Fluxo legado limitado ao cap antigo de Gmail/Google Cloud."
    src = tax_p.get("source_counts") or {}
    zeros = [k for k, v in src.items() if int(v or 0) == 0]
    if active_leads == 0:
        return "falta_base_consentimento", "Nenhum lead qualificado fora da supressão disponível para a fila."
    if drafts_created == 0 and int(tax_o.get("candidates") or 0) == 0:
        return "zero_drafts_aprovados", f"Leads captados ({tax_p.get('stored_count', 0)}), porém drafts_created=0 e fontes zeradas: {', '.join(zeros) or 'nenhuma'}."
    if zeros:
        return "fonte_fraca", f"Fontes com 0 registros no último ciclo: {', '.join(zeros)}."
    return "nenhum", "Operação fluindo dentro dos limites Azure+Mautic."


def collect_metrics() -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    tax_p = _load_json(TAX_PROSPECT_STATUS)
    tax_o = _load_json(TAX_OUTREACH_STATUS)

    smtp_keys = _load_env_keys(SMTP_ENV_FILE)
    azure_ready = bool(smtp_keys.get("AZURE_COMM_ENDPOINT") or smtp_keys.get("SMTP_USER") or smtp_keys.get("ACS_CONNECTION_STRING"))
    mautic_ready = Path("/opt/gaia-mautic/app/autoload.php").exists() or Path("/opt/gaia-mautic/web/config/local.php").exists()

    suppression_count = 0
    try:
        suppression_count = sync_suppression_sha_exact()
    except Exception:
        suppression_count = int(_psql("SELECT count(*) FROM gaia_marketing.suppression;") or "0")

    lead_stats_raw = _psql("""
      SELECT coalesce(json_agg(t), '[]'::json) FROM (
        SELECT arm, locale, email_status, count(*)::int AS cnt
        FROM gaia_marketing.leads
        GROUP BY 1,2,3
      ) t;
    """)
    lead_stats = json.loads(lead_stats_raw or "[]")

    targets_raw = _psql("""
      SELECT coalesce(json_agg(t), '[]'::json) FROM (
        SELECT locale, arm, target_captured, target_qualified, target_mautic_synced, target_emails_sent, enabled
        FROM gaia_marketing.daily_targets
        ORDER BY arm, locale
      ) t;
    """)
    targets = json.loads(targets_raw or "[]")

    limits_raw = _psql("""
      SELECT row_to_json(t) FROM gaia_marketing.azure_email_limits t WHERE id = 1;
    """)
    limits = json.loads(limits_raw or "{}")

    sent_hour = int(_psql("SELECT count(*) FROM gaia_marketing.send_log WHERE created_at >= now() - interval '1 hour';") or "0")
    sent_min = int(_psql("SELECT count(*) FROM gaia_marketing.send_log WHERE created_at >= now() - interval '1 minute';") or "0")
    sent_today = int(_psql("SELECT count(*) FROM gaia_marketing.send_log WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC');") or "0")

    tax_db_raw = _psql("""
      SELECT row_to_json(t) FROM (
        SELECT count(*)::int AS total,
               count(*) FILTER (WHERE opt_out)::int AS opt_out,
               count(*) FILTER (WHERE NOT opt_out)::int AS active,
               count(DISTINCT uf)::int AS ufs
        FROM gaia_tax.prospecting_leads
      ) t;
    """)
    tax_db = json.loads(tax_db_raw or "{}")

    drafts_created = int(tax_p.get("drafts_created") or 0)
    b_code, b_detail = compute_bottleneck(tax_p, tax_o, azure_ready, mautic_ready, int(tax_db.get("active") or 0), drafts_created)

    azure_hr_limit = int(limits.get("azure_limit_per_hour") or 100)
    azure_min_limit = int(limits.get("azure_limit_per_min") or 30)
    hr_util_pct = round((sent_hour / max(1, azure_hr_limit)) * 100, 1)

    report = {
        "updated_at": now,
        "provider": "azure_communication_services",
        "domain": "mail.lamayoai.com",
        "smtp_host": "smtp.azurecomm.net:587",
        "azure_credentials_configured": azure_ready,
        "mautic_installed": mautic_ready,
        "legacy_gmail_cap": int(tax_o.get("daily_cap") or 60),
        "new_azure_limits": {
            "azure_per_min": azure_min_limit,
            "azure_per_hour": azure_hr_limit,
            "safe_throttle_per_min": int(limits.get("throttle_per_min") or 25),
            "safe_throttle_per_hour": int(limits.get("throttle_per_hour") or 80),
            "daily_cap": int(limits.get("daily_cap") or 400),
            "sent_last_min": sent_min,
            "sent_last_hour": sent_hour,
            "sent_today": sent_today,
            "hour_utilization_pct": hr_util_pct,
            "quota_upgrade_recommended": hr_util_pct >= int(limits.get("quota_upgrade_threshold_pct") or 80),
        },
        "tax_prospecting_db": tax_db,
        "tax_last_cycle": {
            "at": tax_p.get("at"),
            "uf_batch": tax_p.get("uf_batch") or [],
            "stored_count": int(tax_p.get("stored_count") or 0),
            "drafts_created": drafts_created,
            "drafts_approved": int(tax_p.get("drafts_approved") or 0),
            "source_counts": tax_p.get("source_counts") or {},
        },
        "tax_legacy_outreach": {
            "at": tax_o.get("at"),
            "daily_cap": int(tax_o.get("daily_cap") or 0),
            "candidates": int(tax_o.get("candidates") or 0),
            "sent_today_before": int(tax_o.get("sent_today_before") or 0),
            "sent": int(tax_o.get("sent") or 0),
        },
        "suppression_total": suppression_count,
        "mother_segments": [{"segment": s, "locale": l, "arm": a} for s, l, a in MOTHER_SEGMENTS],
        "lead_stats": lead_stats,
        "daily_targets": targets,
        "bottleneck": {"code": b_code, "detail": b_detail},
    }

    STATUS_OUT.parent.mkdir(parents=True, exist_ok=True)
    STATUS_OUT.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    # Persist daily report snapshot per arm × locale
    for t in targets:
        loc = t["locale"]
        arm = t["arm"]
        cap = int(tax_p.get("stored_count") or 0) if arm == "gaia_tax" else 0
        tc = int(t["target_captured"])
        ts = int(t["target_emails_sent"])
        b_d_esc = b_detail.replace("'", "''")
        _psql(f"""
          INSERT INTO gaia_marketing.daily_reports (report_date, locale, arm, captured, target_captured, target_sent, bottleneck_code, bottleneck_detail)
          VALUES (current_date, '{loc}', '{arm}', {cap}, {tc}, {ts}, '{b_code}', '{b_d_esc}')
          ON CONFLICT (report_date, locale, arm) DO UPDATE SET
            captured = EXCLUDED.captured,
            target_captured = EXCLUDED.target_captured,
            target_sent = EXCLUDED.target_sent,
            bottleneck_code = EXCLUDED.bottleneck_code,
            bottleneck_detail = EXCLUDED.bottleneck_detail,
            created_at = now();
        """)
    return report


def main() -> None:
    report = collect_metrics()
    print(json.dumps({
        "status": "ok",
        "updated_at": report["updated_at"],
        "suppression_total": report["suppression_total"],
        "azure_ready": report["azure_credentials_configured"],
        "mautic_installed": report["mautic_installed"],
        "bottleneck": report["bottleneck"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
