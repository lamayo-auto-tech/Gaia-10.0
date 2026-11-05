# Migração 0001 e preservação

M0 aceita banco vazio ou instalação 0001 reconhecida com checksum e versão de fila
iguais. Antes de qualquer DDL, adquire advisory lock de sessão e procura tabelas
legadas em schemas de usuario. Se existirem, retorna
`LEGACY_DATABASE_REQUIRES_ADOPTION_PLAN`, sem criar a fundação ou modificar dados.
Schema gaia_m0 sem ledger é rejeitado. Drift de checksum/versão é erro fatal.

0001 cria somente ledger, kill switch inicial true e heartbeats operacionais,
mais schema técnico pg-boss 12.38.0. Não adota users/campaigns, não apaga dados e
não modifica os SQLs antigos em bancos já criados. A instalação do schema vendor
tem lock/transação próprios. Schema pgboss sem ledger M0 reconhecido é
rejeitado como UNRECOGNIZED_QUEUE_SCHEMA, inclusive após uma instalação parcial.
Preserve esse estado e diagnostique com plano de recuperação; não adote uma fila
de outro sistema ou apague o schema para forçar instalação. Não há tráfego de aplicação antes de
concluir o ledger. Não se promete uma única transação para toda inicialização de
cluster/roles/vendor e fundação.

Os arquivos SQL publicados não são reescritos após aplicação. Mudar a migration
0001 para contornar drift em banco existente não é um upgrade suportado. Use nova
migration versionada em marco autorizado. A conta gaia_migrator do cluster local
é administrativa; gaia_app não é membro do owner e recebe apenas DML necessário.
Futuras filas são criadas pelo papel de migração, não mediante DDL livre do worker.

Migrations no Compose:

```sh
docker compose --env-file .local/runtime.env run --rm migrate
```

O script npm `migrate` também pode ser usado com `MIGRATION_DATABASE_URL` e
`GAIA_APP_PASSWORD` injetados por mecanismo seguro no ambiente. Não passe segredo
em argumentos nem imprima env. O comando acima injeta esses valores no container
de migração a partir do arquivo privado.

Para dados existentes: inventariar origem, preservar backup autenticado, restaurar
isolado, verificar contagens e planejar ownership/rotação de segredos. Adoção dos
dois schemas legados pertence a M1/M2 conforme o plano de dados aprovado; não
inferir que conta seed é owner legítimo. Não usar nome/idade de campanha para
decidir que um registro real pode ser apagado.

O projeto Compose novo possui volumes próprios. O banco de onboarding anterior
permanece separado. Não executar `down -v`, rm de bind, DROP de banco original ou
reset para resolver incompatibilidade. Em falha, preservar os dois estados,
diagnosticar código/SQLSTATE redigido e preparar roll-forward/restore aprovado.
