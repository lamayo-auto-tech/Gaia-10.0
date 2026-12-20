# Gaia — pacote de restauração 2026-12-20

Este diretório registra o estado verificado em leitura em 2026-12-20 para reconstruir Gaia Nemesis, Gaia Tax e Pandora One se a Pandora 3/AWS ficar indisponível.

## O que este pacote contém

- `ARQUITETURA.md`: componentes, fluxos e dependências.
- `MERCADO-PAGO.md`: prioridade de restauração do checkout PT/BRL, webhooks, SKUs, entitlement, cotas e reconciliação.
- `INVENTARIO-AWS-AZURE.md`: recursos e configurações não secretas verificadas.
- `VARIAVEIS-E-SEGREDOS.md`: nomes de variáveis e onde cada segredo deve ser recriado, sem valores.
- `RUNBOOK-RESTAURACAO.md`: ordem prática de reconstrução e testes.
- `LACUNAS-E-BACKUPS.md`: o que o Git não resolve sozinho.
- Arquivos de produção diferentes/ausentes foram aplicados diretamente em `production-20261218/`, após varredura de segredos.
- `MANIFESTO-SHA256.txt`: hashes dos arquivos sincronizados neste pacote.

## Regras

- Não colocar token, senha, chave privada, cookie, dado de cliente, dump de banco ou arquivo `.env` real neste repositório público.
- Restaurar segredos somente por cofre/SSM/Secrets Manager/Azure Key Vault ou painel oficial do provedor.
- PT/BRL usa Mercado Pago. EN/USD usa Stripe. Não trocar provedor por idioma.
- Não declarar restauração pronta sem backup externo de bancos/dados e sem teste de login, checkout, webhook, entitlement e cota.

## Base de código

- Branch de execução: `feat/gaia-lote-execucao-20261220`.
- Árvore histórica de produção: `production-20261218/`.
- Este pacote complementa a árvore histórica com diferenças verificadas em 2026-12-20 e documentação operacional.
- O `master` não deve ser considerado fonte completa de produção enquanto a branch de execução não for mergeada por decisão do proprietário.
