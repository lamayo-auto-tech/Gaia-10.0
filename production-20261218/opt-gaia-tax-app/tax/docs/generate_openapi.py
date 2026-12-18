"""Gera especificacao OpenAPI 3.0.3 do modulo GAIA TAX em tax/docs/openapi-gaia-tax-v1.json."""
import json
from pathlib import Path
import sys


def build_openapi() -> dict:
    return {
        "openapi": "3.0.3",
        "info": {
            "title": "GAIA TAX API",
            "version": "1.0.0",
            "description": "API modular isolada GAIA TAX para calculo CBS/IBS/IS, auditoria NF-e 55, precos versionados, cobrança segregada e prospeccao B2B nacional.",
        },
        "servers": [{"url": "http://127.0.0.1:18082", "description": "Loopback privado Pandora 3"}],
        "paths": {
            "/health": {"get": {"summary": "Healthcheck e flags do GAIA TAX", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/plans": {"get": {"summary": "Catalogo fechado dos 5 planos GAIA TAX", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/agents": {"get": {"summary": "Capacidades tipadas registradas nos 13 agentes existentes", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/orgs": {
                "get": {"summary": "Lista organizacoes do usuario autenticado", "responses": {"200": {"description": "OK"}}},
                "post": {"summary": "Cria organizacao e membership owner", "responses": {"201": {"description": "Criado"}}},
            },
            "/api/tax/v1/orgs/{org_id}/companies": {
                "get": {"summary": "Lista CNPJs do tenant", "responses": {"200": {"description": "OK"}}},
                "post": {"summary": "Cadastra CNPJ validado respeitando cota", "responses": {"201": {"description": "Criado"}}},
            },
            "/api/tax/v1/orgs/{org_id}/memberships": {"post": {"summary": "Gerencia papeis e revogacao por org", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/orgs/{org_id}/usage": {"get": {"summary": "Resumo de consumo e limites do ciclo", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/orgs/{org_id}/simulate": {"post": {"summary": "Calculo manual via RtcAdapter", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/orgs/{org_id}/xml-batches": {"post": {"summary": "Envio seguro de lote NF-e 55", "responses": {"202": {"description": "Enfileirado"}}}},
            "/api/tax/v1/orgs/{org_id}/runs/{run_id}": {"get": {"summary": "Detalhes, itens, achados e pareceres", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/orgs/{org_id}/runs/{run_id}/reviews": {"post": {"summary": "Registra parecer humano profissional", "responses": {"201": {"description": "Criado"}}}},
            "/api/tax/v1/orgs/{org_id}/runs/{run_id}/reports": {"post": {"summary": "Gera PDF rastreavel multipagina", "responses": {"201": {"description": "Criado"}}}},
            "/api/tax/v1/orgs/{org_id}/reports/{report_id}/download": {"get": {"summary": "Download privado auditado do PDF", "responses": {"200": {"description": "PDF"}}}},
            "/api/tax/v1/orgs/{org_id}/offers": {"post": {"summary": "Congela oferta de preco versionada", "responses": {"201": {"description": "Criado"}}}},
            "/api/tax/v1/orgs/{org_id}/orders": {"post": {"summary": "Cria pedido a partir da oferta congelada", "responses": {"201": {"description": "Criado"}}}},
            "/api/tax/v1/orgs/{org_id}/orders/{order_id}/cancel": {"post": {"summary": "Cancela assinatura emitindo protocolo", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/webhooks/mercadopago": {"post": {"summary": "Receptor HMAC em tempo constante e inbox idempotente", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/admin/prices": {"get": {"summary": "Catalogo e historico administrativo de precos", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/admin/prices/drafts": {"post": {"summary": "Cria rascunho de preco", "responses": {"201": {"description": "Criado"}}}},
            "/api/tax/v1/admin/prices/drafts/{draft_id}/publish": {"post": {"summary": "Publica versao imutavel em UTC + America/Sao_Paulo", "responses": {"200": {"description": "Publicado"}}}},
            "/api/tax/v1/admin/prospecting/matrix": {"get": {"summary": "Matriz nacional de 27 UFs e fontes B2B", "responses": {"200": {"description": "OK"}}}},
            "/api/tax/v1/admin/prospecting/leads": {"post": {"summary": "Qualifica lead contabil/tributario nacional", "responses": {"201": {"description": "Qualificado"}}}},
            "/api/tax/v1/admin/prospecting/outreach-drafts": {"post": {"summary": "Gera rascunho comercial sem envio externo", "responses": {"201": {"description": "Gerado"}}}},
        },
    }


def main() -> None:
    out_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/home/ubuntu/GAIA-NEMISIS-tax/tax/docs/openapi-gaia-tax-v1.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(build_openapi(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"WROTE_OPENAPI={out_path}")


if __name__ == "__main__":
    main()
