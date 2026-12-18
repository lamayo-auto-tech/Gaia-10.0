"""Daemon autonomo de descoberta e qualificacao nacional GAIA TAX (27 UFs) + geracao de rascunhos personalizados."""
import json
import sys
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from tax.domain.db import system_tx
from tax.domain.flags import load_flags
from tax.prospecting.outreach import build_outreach_draft
from tax.prospecting.sources import STATE_DIR, run_multi_source_discovery

WHATSAPP_LEADS_FILE = STATE_DIR / "whatsapp_tax_leads.json"
STATUS_FILE = STATE_DIR / "prospecting_status.json"


def _build_wa_click_url(raw_wa_url: str, lead: dict[str, Any]) -> str:
    msg = (
        f"Olá equipe da {lead['entity_name']}! Aqui é da GAIA NEMISIS. "
        f"Criamos o GAIA TAX (CBS/IBS/IS e auditoria automática de XML NF-e 55 para contabilidade e tributário em {lead['uf']}). "
        f"Veja em https://gaia.lamayoai.com/tax/planos — se preferir não receber mensagens, responda 'parar'."
    )
    q = urllib.parse.quote(msg)
    if "wa.me/" in raw_wa_url:
        base = raw_wa_url.split("?")[0]
        return f"{base}?text={q}"
    return raw_wa_url


def run_prospecting_cycle() -> dict[str, Any]:
    fl = load_flags()
    if not fl.is_enabled("TAX_PROSPECTING"):
        return {"status": "skipped_tax_prospecting_disabled"}

    res = run_multi_source_discovery()
    tax_outreach_on = fl.is_enabled("TAX_OUTREACH")
    tax_sales_on = fl.is_enabled("TAX_SALES")

    drafts_created = 0
    drafts_approved = 0
    wa_leads: list[dict[str, Any]] = []

    for ld in res["stored_leads"]:
        if ld.get("opt_out"):
            continue
        if ld.get("contact_whatsapp_url"):
            wa_leads.append({
                "uf": ld["uf"],
                "organization": ld["entity_name"],
                "site": ld.get("website") or "",
                "sku": ld["recommended_sku"],
                "wa_click_url": _build_wa_click_url(ld["contact_whatsapp_url"], ld),
            })

        target_em = ld.get("validated_contact_email")
        if not target_em:
            continue
        # Evita gerar varios drafts para o mesmo lead
        with system_tx(read_only=True) as conn:
            has_draft = conn.execute(
                "SELECT 1 FROM gaia_tax.outreach_drafts WHERE lead_id = %s LIMIT 1",
                (ld["id"],),
            ).fetchone()
        if has_draft:
            continue

        try:
            dr = build_outreach_draft(
                lead_id=str(ld["id"]),
                tax_prospecting_enabled=True,
                tax_outreach_enabled=tax_outreach_on,
                tax_sales_enabled=tax_sales_on,
                target_email=target_em,
                use_llm=(drafts_created < 10),
                is_test=False,
            )
            drafts_created += 1
            if dr["authorizer_state"] == "approved_for_authorized_channel":
                drafts_approved += 1
        except Exception:
            continue

    # Atualiza top leads WhatsApp B2B direto do banco + ciclo atual
    try:
        with system_tx(read_only=True) as conn:
            db_wa = conn.execute(
                """
                SELECT uf, entity_name, website, recommended_sku, contact_whatsapp_url
                FROM gaia_tax.prospecting_leads
                WHERE is_test_isolation IS FALSE AND opt_out IS FALSE AND contact_whatsapp_url IS NOT NULL
                ORDER BY fit_score DESC, updated_at DESC
                LIMIT 100
                """
            ).fetchall()
        merged_wa = [
            {
                "uf": r["uf"],
                "organization": r["entity_name"],
                "site": r.get("website") or "",
                "sku": r["recommended_sku"],
                "wa_click_url": _build_wa_click_url(r["contact_whatsapp_url"], r),
            }
            for r in db_wa
        ]
        STATE_DIR.mkdir(parents=True, exist_ok=True)
        WHATSAPP_LEADS_FILE.write_text(
            json.dumps({"updated_at": datetime.now(timezone.utc).isoformat(), "leads": merged_wa}, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    except Exception:
        pass

    summary = {
        "status": "ok",
        "at": datetime.now(timezone.utc).isoformat(),
        "uf_batch": res["uf_batch"],
        "news_items": res["news_items"],
        "source_counts": res["source_counts"],
        "stored_count": res["stored_count"],
        "drafts_created": drafts_created,
        "drafts_approved": drafts_approved,
        "whatsapp_leads_this_cycle": len(wa_leads),
    }
    try:
        STATE_DIR.mkdir(parents=True, exist_ok=True)
        STATUS_FILE.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass
    return summary


if __name__ == "__main__":
    print(json.dumps(run_prospecting_cycle(), ensure_ascii=False))
    sys.exit(0)
