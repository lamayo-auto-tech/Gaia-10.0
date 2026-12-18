# Mega Bloco Gaia — pacote único testável (sem deploy)

Preparado 2026-12-17 em paralelo à v11 serializada. **Produção não tocada, nenhum preço novo.**
Base: `../metodo-estrutural-fonte-unica.md`, `../metodo-aws-sair-ciclo-reteste.md`, checklist geral (13✅/3🔄/92⏳), lanes v6.

## Pacote
- `content/pt.json` + `content/en.json` — fonte única de textos, mesmas chaves (build falha se divergir). Semente inicial: expandir com textos aprovados das páginas antes do canary, sem runtime de substituição.
- `content/prices.json` — canônico congelado: Nemesis BRL 0/39.90/79.90/149.90, USD 0/9.90/29.90/79.90; Tax BRL 49.90/99.90/149.90/299.90/599.90, USD 9.90/19.90/29.90/59.90/119.90; quotas e serviços BRL→USD.
- `content/providers.json` — PT=Mercado Pago/BRL (Stripe proibido), EN=Stripe/USD (Mercado Pago proibido).
- `templates/page.html` — 1 seletor PT|EN renderizado, dentro da viewport, link real `?lang=`, ativo distinguível.
- `build.py` — gera `dist/pt|en/*.html` (11 rotas × 2) + `dist/manifest.json` com hash; assertiva de preços/chaves.
- `tests/test_gaia.py` — suite todas rotas PT/EN: seletor=1 e sem rivais, preços canônicos, segregação de provedor, sem resíduos (`Planoo/costmer/e a LGPD/...`), links preservam `lang`. Local ou `BASE_URL=https://gaia.lamayoai.com` somente-leitura.
- `scripts/deploy-serializado.sh` — flock `/tmp/gaia-deploy.lock`, build+testes, dry-run padrão; `--apply` exige `CONFIRM=DEPLOY_GAIA` + `TARGET_DIR` release nova, backup `/root/backup-mega-bloco-*`, troca atômica de symlink, rollback automático se smoke falhar.

## Como testar (sem produção)
```bash
cd ~/workspace/gaia-12h/mega-bloco
python3 build.py && python3 tests/test_gaia.py
bash scripts/deploy-serializado.sh        # dry-run
```

## Ordem de entrada (após v11 liberar)
1. Expandir pt/en.json com textos reais aprovados página a página (home sem tocar bundle 3D).
2. Piloto `/assinaturas` canary rota espelho → Playwright/screenshot → público.
3. Migrar planos→home→tax→cadastro/login→termos/privacidade; cliente/admin/Pandora server-side mesmos JSONs.
4. Remover fix17/18/19 + runtime vN por página migrada; grep final rivais=0.
5. Fase AWS depois: SSM fonte única, CloudFront idioma na cache key, Synthetics canary — ver método AWS.

✅ de checklist só com suite verde + prova visual renderizada; curl sozinho não fecha item visual.
