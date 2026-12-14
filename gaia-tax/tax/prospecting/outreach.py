"""Gerador de abordagem comercial SALES -> QUALITY -> GUARDIAN -> AUTHORIZER com personalizacao e suporte a canal autorizado."""
import json
import re
from typing import Any

from tax.domain.db import system_tx
from tax.prospecting.national_catalog import TARGET_SEGMENTS
from tax.prospecting.personalizer import generate_personalized_copy
from tax.prospecting.qualifier import FORBIDDEN_TENANT_DATA_RE, email_sha256, normalize_b2b_email

FORBIDDEN_CLAIM_RE = re.compile(
    r"(homologad[oa]\s+pela\s+receita|sistema\s+oficial\s+da\s+receita|aprovacao\s+garantida|"
    r"economia\s+garantida\s+de\s+impostos|desconto\s+especial\s+automatico|<script|javascript:)",
    re.I,
)


def guardian_inspect_copy(subject: str, body: str, *, lead: dict[str, Any], sku: str) -> tuple[bool, list[str]]:
    notes: list[str] = []
    combined = f"{subject}\n{body}"
    # Aceita explicito "nao homologado pela receita", bloqueando apenas afirmacao positiva
    scrubbed = re.sub(r"n[aã]o\s+(?:e\s+|esta\s+)?homologad[oa]\s+pela\s+receita", "", combined, flags=re.I)
    if FORBIDDEN_CLAIM_RE.search(scrubbed):
        notes.append("FORBIDDEN_REGULATORY_OR_COMMERCIAL_CLAIM")
    if FORBIDDEN_TENANT_DATA_RE.search(combined):
        notes.append("TENANT_XML_LEAKAGE_DETECTED")
    if "gaia nemisis" not in combined.lower() or "gaia tax" not in combined.lower():
        notes.append("MISSING_MANDATORY_BRAND_IDENTIFICATION")
    if "parar" not in body.lower():
        notes.append("MISSING_OPTOUT_PARAR_INSTRUCTION")
    if lead.get("opt_out"):
        notes.append("LEAD_OPTED_OUT")
    if ".invalid" in str(lead.get("source_ref") or "").lower():
        notes.append("UNAPPROVED_INVALID_DESTINATION")
    if sku not in ("tax_individual", "tax_contador", "tax_advocacia", "tax_escritorio", "tax_empresarial"):
        notes.append("UNKNOWN_SKU_NOT_IN_CLOSED_CATALOG")
    return len(notes) == 0, notes


def build_outreach_draft(
    *,
    lead_id: str,
    tax_prospecting_enabled: bool,
    tax_outreach_enabled: bool,
    tax_sales_enabled: bool = False,
    custom_body_override: str | None = None,
    target_email: str | None = None,
    use_llm: bool = False,
    is_test: bool = False,
) -> dict[str, Any]:
    """Executa pipeline HUNTER->SALES->QUALITY->GUARDIAN+AUTHORIZER gravando rascunho auditavel (external_sends=0)."""
    with system_tx() as conn:
        lead = conn.execute("SELECT * FROM gaia_tax.prospecting_leads WHERE id = %s FOR UPDATE", (lead_id,)).fetchone()
        if not lead:
            raise ValueError("LEAD_NOT_FOUND")
        sku = lead["recommended_sku"]
        prod = conn.execute("SELECT * FROM gaia_tax.price_product WHERE sku = %s", (sku,)).fetchone()

    plan_display = prod["display_name"] if prod else sku
    if custom_body_override:
        subject = f"GAIA NEMISIS | GAIA TAX: conferencia automatizada CBS/IBS/IS para operacoes em {lead['uf']}"
        availability_note = (
            "Os planos estao em etapa de preparacao tecnica (preco final sujeito a publicacao oficial no portal GAIA)."
            if not tax_sales_enabled
            else "Consulte os planos e valores vigentes publicados diretamente no portal oficial GAIA."
        )
        body = custom_body_override
        html_body = None
        model_used = "custom_override"
    else:
        copy = generate_personalized_copy(
            lead=dict(lead),
            sku=sku,
            plan_display_name=plan_display,
            sales_enabled=tax_sales_enabled,
            use_llm=use_llm,
        )
        subject = copy["subject"]
        body = copy["text_body"]
        html_body = copy["html_body"]
        availability_note = copy["availability_note"]
        model_used = copy["model_used"]

    quality_ok = bool(subject.strip() and len(body.strip()) >= 80 and (lead["entity_name"] in body or bool(custom_body_override)))
    guardian_ok, notes = guardian_inspect_copy(subject, body, lead=dict(lead), sku=sku)

    clean_target = normalize_b2b_email(target_email) if not is_test else None
    t_hash = email_sha256(clean_target) if clean_target else lead.get("contact_email_hash")
    suppressed = False
    if t_hash and not is_test:
        with system_tx(read_only=True) as conn:
            srow = conn.execute("SELECT gaia_tax.is_email_suppressed(%s) AS sup", (t_hash,)).fetchone()
            suppressed = bool(srow and srow.get("sup"))

    if lead["opt_out"] or suppressed or ".invalid" in str(lead["source_ref"]).lower():
        auth_state = "blocked_optout"
        lead_stage = "BLOCKED_OPTOUT_OR_UNAUTH"
        clean_target = None
        dispatch_status = "skipped_optout"
    elif not guardian_ok:
        auth_state = "blocked_guardian"
        lead_stage = "BLOCKED_GUARDIAN"
        clean_target = None
        dispatch_status = "failed"
    elif not (tax_prospecting_enabled and tax_outreach_enabled):
        auth_state = "draft_only_disabled"
        lead_stage = "OUTREACH_DRAFTED"
        dispatch_status = "pending"
    else:
        auth_state = "approved_for_authorized_channel"
        lead_stage = "GUARDIAN_APPROVED"
        dispatch_status = "pending"

    with system_tx() as conn:
        draft = conn.execute(
            """
            INSERT INTO gaia_tax.outreach_drafts
                (lead_id, agent_pipeline, sku, offer_summary, subject, body, html_body,
                 contact_email_hash, target_email, dispatch_status, personalization_model,
                 quality_passed, guardian_passed, guardian_notes, authorizer_state, external_sends, is_test_isolation)
            VALUES
                (%s, 'HUNTER->SALES->QUALITY->GUARDIAN+AUTHORIZER', %s, %s, %s, %s, %s,
                 %s, %s, %s, %s, %s, %s, %s::jsonb, %s, 0, %s)
            RETURNING *
            """,
            (
                lead_id, sku, availability_note, subject, body, html_body,
                t_hash, clean_target, dispatch_status, model_used,
                quality_ok, guardian_ok, json.dumps(notes), auth_state, is_test,
            ),
        ).fetchone()
        conn.execute(
            "UPDATE gaia_tax.prospecting_leads SET stage = %s, updated_at = now() WHERE id = %s",
            (lead_stage, lead_id),
        )
        conn.execute(
            """
            INSERT INTO gaia_tax.audit_log(action, target_type, target_id, details_json, is_test_isolation)
            VALUES ('tax.outreach.draft', 'outreach_drafts', %s, %s::jsonb, %s)
            """,
            (str(draft["id"]), json.dumps({"uf": lead["uf"], "authorizer_state": auth_state, "external_sends": 0, "model": model_used}), is_test),
        )
    return dict(draft)
