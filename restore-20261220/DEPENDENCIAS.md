# Dependências de restauração

## Sistema e runtime conhecidos

- Ubuntu na Pandora 3.
- nginx.
- PostgreSQL 16.
- MariaDB 10.11.14 para Mautic.
- PHP 8.3.6 FPM para Mautic 5.2.12.
- Python 3.12 nas Lambdas principais e Python 3.13 nas Lambdas Stripe ingress.
- Node.js para cliente/auth/serviços JavaScript.
- Ollama para modelos locais e fallback.
- fail2ban, cron, systemd timers, certbot/ACM conforme superfície.

## Bibliotecas e serviços de código

- Python: biblioteca padrão extensa, `boto3` nas Lambdas, PostgreSQL via módulos `pg` do projeto, JWT, SQLite em componentes locais.
- JavaScript/TypeScript: dependências declaradas em `package.json`, `client/package.json` e `server/package.json`.
- Mautic: dependências Composer da versão 5.2.12; não versionar `vendor/` nem `local.php` real.
- Gaia Tax: motores oficiais Receita e dependências declaradas na árvore `production-20261218/opt-gaia-tax-app/`.

## Modelos locais conhecidos

- `qwen3:4b-instruct-2507-q4_K_M`
- `pandora-one:ag1.5b`
- `qwen2.5vl:7b`
- `pandora-one:1.5b`
- `qwen2.5:1.5b`

Modelos são artefatos grandes e devem ser restaurados por backup/registry, não pelo Git.

## Verificação pós-restauração

- Versões de Python, Node, PHP, PostgreSQL, MariaDB e nginx.
- Serviços systemd ativos e timers.
- Health de Tax RTC/DANFSe, portal, Pandora One, voz, imagem e Mautic.
- Webhooks test Mercado Pago/Stripe/WhatsApp.
- Envio interno SES/Azure Email e descadastro Mautic.
