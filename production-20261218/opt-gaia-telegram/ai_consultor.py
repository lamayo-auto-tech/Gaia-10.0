"""Additive AI consultant, live URL auditor, bilingual PT/EN helper, and marketplace digest for @GaiaNemisisBot."""
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, "/opt/gaia-outreach-ai")
from ollama_helper import BLOCKED_TOPICS_RE, TAX_INTENT_RE, answer_tax_question, ask_qwen, catalog_summary, detect_lang, live_audit_url

DRAFTS_FILE = Path("/var/lib/gaia-prospect-expansion/marketplace_drafts.json")
URL_RE = re.compile(r"(https?://[^\s<>\"']+|www\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:/[^\s<>\"']*)?)", re.I)


def english_welcome() -> str:
    return (
        "Hello! Welcome to GAIA NEMISIS.\n\n"
        "We deliver websites, landing pages, e-commerce stores, custom systems, workflow automation, "
        "smart spreadsheets, executive PDFs, brand design, and commercial copy.\n\n"
        "• Monthly Plans: Free (R$0), Starter (R$39.90), Pro (R$79.90), Studio (R$149.90)\n"
        "• GAIA TAX (Tax Reform CBS/IBS/IS & NF-e 55 XML Audit, R$49.90–R$599.90/mo): https://gaia.lamayoai.com/tax\n"
        "• Browse Plans & Services (EN): https://gaia.lamayoai.com/planos?lang=en\n"
        "• Free Instant Website Audit: send /diagnostico https://yoursite.com\n\n"
        "Ask any question in English or Portuguese and I'll help you choose the best option!"
    )


def handle_diagnostic(txt: str) -> str:
    m = URL_RE.search(txt or "")
    lang = detect_lang(txt)
    if not m:
        return (
            "Send your website URL right after the command. Example: /diagnostico https://yoursite.com"
            if lang == "en"
            else "Envie o endereço do seu site logo após o comando. Exemplo: /diagnostico https://seusite.com.br"
        )
    url = m.group(1).rstrip(".,);")
    audit = live_audit_url(url, lang=lang)
    if not audit.get("ok"):
        return (
            "Could not audit that address. Please send a valid public https:// website."
            if lang == "en"
            else "Não consegui auditar esse endereço. Envie um domínio público válido (ex.: https://seusite.com.br)."
        )
    bullets = "\n".join(f"• {f}" for f in audit["findings"])
    recs = ", ".join(audit["recommended"])
    if lang == "en":
        return (
            f"Free Instant Audit — {audit['host']} (HTTP {audit['status']}, {audit['elapsed_ms']}ms)\n\n"
            f"Findings:\n{bullets}\n\n"
            f"Recommended GAIA solutions: {recs}\n"
            f"Compare plans & order: https://gaia.lamayoai.com/planos?lang=en\n"
            "Want a tailored quote? Tell me your goal and target deadline right here!"
        )
    return (
        f"Diagnóstico Gratuito — {audit['host']} (HTTP {audit['status']}, {audit['elapsed_ms']}ms)\n\n"
        f"Achados técnicos:\n{bullets}\n\n"
        f"Soluções GAIA recomendadas: {recs}\n"
        f"Ver planos e contratar: https://gaia.lamayoai.com/planos?lang=pt\n"
        "Quer um orçamento sob medida? Use /orçamento ou conte seu objetivo aqui!"
    )


def handle_opportunities() -> str:
    if not DRAFTS_FILE.is_file():
        return "Nenhuma oportunidade coletada ainda. O radar roda automaticamente a cada 30 min."
    try:
        d = json.loads(DRAFTS_FILE.read_text(encoding="utf-8"))
        drafts = d.get("drafts") or []
    except Exception:
        return "Não foi possível ler o radar de oportunidades agora."
    if not drafts:
        return "Radar ativo, sem novos projetos na última rodada."
    lines = [f"Radar GAIA ({len(drafts)} oportunidades com proposta pronta):"]
    for it in drafts[:3]:
        lines.append(
            f"\n[{it.get('channel')}] {str(it.get('title',''))[:75]} (fit {it.get('fit')})\n"
            f"Link: {it.get('url')}\n"
            f"Proposta ({it.get('lang','en').upper()}): {str(it.get('draft_proposal',''))[:260]}"
        )
    return "\n".join(lines)[:3800]



def handle_tax_info(txt: str = '') -> str:
    lang = detect_lang(txt or '')
    if lang == 'en':
        return (
            'GAIA TAX — Tax Intelligence (CBS, IBS & IS):\n'
            '• Regime Regular calculator + batch NF-e 55 XML audit + legal foundations + PDF reports\n'
            '• Plans: Individual R$49.90 | Contador R$99.90 | Advocacia R$149.90 | Escritorio R$299.90 | Empresarial R$599.90/mo\n'
            '• Portal & Workspace: https://gaia.lamayoai.com/tax\n'
            'Note: Independent software using RFB MIT engine (not RFB-approved); requires professional review.'
        )
    return (
        'GAIA TAX — Inteligência Tributária (Reforma Tributária CBS · IBS · IS):\n'
        '• Calculadora Regime Regular + Auditoria XML NF-e 55 em lote + Gestão multi-CNPJ + Relatório PDF\n'
        '• Planos oficiais: Individual R$ 49,90 | Contador R$ 99,90 | Advocacia R$ 149,90 | Escritório R$ 299,90 | Empresarial R$ 599,90/mês\n'
        '• Conhecer planos: https://gaia.lamayoai.com/tax/planos\n'
        '• Abrir Workspace: https://gaia.lamayoai.com/tax/app\n'
        'Produto independente sobre motor open-source da Receita Federal (Licença MIT), não homologado pela RFB.'
    )

def consult_ai(txt: str) -> str | None:
    if os.environ.get("GAIA_TG_SELFTEST") == "1":
        return None
    if not txt or len(txt) < 4 or BLOCKED_TOPICS_RE.search(txt):
        return None
    if TAX_INTENT_RE.search(txt):
        return answer_tax_question(txt, lang=detect_lang(txt))
    lang = detect_lang(txt)
    cat = catalog_summary(lang)
    sys_p = (
        "You are @GaiaNemisisBot, the commercial assistant of GAIA NEMISIS on Telegram. "
        f"Answer naturally, concisely (max 95 words), in {'English' if lang=='en' else 'Portuguese (Brazil)'}. "
        f"Official catalog: {cat} "
        f"Link to Plans & Services: https://gaia.lamayoai.com/planos?lang={lang} "
        "Mention that the user can also send a website URL for a free instant technical audit. "
        "Never invent prices, never ask for passwords/cards/tokens."
    )
    return ask_qwen(sys_p, txt, max_tokens=220, timeout=12)

def handle_daily_digest() -> str:
    try:
        if "/opt/gaia-outreach-ai" not in sys.path:
            sys.path.insert(0, "/opt/gaia-outreach-ai")
        import daily_digest
        return daily_digest.build_digest_text()
    except Exception:
        return handle_opportunities()

def handle_whatsapp_leads(arg: str = "") -> str:
    p = Path("/var/lib/gaia-prospect-expansion/whatsapp_direct_leads.json")
    if not p.exists():
        return "Ainda coletando links públicos de WhatsApp B2B. Tente novamente em alguns minutos."
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        leads = data.get("leads") or []
    except Exception:
        leads = []
    if not leads:
        return "Nenhum WhatsApp B2B público coletado ainda neste ciclo."
    page = 1
    try:
        page = max(1, int(str(arg or "1").strip().split()[0]))
    except Exception:
        page = 1
    per_page = 5
    total_pages = max(1, (len(leads) + per_page - 1) // per_page)
    page = min(page, total_pages)
    chunk = leads[(page - 1) * per_page : page * per_page]
    lines = [f"GAIA-NEMISIS | WhatsApp B2B Personalizado por IA (Página {page}/{total_pages} · Total: {len(leads)})", ""]
    for idx, item in enumerate(chunk, (page - 1) * per_page + 1):
        prev = str(item.get("opener_preview") or "")[:150]
        lines.append(f"{idx}. {item.get('organization')} ({item.get('site')})")
        if prev:
            lines.append(f'   Msg IA: "{prev}"')
        lines.append(f"   Enviar (1 clique): {item.get('wa_click_url')}")
    lines.append("")
    if page < total_pages:
        lines.append(f"Digite /whatsapp {page + 1} para ver os próximos leads.")
    else:
        lines.append("Toque no link acima para abrir seu WhatsApp já com a mensagem personalizada pronta.")
    return "\n".join(lines)[:3900]
