# Aritmética da sincronização 2026-12-20

## Inventário comparado

- Arquivos de texto alterados na produção desde 2026-12-18 nos diretórios principais: 35.
- Desses, já batiam por hash com o repositório: 14.
- Diferentes/ausentes e sincronizados: 20.
- Excluído por segredo: 1 (`/opt/gaia-mautic/web/config/local.php`; substituído por template redigido).
- Conta: 14 + 20 + 1 = 35.

## Lambdas

- Lambdas inventariadas: 8.
- Já batiam por hash com o repositório: 7.
- Diferente no `$LATEST` e sincronizada: 1 (portal).
- Conta: 7 + 1 = 8.

## Pacote de restauração

- Documentos/templates novos em `restore-20261220/`: ver manifesto.
- Arquivos de produção novos na árvore: cron Mautic, nginx Mautic, Azure status, OpenHands runner/review, RFB watcher, Pandora One index, 6 units/timers e 2 drop-ins systemd.
- Arquivos de produção atualizados: portal Lambda index/patch/test, marketing engine, portal API, public portal gateway e OpenHands UI.

## Pendente/bloqueado

- Backup externo fora da AWS de bancos/dados/segredos: pendente.
- Schema completo versionado de PostgreSQL/MariaDB: pendente; inventário de bancos/schemas/tabelas incluído.
- Configuração interna dos painéis Mercado Pago/Stripe/Google/Meta/Azure: depende dos painéis oficiais.
- Merge da branch de execução no `master`: decisão do proprietário, não executado.
