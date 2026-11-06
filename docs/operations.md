# Operação de M0

## Inicialização e fronteiras

Execute os scripts na raiz. `npm run local:init` gera segredos apenas se ausentes;
não leia ou compartilhe o arquivo `.local/runtime.env`. Nunca copie `.env.example`
com senhas vazias para um servidor supondo que isso configure uma credencial.

`npm run local:up` compila as imagens fixadas por digest e inicia banco → migrate
→ API/worker/scheduler → frontend. Migração falha em banco legado não reconhecido;
API valida dependências antes de abrir a porta. Worker/scheduler verificam a fila
real e atualizam heartbeats; ainda não há handlers/schedules de marketing.

O usuário da aplicação não é superuser, não cria schema/tabelas e não muda o kill
switch operacional. A identidade de migração é separada e não entra no ambiente
de API/worker/scheduler. Em M0 só existem dados operacionais; usuários/workspaces
e RLS de negócio pertencem a M1, não são declarados implementados aqui.

O PostgreSQL interno usa conexão local sem TLS, explicitamente configurada; URLs
externas e opções de SSL na URL são rejeitadas pela API. Nenhuma exceção de CA ou
`rejectUnauthorized:false` é usada. O HTTPS externo local usa CA própria. NSS não
é automaticamente a loja de Firefox/Windows; importe a CA pública na loja
apropriada se usar outro navegador. Não importe chave privada de CA em clientes.

## Health e falhas

Readiness consulta versão e checksum 0001, mais a versão pg-boss persistida na
aplicação da migration. Falha de banco é 503, não “conectado”. Liveness não faz
essa promessa. Health de worker/scheduler requer heartbeat recente da própria
instância. HTTP/DB têm limites de espera; SIGTERM drena servidor/pool com prazo.

Logs da aplicação só admitem campos operacionais; não registram body, URL com
query, string de conexão ou erro bruto. O proxy não tem access log de URI com
credenciais OAuth. Logs Docker têm rotação. Não publique `docker inspect`,
`docker compose config` ou env completo: ferramentas de administração podem
conter valores secretos mesmo quando a aplicação não os imprime.

Mantenha volumes em reinícios. Certificados persistem nos volumes Caddy. Se uma
CA mudar, `local:trust` recusa substituir um alias diferente silenciosamente;
revise o motivo e remova somente o alias antigo criado por este projeto, se
autorizado. O trust pode ser desfeito com `certutil -D -n 'GAIA M0 local' -d
sql:DIRETORIO_NSS` na loja correspondente; o diretório real depende do usuário.

## Backup manual autenticado

```sh
npm run backup -- --container gaia-m0-postgres-1 --database gaia_m0 --user gaia_migrator --destination .local/backups --key-file .local/backup.key
```

O comando imprime o caminho do arquivo, não dados/segredo. Escolha explicitamente
o arquivo retornado para o restore:

```text
npm run restore -- --container gaia-m0-postgres-1 --user gaia_migrator --file CAMINHO_RETORNADO_PELO_BACKUP --key-file .local/backup.key
```

`CAMINHO_RETORNADO_PELO_BACKUP` é um argumento a substituir, não um arquivo
distribuído pelo projeto. A ferramenta não aceita nome de banco de destino:
sempre cria `gaia_restore_` seguido de UUID. Verifica checksum e autentica todo o
dump antes de criar a base, sem gravar plaintext em arquivo. Usa pg_restore com
erro fatal, sem owner/ACL do banco original. Uma falha de restore deixa a base
isolada para inspeção; nunca tenta apagar/restaurar o original.

M0 limita o dump plaintext a 128 MiB, com limite de tempo de 120 s por comando.
Isso permite autenticar todo o conteúdo antes de executar restore. Um banco
maior falha explicitamente; não truncar nem declarar backup concluído. Streaming
em formato autenticado por blocos, agendamento e retenção pertencem a M7b.

Proteja a chave em arquivo de 32 bytes com permissão 0600 e a pasta de backups 0700. A chave não fica dentro do backup. Faça cópia recuperável da chave e dos
backups em mídia independente; a pasta no mesmo disco não protege falha do disco.
Checksum/criptografia não provam restore: execute em base isolada e confira
schema, contagens, constraints e consultas aplicáveis ao banco preservado.

## Escopo de recuperação

Nenhum script de M0 executa restore sobre o banco selecionado para dump. O dump é
snapshot consistente do PostgreSQL; credenciais/sessões ou efeitos externos de
uma implantação futura exigirão reconciliação antes de reativar workers. Não há
RPO/RTO de produção prometido. O ensaio automatizado é evidência do caso testado,
não certificação de recuperação de qualquer volume/dado.

## E2E e confiança local

`npm run test:stack` usa os containers com label do projeto `gaia-m0-test`.
Precisará das portas 8444 e 55432 livres; não encerra processos desconhecidos.
Ele cria configuração própria privada, retém volumes e adiciona somente a CA de
teste sob o alias `GAIA M0 test` às lojas NSS do usuário. Node recebe essa CA por
`NODE_EXTRA_CA_CERTS`; Chromium usa sua loja de confiança. Nenhum
`ignoreHTTPSErrors`, `--insecure` ou bypass de validação TLS é utilizado.

Para usar o Chromium empacotado pelo Playwright em CI, defina
`PLAYWRIGHT_USE_BUNDLED_BROWSER=1` após instalar esse browser. No host local o
script prefere Chromium/Chrome instalado, ou `CHROMIUM_EXECUTABLE_PATH`.
