"""Registro de capacidades tipadas (tax.calculate, tax.review, tax.prospecting) nos 13 agentes existentes."""
from typing import Any

# Exatamente os 13 agentes existentes em agent-registry.mjs (sem criar 14o agente)
EXISTING_13_AGENTS = (
    "CRAWLER",
    "HUNTER",
    "SALES",
    "QUALITY",
    "GUARDIAN",
    "AUTHORIZER",
    "CONNECT",
    "FINANCE",
    "CREATIVE",
    "DEVELOPER",
    "DELIVERY",
    "SUPPORT",
    "WATCHDOG",
)

TAX_CAPABILITIES_BY_AGENT: dict[str, list[dict[str, Any]]] = {
    "CRAWLER": [
        {
            "capability": "tax.prospecting",
            "role": "Coleta estritamente publica B2B (CRC/OAB/dados abertos/sites) para prospeccao contabil/tributaria nacional nas 27 UFs",
            "flag_guard": "TAX_PROSPECTING",
            "forbids_tenant_xml": True,
        }
    ],
    "HUNTER": [
        {
            "capability": "tax.prospecting",
            "role": "Qualificacao B2B por UF/segmento (tax_individual..tax_empresarial) e fit score sem acesso a NF-e de clientes",
            "flag_guard": "TAX_PROSPECTING",
            "forbids_tenant_xml": True,
        }
    ],
    "SALES": [
        {
            "capability": "tax.prospecting",
            "role": "Redacao de rascunho de proposta B2B consultiva alinhada ao catalogo fechado GAIA TAX",
            "flag_guard": "TAX_OUTREACH",
            "forbids_tenant_xml": True,
        }
    ],
    "QUALITY": [
        {
            "capability": "tax.review",
            "role": "Conferencia deterministica de cobertura, arredondamento, origem de campos e rascunhos comerciais",
            "flag_guard": "TAX_WORKSPACE",
        }
    ],
    "GUARDIAN": [
        {
            "capability": "tax.prospecting",
            "role": "Bloqueio de alegacoes regulatorias proibidas, vazamento XML, XSS e opt-out em abordagens B2B",
            "flag_guard": "TAX_OUTREACH",
        },
        {
            "capability": "tax.review",
            "role": "Bloqueio de integracao contra XML malicioso (XXE/ZIP/URL externa), PII e secrets",
            "flag_guard": "TAX_XML",
        },
    ],
    "AUTHORIZER": [
        {
            "capability": "tax.prospecting",
            "role": "Assinatura de estado (draft_only_disabled enquanto flags estiverem false; bloqueio de canais nao autorizados)",
            "flag_guard": "TAX_OUTREACH",
        }
    ],
    "CONNECT": [
        {
            "capability": "tax.prospecting",
            "role": "Despacho controlado somente em canal autorizado e opt-in/opt-out 'parar' verificado",
            "flag_guard": "TAX_OUTREACH",
        }
    ],
    "FINANCE": [
        {
            "capability": "tax.calculate",
            "role": "Reconciliacao de oferta/pedido/cota GAIA TAX segregada do legado GAIA-NEMISIS",
            "flag_guard": "TAX_SALES",
        }
    ],
    "CREATIVE": [
        {
            "capability": "tax.review",
            "role": "Composicao visual de dossies PDF com marca d'agua obrigatoria SIMULACAO / RESULTADO PARCIAL",
            "flag_guard": "TAX_EXPLAIN",
        }
    ],
    "DEVELOPER": [
        {
            "capability": "tax.calculate",
            "role": "Evolucao tecnica controlada da integracao RTC mantendo fallback e zero regressao de testes",
            "flag_guard": "TAX_REGULAR",
        }
    ],
    "DELIVERY": [
        {
            "capability": "tax.review",
            "role": "Entrega privada de PDFs auditaveis com registro de SHA-256 e log de downloads",
            "flag_guard": "TAX_WORKSPACE",
        }
    ],
    "SUPPORT": [
        {
            "capability": "tax.review",
            "role": "Suporte autenticado ao assinante GAIA TAX com protocolo de cancelamento e historico",
            "flag_guard": "TAX_WORKSPACE",
        }
    ],
    "WATCHDOG": [
        {
            "capability": "tax.calculate",
            "role": "Observabilidade de saude/latencia do motor RTC 127.0.0.1:18081 e API 127.0.0.1:18082",
            "flag_guard": "TAX_REGULAR",
        }
    ],
}


def get_tax_agent_registry_metadata() -> dict[str, Any]:
    assert len(TAX_CAPABILITIES_BY_AGENT) == 13
    assert tuple(TAX_CAPABILITIES_BY_AGENT.keys()) == EXISTING_13_AGENTS
    return {
        "schema_version": "gaia-tax-agent-caps-v1",
        "preserves_13_agents": True,
        "new_agent_created": False,
        "agents": TAX_CAPABILITIES_BY_AGENT,
    }


if __name__ == "__main__":
    import json
    import sys
    from pathlib import Path

    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/home/ubuntu/GAIA-NEMISIS-tax/tax/agents/capabilities.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(get_tax_agent_registry_metadata(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"WROTE_CAPABILITIES={out}")
