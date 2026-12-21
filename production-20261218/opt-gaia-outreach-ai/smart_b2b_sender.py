"""Standalone honest bilingual consultative B2B email builder & sender for /opt/gaia-outreach-ai/.

Strict National (PT-BR) vs International (EN) separation:
  - Deterministic country/domain/site/description language classifier (never defaults to PT when uncertain).
  - Uncertain prospects are held (`held_unknown_lang`) for review instead of guessing Portuguese.
  - Zero unproven promises (no "entrega homologada" / no "verified deliverables" / no Receita Federal claims).
  - EN emails link strictly to EN pages (?lang=en, USD/Stripe, never Mercado Pago, never BR-only GAIA TAX).
  - PT emails link strictly to PT pages (?lang=pt, BRL/Mercado Pago).
  - Synthetic/test email addresses (@example.test, e2e.*, *.test, *.invalid) are never emailed.
"""
from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import time
from html import escape
from pathlib import Path
from urllib.parse import urlparse

SKU_LABELS_PT = {
    "SITE": "Site profissional de alta performance",
    "LANDING": "Landing page focada em conversão",
    "AUTOMATION": "Automação inteligente de atendimento e processos",
    "GAIA_TAX": "GAIA TAX — Simulador CBS/IBS/IS e auditoria XML NF-e 55 (sem homologação da Receita Federal)",
    "SYSTEM": "Sistema web sob medida",
    "ECOMMERCE": "Loja virtual completa",
    "DESIGN": "Design e identidade visual",
    "COPY": "Redação comercial e SEO",
    "PDF": "Documentos executivos e apresentações",
    "SHEET": "Planilhas inteligentes e dashboards",
}

SKU_LABELS_EN = {
    "SITE": "High-performance business website",
    "LANDING": "Conversion-focused landing page",
    "AUTOMATION": "AI workflow & customer support automation",
    "SYSTEM": "Custom web application & client portal",
    "ECOMMERCE": "E-commerce storefront",
    "DESIGN": "Brand design & visual identity",
    "COPY": "Commercial copywriting & SEO",
    "PDF": "Executive PDF documents & presentations",
    "SHEET": "Smart spreadsheets & KPI dashboards",
}

TEST_DOMAINS_EXACT = {
    "example.test", "example.com", "example.org", "example.net", "example.invalid",
    "test.local", "localhost", "invalid", "mailinator.com",
}
TEST_TLD_SUFFIXES = (".test", ".invalid", ".localhost", ".example")
TEST_LOCAL_PREFIXES = ("e2e.", "e2e_", "qa.test.", "test.e2e.", "smoke.test.")

EN_SOURCES = {
    "HN_SEEKING_FREELANCER", "GITHUB_BOUNTY_B2B", "GLOBAL_REMOTE_B2B",
    "INTL_B2B", "EN_B2B", "OSM_B2B_AUDIT_EN", "BING_WEB_B2B_EN",
}
PT_SOURCES = {
    "PNCP_DISPENSA", "PNCP_CONTRATOS", "PNCP_CORRETOR", "QUERIDO_DIARIO",
    "RFB_BR", "GAIA_TAX_BR", "OSM_B2B_AUDIT_PT", "BING_WEB_B2B_PT",
}

# Unambiguous non-BR country & US/CA/AU state codes (excludes ambiguous codes shared with BR UFs: AL, MA, MS, MT, PA, SC, PR, ES)
UNAMBIGUOUS_EN_UFS = {
    "US", "USA", "UK", "GB", "CA", "AU", "NZ", "IE",
    "FL", "TX", "NY", "GA", "WA", "IL", "OH", "NC", "NJ", "VA", "AZ",
    "CO", "TN", "MO", "MD", "MN", "WI", "IN", "MI", "OR", "NV", "UT",
    "LA", "KY", "OK", "CT", "IA", "KS", "AR", "NM", "NE", "ID", "HI",
    "ME", "NH", "RI", "DE", "SD", "ND", "AK", "VT", "WY", "DC",
    "ON", "BC", "QC", "AB", "NSW", "VIC", "QLD",
}
# Unambiguous BR states (never overlap with US 2-letter postal abbreviations)
UNAMBIGUOUS_BR_UFS = {
    "SP", "RJ", "MG", "RS", "BA", "CE", "PE", "GO", "DF",
    "AM", "AP", "AC", "PB", "PI", "RN", "RO", "RR", "SE", "TO",
}
# Ambiguous 2-letter codes that exist in BOTH US/EU and Brazil -> require corroboration!
AMBIGUOUS_UFS = {"AL", "MA", "MS", "MT", "PA", "SC", "PR", "ES"}

EN_TLDS = (".us", ".uk", ".co.uk", ".ca", ".au", ".com.au", ".nz", ".ie")
PT_TLDS = (".br", ".com.br", ".adv.br", ".cnt.br", ".org.br", ".net.br", ".gov.br", ".edu.br", ".pt")

EN_ORG_RE = re.compile(
    r"\b(llc|inc\.?|corp\.?|corporation|ltd\.?|limited|realty|contractors?|holdings?|enterprises?|solutions|ventures|partners|group)\b",
    re.I,
)
EN_DESC_RE = re.compile(
    r"(\[EN\]|\bautomated digital audit\b|\bmiami\b|\borlando\b|\bflorida\b|\bnew york\b|\blos angeles\b|\bchicago\b|\bhouston\b|\bdallas\b|\baustin\b|\batlanta\b|\bseattle\b|\bboston\b|\bdenver\b|\bphoenix\b|\blondon\b|\btoronto\b|\bsydney\b|\bunited states\b|\busa\b|\bfindings?:|\bmissing\b|\bwebsite\b)",
    re.I,
)
PT_ORG_DESC_RE = re.compile(
    r"(\[PT\]|\bltda\.?\b|\beireli\b|\bmei\b|\bs/a\b|\bcnpj\b|\bcontabilidade\b|\badvocacia\b|\bescrit[oó]rio\b|\bimobili[aá]ria\b|\bcl[ií]nica\b|\bs[aã]o paulo\b|\brio de janeiro\b|\bbelo horizonte\b|\bcuritiba\b|\bporto alegre\b|\bbras[ií]lia\b|\bsalvador\b|\bfortaleza\b|\brecife\b|\bflorian[oó]polis\b|\bgoi[aâ]nia\b|\bcampinas\b|\bbrasil\b|\bdiagn[oó]stico\b|\ban[aá]lise t[eé]cnica\b)",
    re.I,
)


def is_test_email(addr: str) -> bool:
    em = (addr or "").strip().lower()
    if not em or "@" not in em:
        return True
    local, dom = em.rsplit("@", 1)
    if dom in TEST_DOMAINS_EXACT or any(dom.endswith(sfx) for sfx in TEST_TLD_SUFFIXES):
        return True
    if any(local.startswith(pfx) for pfx in TEST_LOCAL_PREFIXES):
        return True
    return False


def _extract_host(url_or_email: str) -> str:
    s = (url_or_email or "").strip().lower()
    if not s:
        return ""
    if "@" in s and "://" not in s:
        return s.rsplit("@", 1)[1].strip()
    try:
        u = urlparse(s if "://" in s else "https://" + s)
        return (u.hostname or "").lower()
    except Exception:
        return ""


def classify_prospect_lang(
    org: str,
    site: str,
    desc: str,
    source: str,
    uf: str,
    email: str,
) -> tuple[str, str]:
    """Classify prospect strictly into ('en', reason), ('pt', reason), or ('unknown', reason).
    NEVER defaults blindly to Portuguese when country/language evidence is missing or conflicting."""
    src_u = (source or "").strip().upper()
    uf_u = (uf or "").strip().upper()
    org_s = (org or "").strip()
    desc_s = (desc or "").strip()
    site_host = _extract_host(site)
    email_host = _extract_host(email)
    hosts = [h for h in (site_host, email_host) if h]

    # 1. Explicit [EN] / [PT] audit tag wins immediately
    if "[EN]" in desc_s.upper():
        return "en", "explicit_en_tag_in_desc"
    if "[PT]" in desc_s.upper():
        return "pt", "explicit_pt_tag_in_desc"

    # 2. Explicit source channel
    if src_u in EN_SOURCES:
        return "en", f"en_source:{src_u}"
    if src_u in PT_SOURCES:
        return "pt", f"pt_source:{src_u}"

    # 3. Country/TLD signals on website or email domain
    if any(h.endswith(PT_TLDS) for h in hosts):
        return "pt", f"pt_tld:{hosts[0]}"
    if any(h.endswith(EN_TLDS) for h in hosts):
        return "en", f"en_tld:{hosts[0]}"

    # 4. Unambiguous country/state codes
    if uf_u in UNAMBIGUOUS_EN_UFS:
        return "en", f"en_uf:{uf_u}"

    # 5. Textual / legal-entity / city evidence
    en_hit = bool(EN_DESC_RE.search(desc_s) or EN_ORG_RE.search(org_s))
    pt_hit = bool(PT_ORG_DESC_RE.search(f"{org_s} {desc_s}"))

    if en_hit and not pt_hit:
        return "en", "en_org_or_desc_signal"
    if pt_hit and not en_hit:
        return "pt", "pt_org_or_desc_signal"

    if uf_u in UNAMBIGUOUS_BR_UFS and not en_hit:
        return "pt", f"br_uf:{uf_u}"

    # Ambiguous UF (e.g., AL/MA/MS/MT/PA/SC/PR/ES) or missing signals -> HOLD, never guess PT!
    if uf_u in AMBIGUOUS_UFS:
        return "unknown", f"ambiguous_uf_without_tld_or_lang:{uf_u}"
    return "unknown", "insufficient_country_lang_signal"


def build_honest_b2b_email(org: str, site: str, desc: str, skus: list, lang: str) -> tuple[str, str, str]:
    default_org = "your company" if lang == "en" else "sua empresa"
    org_clean = re.sub(r"\s*\([^)]*https?://[^)]*\)", "", org or default_org).strip()
    org_clean = " ".join(org_clean.split())[:90] or default_org
    site_clean = (site or "").strip()[:180]

    raw_skus = list(skus or ["SITE"])
    if lang == "en":
        # GAIA TAX is strictly Brazilian/Portuguese; never offer it in EN outreach
        raw_skus = [s for s in raw_skus if str(s).upper() != "GAIA_TAX"] or ["SITE", "AUTOMATION"]
        sku_map = SKU_LABELS_EN
    else:
        sku_map = SKU_LABELS_PT
    rec_items = [sku_map.get(s, s) for s in raw_skus[:3]]

    findings = []
    for part in re.split(r"[|\n•]+", desc or ""):
        pt = " ".join(part.split()).strip()
        if 12 <= len(pt) <= 130 and any(
            k in pt.lower()
            for k in ("https", "mobile", "viewport", "seo", "meta", "veloc", "speed", "cta", "whatsapp", "lento", "slow", "site", "automat", "remote", "hiring")
        ):
            findings.append(pt)
        if len(findings) >= 3:
            break

    if lang == "en":
        subj = f"Free technical website & automation review for {org_clean} | GAIA Nemisis"
        site_line = f" while reviewing {site_clean}" if site_clean.startswith("http") else ""
        find_txt = ("\n".join(f"- {f}" for f in findings) + "\n\n") if findings else ""
        rec_txt = "\n".join(f"- {r}" for r in rec_items)
        text = (
            f"Hi {org_clean} team,\n\n"
            f"We are reaching out from GAIA Nemisis{site_line}. We noticed practical opportunities to improve your website performance, lead capture, and workflow automation:\n\n"
            f"{find_txt}"
            f"Areas where we can help with clear scope and transparent delivery:\n{rec_txt}\n\n"
            "If helpful, we can share a free technical diagnostic with zero obligation.\n"
            "Explore GAIA Nemisis (EN / USD): https://gaia.lamayoai.com/?lang=en\n"
            "Plans & subscriptions (USD via Stripe): https://gaia.lamayoai.com/assinaturas?lang=en\n"
            "Pandora One AI Studio: https://gaia.lamayoai.com/pandora-one?lang=en\n"
            "Direct WhatsApp: https://wa.me/5521975867586\n\n"
            'First consultative outreach using publicly available business contact info — no charges or obligations. Reply "stop" anytime to opt out permanently.\n\n'
            "Best regards,\nGAIA Nemisis Team\nhttps://gaia.lamayoai.com/?lang=en"
        )
        find_html = (
            '<div style="margin:18px 0;padding:16px 18px;background:#f5f7fa;border:1px solid #e2e8f0;border-radius:12px">'
            '<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1d4ed8">KEY OBSERVATIONS</p>'
            '<ul style="margin:0;padding-left:18px;color:#273244;font-size:14px;line-height:1.6">'
            + "".join(f"<li>{escape(f)}</li>" for f in findings)
            + "</ul></div>"
        ) if findings else ""
        rec_html = "".join(f'<li style="margin:5px 0">{escape(r)}</li>' for r in rec_items)
        html_doc = (
            '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
            '<body style="margin:0;background:#f5f7fa;color:#0b0f17;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif">'
            '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f7fa;padding:24px 10px"><tr><td align="center">'
            '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden">'
            '<tr><td style="padding:26px 28px;background:#0b1324;color:#ffffff"><p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.16em;color:#60a5fa;text-transform:uppercase">GAIA | NEMISIS · INTERNATIONAL</p>'
            f'<h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:800;color:#ffffff">Free technical review for {escape(org_clean)}</h1></td></tr>'
            f'<tr><td style="padding:26px 28px;font-size:15px;line-height:1.65;color:#273244"><p style="margin:0 0 14px">Hi <strong>{escape(org_clean)}</strong> team,</p>'
            f'<p style="margin:0 0 14px">We came across your public business presence{escape(site_line)} and spotted practical ways to strengthen your web speed, lead conversion, and workflow automation.</p>'
            f'{find_html}<p style="margin:14px 0 6px;font-weight:700;color:#0b0f17">How GAIA Nemisis can help (clear scope &amp; portal tracking):</p>'
            f'<ul style="margin:0 0 20px;padding-left:18px;color:#273244;font-size:14px;line-height:1.6">{rec_html}</ul>'
            '<p style="margin:0 0 20px">Would you like us to send a <strong>free technical diagnostic</strong> (zero commitment)? Reply to this email or explore our portal:</p>'
            '<table role="presentation" cellspacing="0" cellpadding="0"><tr>'
            '<td style="border-radius:999px;background:#0b0f17"><a href="https://gaia.lamayoai.com/assinaturas?lang=en" style="display:inline-block;padding:12px 20px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px">Explore Plans (USD)</a></td>'
            '<td width="10"></td>'
            '<td style="border-radius:999px;background:#1d4ed8"><a href="https://gaia.lamayoai.com/pandora-one?lang=en" style="display:inline-block;padding:12px 18px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px">Pandora One AI</a></td>'
            '<td width="10"></td>'
            '<td style="border-radius:999px;background:#15803d"><a href="https://wa.me/5521975867586" style="display:inline-block;padding:12px 16px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px">WhatsApp</a></td>'
            '</tr></table>'
            '<p style="margin:22px 0 0;font-size:14px;color:#475569">Best regards,<br><strong style="color:#0b0f17">GAIA Nemisis Team</strong> · <a href="https://gaia.lamayoai.com/?lang=en" style="color:#1d4ed8">https://gaia.lamayoai.com/?lang=en</a></p></td></tr>'
            '<tr><td style="padding:16px 28px;background:#f5f7fa;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;line-height:1.5">First consultative outreach using public business contact information — zero commitment. Reply "stop" anytime to opt out permanently.</td></tr>'
            '</table></td></tr></table></body></html>'
        )
        return subj, text, html_doc

    subj = f"Diagnóstico técnico gratuito para {org_clean} | GAIA Nemisis"
    site_line = f" no site {site_clean}" if site_clean.startswith("http") else ""
    find_txt = ("\n".join(f"- {f}" for f in findings) + "\n\n") if findings else ""
    rec_txt = "\n".join(f"- {r}" for r in rec_items)
    tax_line = "GAIA TAX (Simulador CBS/IBS/IS — sem homologação da Receita Federal): https://gaia.lamayoai.com/tax\n" if "GAIA_TAX" in raw_skus else ""
    text = (
        f"Olá equipe da {org_clean}, tudo bem?\n\n"
        f"Aqui é da equipe técnica da GAIA Nemisis. Fizemos uma análise rápida{site_line} e identificamos oportunidades práticas para aumentar velocidade, captação de clientes e automação:\n\n"
        f"{find_txt}"
        f"Soluções em que podemos ajudar com escopo claro e acompanhamento no portal:\n{rec_txt}\n\n"
        "Se fizer sentido para vocês, podemos enviar um diagnóstico técnico completo gratuito (sem compromisso).\n"
        "Conhecer a GAIA Nemisis: https://gaia.lamayoai.com/?lang=pt\n"
        "Planos e serviços (BRL): https://gaia.lamayoai.com/assinaturas?lang=pt\n"
        "Pandora One (Chat IA, OpenHands e Vídeos): https://gaia.lamayoai.com/pandora-one?lang=pt\n"
        f"{tax_line}"
        "Falar direto no WhatsApp: https://wa.me/5521975867586\n\n"
        'Primeiro contato consultivo a partir de dados corporativos públicos — nenhuma cobrança é gerada. Se preferir não receber novos contatos, responda "parar".\n\n'
        "Atenciosamente,\nEquipe GAIA Nemisis\nhttps://gaia.lamayoai.com"
    )
    find_html = (
        '<div style="margin:18px 0;padding:16px 18px;background:#f5f7fa;border:1px solid #e2e8f0;border-radius:12px">'
        '<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1d4ed8">PONTOS IDENTIFICADOS NA AUDITORIA</p>'
        '<ul style="margin:0;padding-left:18px;color:#273244;font-size:14px;line-height:1.6">'
        + "".join(f"<li>{escape(f)}</li>" for f in findings)
        + "</ul></div>"
    ) if findings else ""
    rec_html = "".join(f'<li style="margin:5px 0">{escape(r)}</li>' for r in rec_items)
    html_doc = (
        '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
        '<body style="margin:0;background:#f5f7fa;color:#0b0f17;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif">'
        '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f7fa;padding:24px 10px"><tr><td align="center">'
        '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden">'
        '<tr><td style="padding:26px 28px;background:#0b1324;color:#ffffff"><p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.16em;color:#60a5fa;text-transform:uppercase">GAIA | NEMISIS · BRASIL</p>'
        f'<h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:800;color:#ffffff">Diagnóstico técnico gratuito para {escape(org_clean)}</h1></td></tr>'
        f'<tr><td style="padding:26px 28px;font-size:15px;line-height:1.65;color:#273244"><p style="margin:0 0 14px">Olá equipe da <strong>{escape(org_clean)}</strong>, tudo bem?</p>'
        f'<p style="margin:0 0 14px">Aqui é da equipe técnica da <strong>GAIA Nemisis</strong>. Fizemos uma análise rápida{escape(site_line)} e identificamos oportunidades práticas para melhorar performance, captação de clientes e automação digital.</p>'
        f'{find_html}<p style="margin:14px 0 6px;font-weight:700;color:#0b0f17">Como podemos ajudar com escopo claro:</p>'
        f'<ul style="margin:0 0 20px;padding-left:18px;color:#273244;font-size:14px;line-height:1.6">{rec_html}</ul>'
        '<p style="margin:0 0 20px">Se fizer sentido, podemos enviar um <strong>diagnóstico técnico completo gratuito</strong> (sem compromisso). Basta responder este e-mail ou acessar abaixo:</p>'
        '<table role="presentation" cellspacing="0" cellpadding="0"><tr>'
        '<td style="border-radius:999px;background:#0b0f17"><a href="https://gaia.lamayoai.com/assinaturas?lang=pt" style="display:inline-block;padding:12px 20px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px">Ver Planos e Serviços</a></td>'
        '<td width="10"></td>'
        '<td style="border-radius:999px;background:#1d4ed8"><a href="https://gaia.lamayoai.com/pandora-one?lang=pt" style="display:inline-block;padding:12px 18px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px">Pandora One IA</a></td>'
        '<td width="10"></td>'
        '<td style="border-radius:999px;background:#15803d"><a href="https://wa.me/5521975867586" style="display:inline-block;padding:12px 16px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px">WhatsApp</a></td>'
        '</tr></table>'
        '<p style="margin:22px 0 0;font-size:14px;color:#475569">Atenciosamente,<br><strong style="color:#0b0f17">Equipe GAIA Nemisis</strong> · <a href="https://gaia.lamayoai.com" style="color:#1d4ed8">https://gaia.lamayoai.com</a></p></td></tr>'
        '<tr><td style="padding:16px 28px;background:#f5f7fa;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;line-height:1.5">Primeiro contato consultivo a partir de dados corporativos públicos — nenhuma cobrança é gerada. Para encerrar o contato permanentemente, basta responder "parar".</td></tr>'
        '</table></td></tr></table></body></html>'
    )
    return subj, text, html_doc


def run_smart_b2b_cycle(db, token, api, run_sql, is_blocked_email, send_gmail, budget_left: int) -> int:
    if budget_left <= 0:
        return 0
    raw = run_sql("""
        SELECT coalesce(json_agg(t),'[]') FROM (
            SELECT id::text, source, organization, title, description, source_url,
                   uf, recommended_services, contact_email
            FROM nemisis_lab.private_opportunities
            WHERE is_test_isolation = false
              AND status = 'ready_smart_outreach'
              AND contact_email IS NOT NULL
            ORDER BY fit_score DESC, first_seen ASC
            LIMIT 12
        ) t;
    """)
    rows = json.loads(raw or "[]")
    sent = 0
    legacy_db = Path("/var/lib/gaia-mail-comercial/envios.sqlite3")

    for r in rows:
        if sent >= min(3, budget_left):
            break
        opp_id = r["id"]
        em = (r.get("contact_email") or "").strip().lower()
        eh = hashlib.sha256(em.encode("utf-8")).hexdigest()
        now_ts = int(time.time())

        if is_test_email(em):
            run_sql(f"UPDATE nemisis_lab.private_opportunities SET status='smart_outreach_skipped_test', last_seen=now() WHERE id='{opp_id}'::uuid;")
            continue

        already = db.execute("SELECT 1 FROM b2b_outreach_sent WHERE opp_id=? OR email_sha256=? LIMIT 1", (opp_id, eh)).fetchone()
        if not already and legacy_db.is_file():
            try:
                lc = sqlite3.connect(f"file:{legacy_db}?mode=ro", uri=True, timeout=5)
                try:
                    already = lc.execute("SELECT 1 FROM envios WHERE contato=? LIMIT 1", (eh,)).fetchone()
                finally:
                    lc.close()
            except Exception:
                pass
        if already or is_blocked_email(em):
            run_sql(f"UPDATE nemisis_lab.private_opportunities SET status='smart_outreach_skipped', last_seen=now() WHERE id='{opp_id}'::uuid;")
            continue

        lang, lang_reason = classify_prospect_lang(
            r.get("organization") or "",
            r.get("source_url") or "",
            r.get("description") or "",
            r.get("source") or "",
            r.get("uf") or "",
            em,
        )
        if lang not in ("pt", "en"):
            with db:
                db.execute(
                    "INSERT OR REPLACE INTO outreach_lang_audit VALUES (?,?,?,?,?,?)",
                    (opp_id, eh, "unknown", lang_reason, "held_unknown_lang", now_ts),
                )
            run_sql(f"UPDATE nemisis_lab.private_opportunities SET status='held_unknown_lang', last_seen=now() WHERE id='{opp_id}'::uuid;")
            continue

        subj, text_b, html_b = build_honest_b2b_email(
            r.get("organization") or ("Company" if lang == "en" else "Empresa"),
            r.get("source_url") or "",
            r.get("description") or "",
            r.get("recommended_services") or ["SITE"],
            lang,
        )
        gid = send_gmail(token, api, em, subj, text_b, html_body=html_b, is_outreach=True, lang=lang)
        with db:
            db.execute(
                "INSERT OR IGNORE INTO b2b_outreach_sent VALUES (?,?,?,?,?,?)",
                (opp_id, eh, str(r.get("organization") or "")[:120], lang, gid, now_ts),
            )
            db.execute(
                "INSERT OR REPLACE INTO outreach_lang_audit VALUES (?,?,?,?,?,?)",
                (opp_id, eh, lang, lang_reason, "sent", now_ts),
            )
        run_sql(f"UPDATE nemisis_lab.private_opportunities SET status='smart_outreach_sent', last_seen=now() WHERE id='{opp_id}'::uuid;")
        sent += 1
    return sent
