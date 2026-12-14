"""Qualificador nacional HUNTER com isolamento total de XML/NF-e de clientes e validacao B2B estrita."""
import hashlib
import json
import re
from typing import Any

from tax.domain.db import system_tx
from tax.prospecting.national_catalog import ALLOWED_B2B_SOURCES, BRAZIL_UFS, TARGET_SEGMENTS

# Bloqueia qualquer vazamento de dados privados fiscais de clientes dentro da prospeccao
FORBIDDEN_TENANT_DATA_RE = re.compile(
    r"(<infNFe|<NFe|</NFe>|chave_acesso|\b[0-9]{44}\b|vBCIBSCBS|cnpj_cliente_xml|gaia_tax\.documents)",
    re.I,
)

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]{2,64}@[A-Za-z0-9.-]{3,190}\.[A-Za-z]{2,24}$")
FREE_WEBMAIL_DOMAINS = frozenset({
    "gmail.com", "googlemail.com", "yahoo.com", "yahoo.com.br", "hotmail.com",
    "outlook.com", "live.com", "msn.com", "bol.com.br", "uol.com.br", "terra.com.br",
    "ig.com.br", "icloud.com", "me.com", "proton.me", "protonmail.com", "aol.com",
    "r7.com", "zipmail.com.br", "example.com", "example.org", "test.com",
})
NOREPLY_PREFIXES = ("noreply", "no-reply", "nao-responda", "naoresponda", "mailer-daemon", "postmaster", "bounce")


class ProspectingPolicyViolation(ValueError):
    """Violacao de politica de origem ou vazamento de dados privados."""


def normalize_b2b_email(raw_email: str | None) -> str | None:
    em = str(raw_email or "").strip().lower().rstrip(".,;:")
    if not em or len(em) > 254 or not EMAIL_RE.fullmatch(em):
        return None
    local, domain = em.rsplit("@", 1)
    if any(local.startswith(p) for p in NOREPLY_PREFIXES):
        return None
    if domain.endswith(".invalid") or domain.endswith(".local") or domain in FREE_WEBMAIL_DOMAINS:
        return None
    return em


def email_sha256(addr: str) -> str:
    return hashlib.sha256(addr.strip().lower().encode("utf-8")).hexdigest()


def mask_email(addr: str) -> str:
    local, dom = addr.split("@", 1)
    prefix = local[:2] if len(local) >= 2 else local[:1]
    return f"{prefix}***@{dom}"


def recommend_sku_for_lead(*, entity_kind: str, segment: str, estimated_cnpjs: int) -> str:
    if segment in TARGET_SEGMENTS:
        base = TARGET_SEGMENTS[segment]["recommended_sku"]
    elif entity_kind == "advocacia_tributaria":
        base = "tax_advocacia"
    elif entity_kind == "empresa_privada":
        base = "tax_empresarial" if estimated_cnpjs > 1 else "tax_individual"
    else:
        base = "tax_contador"

    if estimated_cnpjs >= 51:
        return "tax_empresarial"
    if estimated_cnpjs >= 16:
        return "tax_escritorio"
    if entity_kind == "advocacia_tributaria" and estimated_cnpjs <= 15:
        return "tax_advocacia"
    if estimated_cnpjs >= 2:
        return "tax_contador"
    return base


def compute_fit_score(*, uf: str, entity_kind: str, estimated_cnpjs: int, source_channel: str, opt_out: bool, has_email: bool = False) -> int:
    if opt_out or source_channel not in ALLOWED_B2B_SOURCES:
        return 0
    score = 45
    if entity_kind in ("escritorio_contabil", "advocacia_tributaria"):
        score += 20
    elif entity_kind == "empresa_privada":
        score += 15
    if estimated_cnpjs >= 50:
        score += 25
    elif estimated_cnpjs >= 10:
        score += 18
    elif estimated_cnpjs >= 2:
        score += 10
    if has_email:
        score += 5
    if uf in ("SP", "RJ", "MG", "PR", "SC", "RS", "DF", "BA", "CE", "PE", "GO", "MT", "MS", "AM", "PA"):
        score += 10
    else:
        score += 8
    return min(100, max(0, score))


def qualify_and_store_lead(
    *,
    source_channel: str,
    source_ref: str,
    uf: str,
    entity_name: str,
    entity_kind: str,
    segment: str,
    estimated_cnpjs: int = 1,
    legal_basis: str = "Prospeccao B2B empresarial em diretorio publico / interesse legitimo (LGPD Art. 7 IX) com opt-out imediato",
    opt_out: bool = False,
    contact_hint: str = "",
    cnae: str | None = None,
    city: str | None = None,
    website: str | None = None,
    contact_email: str | None = None,
    contact_whatsapp_url: str | None = None,
    source_kind: str | None = None,
    metadata_json: dict[str, Any] | None = None,
    is_test: bool = False,
) -> dict[str, Any]:
    uf_norm = str(uf or "").strip().upper()
    if uf_norm not in BRAZIL_UFS:
        raise ValueError(f"INVALID_BR_UF:{uf_norm}")

    raw_blob = f"{source_ref} {entity_name} {segment} {legal_basis} {contact_hint} {website or ''}"
    if FORBIDDEN_TENANT_DATA_RE.search(raw_blob):
        raise ProspectingPolicyViolation("TENANT_XML_OR_NFE_LEAKAGE_BLOCKED")

    corp_email = normalize_b2b_email(contact_email)
    em_hash = email_sha256(corp_email) if corp_email else None
    em_masked = mask_email(corp_email) if corp_email else None

    effective_opt_out = bool(opt_out)
    blocked_domain = ".invalid" in str(source_ref).lower() or ".invalid" in str(contact_hint).lower()
    region = BRAZIL_UFS[uf_norm]["region"]
    sku = recommend_sku_for_lead(entity_kind=entity_kind, segment=segment, estimated_cnpjs=max(1, int(estimated_cnpjs)))

    with system_tx() as conn:
        if em_hash and not effective_opt_out and not is_test:
            sup = conn.execute("SELECT gaia_tax.is_email_suppressed(%s) AS sup", (em_hash,)).fetchone()
            if sup and sup.get("sup"):
                effective_opt_out = True

        fit = compute_fit_score(
            uf=uf_norm,
            entity_kind=entity_kind,
            estimated_cnpjs=max(1, int(estimated_cnpjs)),
            source_channel=source_channel,
            opt_out=effective_opt_out,
            has_email=bool(corp_email),
        )
        stage = "BLOCKED_OPTOUT_OR_UNAUTH" if (effective_opt_out or blocked_domain or source_channel not in ALLOWED_B2B_SOURCES) else "HUNTER_QUALIFIED"

        row = conn.execute(
            """
            INSERT INTO gaia_tax.prospecting_leads
                (source_channel, source_ref, uf, region, entity_name, entity_kind, segment,
                 estimated_cnpjs, fit_score, recommended_sku, legal_basis, opt_out, stage,
                 cnae, city, website, contact_email_hash, contact_email_masked, contact_whatsapp_url,
                 source_kind, metadata_json, is_test_isolation)
            VALUES
                (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                 %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)
            ON CONFLICT (source_channel, source_ref) DO UPDATE
               SET uf = EXCLUDED.uf,
                   region = EXCLUDED.region,
                   entity_name = EXCLUDED.entity_name,
                   estimated_cnpjs = GREATEST(gaia_tax.prospecting_leads.estimated_cnpjs, EXCLUDED.estimated_cnpjs),
                   fit_score = GREATEST(gaia_tax.prospecting_leads.fit_score, EXCLUDED.fit_score),
                   recommended_sku = EXCLUDED.recommended_sku,
                   cnae = COALESCE(EXCLUDED.cnae, gaia_tax.prospecting_leads.cnae),
                   city = COALESCE(EXCLUDED.city, gaia_tax.prospecting_leads.city),
                   website = COALESCE(EXCLUDED.website, gaia_tax.prospecting_leads.website),
                   contact_email_hash = COALESCE(EXCLUDED.contact_email_hash, gaia_tax.prospecting_leads.contact_email_hash),
                   contact_email_masked = COALESCE(EXCLUDED.contact_email_masked, gaia_tax.prospecting_leads.contact_email_masked),
                   contact_whatsapp_url = COALESCE(EXCLUDED.contact_whatsapp_url, gaia_tax.prospecting_leads.contact_whatsapp_url),
                   source_kind = COALESCE(EXCLUDED.source_kind, gaia_tax.prospecting_leads.source_kind),
                   metadata_json = gaia_tax.prospecting_leads.metadata_json || EXCLUDED.metadata_json,
                   opt_out = (gaia_tax.prospecting_leads.opt_out OR EXCLUDED.opt_out),
                   stage = CASE
                       WHEN (gaia_tax.prospecting_leads.opt_out OR EXCLUDED.opt_out) THEN 'BLOCKED_OPTOUT_OR_UNAUTH'
                       WHEN gaia_tax.prospecting_leads.stage IN ('GUARDIAN_APPROVED','OUTREACH_DRAFTED') THEN gaia_tax.prospecting_leads.stage
                       ELSE EXCLUDED.stage
                   END,
                   updated_at = now()
            RETURNING *
            """,
            (
                source_channel, source_ref, uf_norm, region, entity_name.strip()[:180],
                entity_kind, segment, max(1, int(estimated_cnpjs)), fit, sku,
                legal_basis[:300], effective_opt_out, stage,
                cnae, (city.strip()[:80] if city else None), (website.strip()[:250] if website else None),
                em_hash, em_masked, (contact_whatsapp_url[:300] if contact_whatsapp_url else None),
                source_kind or source_channel, json.dumps(metadata_json or {}), is_test,
            ),
        ).fetchone()
    out = dict(row)
    if corp_email:
        out["validated_contact_email"] = corp_email
    return out
