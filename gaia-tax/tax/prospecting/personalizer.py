"""Personalizador B2B de mensagens comerciais GAIA TAX por segmento, UF, CNAE e fonte publica."""
import json
import urllib.request
from html import escape
from pathlib import Path
from typing import Any

from tax.domain.db import system_tx
from tax.prospecting.national_catalog import BRAZIL_UFS, TARGET_SEGMENTS

OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
NEWS_CACHE_FILE = Path("/var/lib/gaia-tax/tax_news_context.json")

PLAN_PRICES_FALLBACK = {
    "tax_individual": "R$ 49,90/mês",
    "tax_contador": "R$ 99,90/mês",
    "tax_advocacia": "R$ 149,90/mês",
    "tax_escritorio": "R$ 299,90/mês",
    "tax_empresarial": "R$ 599,90/mês",
}


def _load_latest_news_hook() -> str:
    if NEWS_CACHE_FILE.is_file():
        try:
            items = (json.loads(NEWS_CACHE_FILE.read_text(encoding="utf-8")).get("items") or [])
            if items:
                it = items[0]
                return f"Com as atualizacoes recentes da Reforma Tributaria ({it['source']}: \"{it['title'][:110]}\"),"
        except Exception:
            pass
    return "Com a entrada gradual da transicao CBS/IBS/IS (Reforma Tributaria do Consumo),"


def _lookup_published_price(sku: str) -> str:
    try:
        with system_tx(read_only=True) as conn:
            row = conn.execute(
                """
                SELECT pv.cents, p.sale_enabled
                FROM gaia_tax.price_product p
                JOIN gaia_tax.price_version pv ON pv.sku = p.sku AND pv.version_no = p.current_published_version
                WHERE p.sku = %s AND p.sale_enabled IS TRUE AND pv.effective_at <= now()
                LIMIT 1
                """,
                (sku,),
            ).fetchone()
            if row and row.get("cents"):
                return f"R$ {int(row['cents']) / 100:,.2f}/mês".replace(",", "X").replace(".", ",").replace("X", ".")
    except Exception:
        pass
    return PLAN_PRICES_FALLBACK.get(sku, "planos a partir de R$ 49,90/mês")


def _ask_local_llm(lead: dict[str, Any], sku: str, price_label: str, news_hook: str) -> str | None:
    seg_info = TARGET_SEGMENTS.get(lead.get("segment") or "", {})
    aud = seg_info.get("audience_label") or lead.get("entity_kind") or "Equipe Fiscal"
    pains = ", ".join(seg_info.get("pain_points") or ["auditoria XML NF-e 55 e conferencia CBS/IBS/IS"])
    city_txt = f"{lead['city']}/{lead['uf']}" if lead.get("city") else str(lead.get("uf") or "BR")
    prompt = (
        f"Escreva APENAS 1 paragrafo curto (45 a 75 palavras) em portugues do Brasil, tom executivo respeitoso e objetivo, "
        f"sem saudacao nem assinatura, enderecado a '{lead['entity_name']}' ({aud}) em {city_txt}. "
        f"Contexto real: {news_hook}. Dores do perfil: {pains}. "
        f"Apresente o modulo GAIA TAX da GAIA NEMISIS (plano indicado {sku} a {price_label}) para economizar horas na conferencia CBS/IBS/IS e NF-e 55. "
        f"PROIBIDO: 'homologado pela Receita', 'aprovacao garantida', 'economia garantida'."
    )
    payload = {
        "model": "qwen3:8b",
        "stream": False,
        "think": False,
        "messages": [
            {"role": "system", "content": "Especialista comercial B2B da GAIA NEMISIS. Nunca invente fatos ou garantias fiscais."},
            {"role": "user", "content": prompt},
        ],
        "options": {"num_ctx": 2048, "num_predict": 140, "temperature": 0.35},
    }
    try:
        req = urllib.request.Request(
            OLLAMA_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=11) as resp:
            txt = ((json.load(resp).get("message") or {}).get("content") or "").strip()
            if 50 <= len(txt) <= 650 and "homologad" not in txt.lower():
                return " ".join(txt.split())
    except Exception:
        pass
    return None


def generate_personalized_copy(
    *,
    lead: dict[str, Any],
    sku: str,
    plan_display_name: str,
    sales_enabled: bool,
    use_llm: bool = True,
) -> dict[str, str]:
    uf = str(lead.get("uf") or "SP").upper()
    uf_meta = BRAZIL_UFS.get(uf, {"capital": "", "region": lead.get("region") or "Brasil"})
    city = str(lead.get("city") or uf_meta.get("capital") or "").strip()
    loc_label = f"{city}/{uf} ({lead.get('region')})" if city else f"{uf} ({lead.get('region')})"

    seg_key = str(lead.get("segment") or "escritorio_contabil_pequeno_medio")
    seg_info = TARGET_SEGMENTS.get(seg_key, {})
    aud_label = seg_info.get("audience_label") or "Equipe Contabil / Tributaria"
    pains = seg_info.get("pain_points") or ["auditoria XML NF-e 55 e conferencia CBS/IBS/IS"]
    news_hook = _load_latest_news_hook()
    price_label = _lookup_published_price(sku)

    subject = (
        f"GAIA NEMISIS | GAIA TAX para {lead['entity_name'][:48]} ({city or uf}): "
        f"auditoria XML NF-e e simulacao CBS/IBS/IS"
    )

    ai_intro = _ask_local_llm(lead, sku, price_label, news_hook) if use_llm else None
    model_used = "qwen3:8b" if ai_intro else "deterministic_segment_v2"
    intro_para = ai_intro or (
        f"{news_hook} desenvolvemos na GAIA NEMISIS o modulo GAIA TAX voltado exatamente para {aud_label} "
        f"com operacao em {loc_label}, focado em {', '.join(pains)}."
    )

    cnae_line = f" (CNAE publico {lead['cnae']})" if lead.get("cnae") else ""
    src_line = f"Identificamos o contato corporativo publico da {lead['entity_name']}{cnae_line} em {loc_label}"
    if lead.get("website"):
        src_line += f" (referencia: {lead['website']})."
    else:
        src_line += "."

    avail = (
        f"Plano recomendado para sua carteira (~{lead.get('estimated_cnpjs', 1)} CNPJ(s)): {plan_display_name} ({price_label}). "
        f"Planos oficiais publicados de R$ 49,90 a R$ 599,90/mês com contratacao online em https://gaia.lamayoai.com/tax/planos."
        if sales_enabled
        else f"Plano indicado: {plan_display_name}. Os planos estao em etapa de preparacao tecnica no portal GAIA."
    )

    bullets = "\n".join(f"- {p}" for p in pains[:3])
    text_body = (
        f"Ola, equipe da {lead['entity_name']} ({loc_label}), tudo bem?\n\n"
        f"{src_line}\n\n"
        f"{intro_para}\n\n"
        f"Principais recursos ativos no GAIA TAX (Regime Regular CBS, IBS Estadual/Municipal e IS):\n"
        f"- Motor oficial open-source da Receita Federal (Licenca MIT) rodando em ambiente isolado\n"
        f"- Auditoria em lote de XML NF-e modelo 55 (diferenca campo a campo sem inventar CST/cClassTrib)\n"
        f"{bullets}\n"
        f"- Relatorios em PDF auditaveis com hash SHA-256 e gestao multi-CNPJ\n\n"
        f"{avail}\n"
        f"Conhecer o GAIA TAX e simular planos: https://gaia.lamayoai.com/tax\n"
        f"Falar no WhatsApp com a GAIA NEMISIS: https://wa.me/5521975867586\n"
        f"Assistente rapido no Telegram: https://t.me/GaiaNemisisBot?start=tax_pt\n\n"
        "Transparencia: o GAIA TAX e um produto comercial independente da GAIA NEMISIS construido sobre codigo MIT da Receita Federal, "
        "nao homologado pela Receita Federal, e nao substitui a revisao por contador ou advogado tributarista habilitado.\n\n"
        "Primeiro contato consultivo a partir de dados corporativos publicos — zero cobrancas automaticas. "
        "Para nao receber novas mensagens, responda apenas 'parar' que bloquearemos imediatamente.\n\n"
        "Atenciosamente,\nEquipe GAIA NEMISIS · GAIA TAX"
    )

    pain_lis = "".join(f"<li style='margin:4px 0'>{escape(p)}</li>" for p in pains[:3])
    html_body = (
        "<!doctype html><html lang='pt-BR'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
        "<body style='margin:0;background:#f4f6fa;color:#0f172a;font-family:Inter,-apple-system,Segoe UI,Roboto,Arial,sans-serif'>"
        "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='padding:24px 10px;background:#f4f6fa'><tr><td align='center'>"
        "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='max-width:620px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden'>"
        f"<tr><td style='padding:24px 28px;background:#080e1b;color:#ffffff'><p style='margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.14em;color:#5eead4;text-transform:uppercase'>GAIA NEMISIS · GAIA TAX ({escape(uf)})</p>"
        f"<h1 style='margin:0;font-size:21px;line-height:1.25;color:#ffffff'>Inteligência Tributária para {escape(lead['entity_name'])}</h1></td></tr>"
        f"<tr><td style='padding:24px 28px;font-size:15px;line-height:1.65;color:#1e293b'>"
        f"<p style='margin:0 0 12px'>Olá, equipe da <strong>{escape(lead['entity_name'])}</strong> ({escape(loc_label)}).</p>"
        f"<p style='margin:0 0 12px;color:#475569;font-size:14px'>{escape(src_line)}</p>"
        f"<p style='margin:0 0 16px'>{escape(intro_para)}</p>"
        "<div style='margin:16px 0;padding:14px 18px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px'>"
        "<p style='margin:0 0 8px;font-size:12px;font-weight:700;color:#0369a1;text-transform:uppercase'>Entrega prática para seu perfil</p>"
        "<ul style='margin:0;padding-left:18px;font-size:14px;color:#334155'>"
        "<li>Auditoria em lote de até 25 XMLs NF-e 55 com diferença campo a campo (CBS, IBS UF/Mun e IS)</li>"
        f"{pain_lis}"
        "<li>Relatórios PDF com trilha auditável e gestão multi-CNPJ isolada</li>"
        "</ul></div>"
        f"<p style='margin:0 0 18px'><strong>{escape(avail)}</strong></p>"
        "<table role='presentation' cellspacing='0' cellpadding='0'><tr>"
        "<td style='border-radius:999px;background:#0f172a'><a href='https://gaia.lamayoai.com/tax/planos' style='display:inline-block;padding:12px 22px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px'>Conhecer GAIA TAX e Planos</a></td>"
        "<td width='10'></td>"
        "<td style='border-radius:999px;background:#059669'><a href='https://wa.me/5521975867586' style='display:inline-block;padding:12px 18px;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px'>WhatsApp</a></td>"
        "</tr></table>"
        "<p style='margin:18px 0 0;font-size:12px;color:#64748b'>Nota de transparência: produto comercial independente da GAIA NEMISIS desenvolvido sobre o motor open-source da Receita Federal (Licença MIT), não homologado pela Receita Federal. Resultados requerem revisão de contador ou advogado habilitado.</p>"
        "</td></tr>"
        "<tr><td style='padding:14px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b'>Primeiro contato B2B baseado em dados corporativos públicos — zero cobranças. Para encerrar o contato, responda <strong>parar</strong>.</td></tr>"
        "</table></td></tr></table></body></html>"
    )

    return {
        "subject": subject,
        "text_body": text_body,
        "html_body": html_body,
        "availability_note": avail,
        "model_used": model_used,
    }
