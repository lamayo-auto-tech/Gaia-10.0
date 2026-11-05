# Operação do produto local 0.2

O ponto de composição funcional é `desktop/service.mjs`: valida o cluster próprio,
abre PostgreSQL só em 127.0.0.1, carrega DPAPI, verifica migrations/checksums,
verifica backup antes do upgrade, inicia pools e serve a UI em porta dinâmica.
`startDesktop.stop()` drena HTTP/pools/processos e encerra apenas o cluster cujo
marcador e data_directory foram verificados. Não adota bancos de outra instalação.

Migration 0001 publicada permanece imutável. O manifest contém 0001 a 0005.
Migrations pendentes são aplicadas em uma transação após backup verificado.
Drift ou schemas de negócio desconhecidos impedem a atualização; não apagam
banco, volumes ou perfil. Falhas de DPAPI pedem recuperação e preservam arquivos.

Antes de atualizar, feche todas as janelas e aguarde o encerramento. Um erro de
cópia do instalador deve ser corrigido reinstalando o mesmo pacote com o app
fechado. Não use o executável histórico M0 após upgrade do schema: sua validação
recusará a versão nova. Rollback do aplicativo exige um plano de restore a partir
do snapshot anterior e das mesmas chaves; não existe downgrade automático.

O backup usa pg_dump/pg_restore PostgreSQL 15.19, distribuídos por
theseus-rs/postgresql-binaries, com SHA256 publicado verificado no download.
O servidor incluído permanece na distribuição Zonky PostgreSQL 15.19 para manter
compatibilidade do cluster existente. Ferramentas completas ficam separadas do
servidor, com suas DLLs e licenças. Não há download de binário na execução do usuário.

Refresh/access tokens são armazenados como HMAC, senhas como Argon2id. Segredos
são AES-GCM. O parser HTTP limita JSON a 64 KiB para comportar os campos em UTF-8. Logs registram request ID/status/evento, sem body, headers, URL com
query, credenciais ou erros nativos brutos. Não publique dumps de ambiente,
arquivos .dpapi, dados PostgreSQL ou backups em issues.

As consultas de provedores usam origens HTTPS fixas, validação TLS normal,
redirects recusados, timeout de 20s e resposta limitada a 2 MiB. Electron net.fetch
usa a rede/proxy do sistema. O renderer não fala diretamente com os provedores.
Falhas geram código seguro. Não há sincronização automática de contas ou métricas.

Contas, integrações e sessões possuem limites; listas de integrações/espaços e
sessões são limitadas a 100. Campanhas/auditoria têm paginação. A busca/seleção de
estado de campanhas filtra os registros carregados; carregue páginas adicionais
para consultar o restante. O limite de IA é diário por usuário/espaço, no fuso do
banco, e pode ser escolhido de 1 a 50. Máximo de saída por pedido: 2048 tokens.
Não oferece garantia de teto financeiro ou disponibilidade externa.

O ambiente de desenvolvimento Docker M0 permanece separado e não é o runtime de
negócio do instalador. Não rode `scripts/migrate.mjs` antigo em um banco já 0005;
use o ciclo de atualização do desktop. Os testes usam diretórios temporários e
um secretStore de teste AES, apenas nas fixtures; produção exige safeStorage/DPAPI.
