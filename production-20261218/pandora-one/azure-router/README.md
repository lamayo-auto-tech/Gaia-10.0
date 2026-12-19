# Roteador Azure GPT — Gaia/Pandora One (Fase 2, cópia isolada)

Estado 2026-12-19: código + testes sintéticos prontos; **sem chave Azure no
servidor** (gate abaixo). Flag `GAIA_AZURE_ENABLED` desligada por padrão —
sem flag/chave, tudo cai no fallback local. Astra 6.3 NÃO está funcionando
(cota East US negada por região); modelo forte alvo é GPT-4o
(pandora-astra-australiaeast, Australia East, Standard 50K TPM).

## Limites (preços/quotas canônicos inalterados)
Free 10 tarefas total · Starter 50/dia · Pro 150/dia · Studio 400/dia ·
Gaia Tax pago 300/dia. Tetos de tokens Azure por plano + teto global diário
de gasto estimado (`GAIA_AZURE_DAILY_SPEND_CAP_USD`, padrão US$ 5/dia).
Ledger SQLite sem conteúdo de mensagem: usuário(hash)/plano/módulo/modelo/
tokens/custo estimado/status/data.

## Gate para ligar (David, fluxo seguro — nunca chave no chat/commit)
1. No portal Azure, recurso `pandora-astra-australiaeast` → Keys and Endpoint.
2. Criar no servidor (Pandora 3) `/opt/pandora-one-azure-isolated-20261219/azure.env`
   com permissão 600, dono root, contendo SOMENTE:
   `AZURE_OPENAI_ENDPOINT=...`, `AZURE_OPENAI_API_KEY=...`,
   `AZURE_OPENAI_DEPLOYMENT=gpt-4o`, `AZURE_OPENAI_API_VERSION=2024-10-21`.
   (Ou autorizar Muse a capturar via login Azure no navegador dele e gravar
   direto nesse arquivo, sem passar pelo chat.)
3. Teste sintético mínimo na cópia isolada com `GAIA_AZURE_ENABLED=1` só no
   processo de teste; conferir ledger/custo.
4. David testa; promoção a produção só com ok dele + backup/smoke/rollback.

## Testes
`python3 test_gaia_model_router.py` — 9 testes: flag off, sem chave, Azure
sintético, erro→fallback, teto global, quota Free, teto tokens/plano,
quotas canônicas, ledger sem conteúdo/chave.
