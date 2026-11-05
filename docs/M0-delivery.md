# Entrega M0 — Fundação local

Este relatório preserva as evidências da entrega inicial em Docker Compose.
A distribuição Windows posterior, sem instalação separada de Docker/Node, está
descrita em [windows-desktop.md](windows-desktop.md).

M0 entrega uma base operacional real com React/TypeScript, Express, PostgreSQL,
pg-boss e HTTPS local em Docker Compose. A interface consulta a disponibilidade
da API e das dependências. Não há dados financeiros, campanhas ou autenticação
simulados. O trabalho encerra neste marco; M1 depende de “PRÓXIMO MARCO”.

## Snapshot e arquivos completos

Base: `e829c5eddd3c370d2619b3b89ec420ac0d8569df` da branch `work`.
As alterações M0 estão no checkout, sem commit, push ou deploy remoto.
O diretório de entrega `/workspace/gaia-review/M0` contém:

- `source-M0.tar.gz`: árvore completa de fontes/configuração/testes da entrega.
- `complete-files-M0.md`: conteúdo integral dos arquivos textuais criados/alterados.
- `changes-M0.json`: inventário individual de arquivos criados/alterados/removidos.
- `base-e829c5e.tar`: snapshot Git anterior preservado para revisão.
- `runtime-evidence.json`: hashes, versões, imagens e fronteiras dos serviços.
- `legacy-recovery-evidence.json`: restore isolado do backup legado e contagens.
- `dependency-audit.json`: auditoria do lockfile final.
- `SHA256SUMS`: checksums dos artefatos de entrega.

Os artefatos de fontes não incluem `.local`, senhas, chaves, dumps, dependências
instaladas ou relatórios de navegador. Arquivos binários preservados, como o logo,
estão no tar; o documento de arquivos completos identifica esses casos.

## Mudanças e migração

O lockfile representa os dois workspaces e é instalado por `npm ci`. A API usa
entrypoint ESM compilado, configuração validada antes de escutar, tempos de espera
limitados e shutdown. O contrato OpenAPI 3.1 valida respostas e gera o cliente.
Falhas usam Problem Details; readiness consulta versão/checksum e schema pg-boss.

A migration `0001_foundation.sql` cria ledger, kill switch inicial ativado e
heartbeats, com papel de aplicação sem privilégios administrativos. O runner
instala o schema técnico da versão fixada de pg-boss e registra sua versão 46.
Reaplicar reconhece a instalação sem reescrever SQL. Checksum alterado, tabelas
legadas ou schema de fila desconhecido bloqueiam a adoção automática.

API, worker e scheduler compartilham imagem compilada. Os dois processos
conectam-se ao broker e emitem heartbeats reais; não executam tarefas de negócio.
PostgreSQL e API não têm porta publicada. Somente o frontend HTTPS é publicado
em loopback. As imagens base são fixadas por digest; o runtime da aplicação usa
usuário sem privilégios, filesystem somente leitura e capacidades removidas.

Foram retirados backend serverless divergente, seeds, contas previsíveis,
criptografia reversível no navegador, dashboards/voz/admin/demo e resultados
fabricados. Esses arquivos permanecem recuperáveis no snapshot anterior; não
foram apagados registros existentes de banco. A rastreabilidade individual dos
140 achados está em [M0-traceability.md](M0-traceability.md).

## Comandos executados e critérios de aceite

| Critério                              | Evidência                                                                                            | Resultado                                                          |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Instalação congelada                  | `npm ci --no-audit --no-fund`, inclusive no instalador reutilizável e nas imagens                    | Passou, exit 0                                                     |
| Contrato sem drift                    | `npm run contracts:check` em `npm run check`                                                         | Passou, exit 0                                                     |
| Tipagem, lint e build                 | `npm run check`                                                                                      | Passaram, exit 0                                                   |
| Unitários e contrato                  | `npm test`, incluído em `check`                                                                      | 11 passaram; 0 falhas, 0 ignorados                                 |
| Formatação                            | `npm run format:check`                                                                               | Passou, exit 0                                                     |
| Imagem compilada e composição         | `docker compose --env-file .local/runtime.env build api frontend`; start helper                      | Passaram; API/worker/scheduler/frontend/banco saudáveis            |
| Integração real                       | `npm run test:stack` → `test:integration`                                                            | 8 passaram; 0 falhas, 0 ignorados                                  |
| Navegador HTTPS                       | `npm run test:stack` → `test:e2e`                                                                    | 3 passaram; 0 falhas, 0 ignorados                                  |
| Config ausente falha antes de escutar | Processo compilado sem DATABASE_URL                                                                  | Exit não zero confirmado no teste                                  |
| Indisponibilidade e recuperação       | Banco apenas do projeto de teste interrompido/reiniciado                                             | UI de erro e readiness 503; recuperação para 200                   |
| Parser e contrato de erro             | JSON inválido, payload excessivo, rota ausente, método inválido                                      | 400/413/404/405 em Problem Details                                 |
| Drift e migração conservadora         | Checksum alterado e bases isoladas com schema legado/fila desconhecida                               | Recusa explícita; dados preservados                                |
| Permissões de aplicação               | DML gaia_app, sem superuser/BYPASSRLS/CREATEDB/CREATEROLE; tentativas DDL e alteração do kill switch | Operações não autorizadas recusadas                                |
| Broker real                           | Job criado, obtido e concluído no PostgreSQL isolado                                                 | Passou; handler existe somente no teste                            |
| Recuperação                           | Dump autenticado, restore em banco novo; corrupção/chave errada recusadas                            | Passou sem selecionar o original como destino                      |
| Preservação do banco anterior         | Backup cifrado de 7.311 bytes; restore em nova base; comparação das quatro tabelas                   | users=1, campaigns=0, metrics=0, logs=0 em ambas; original intacto |
| Reinício com persistência             | Stop/up da stack M0 sem apagar volumes; comparação do ledger                                         | Readiness recuperada, ledger idêntico                              |
| Logs                                  | Conteúdo dos serviços comparado às senhas configuradas e a URLs de conexão                           | Nenhuma ocorrência; valores não impressos                          |
| Anti-simulação                        | Scanner contextual de fonte/SQL/scripts e bundles compilados                                         | Passou; padrões conhecidos não encontrados                         |
| Dependências                          | `npm audit --json` sobre lockfile final                                                              | 0 avisos conhecidos na consulta desta entrega                      |
| CI                                    | `.github/workflows/ci.yml` executa instalação/checks/imagens/integração/E2E com exit fiel            | Configurado; execução remota não realizada                         |

Os testes usaram PostgreSQL, imagens finais e Chromium instalado no host.
HTTPS permaneceu validado com CA específica do projeto, sem ignorar erros TLS.
O job de CI instala Chromium do Playwright; esse caminho não foi executado no
GitHub nesta sessão. A cobertura de domínio/policy engine é **N/A no M0**, pois
esses módulos ainda não existem; nenhuma porcentagem fictícia é apresentada.

## Operação e ambiente reutilizável

Instalação e início estão em [README.md](../README.md). Os helpers verificados
`/workspace/gaia-setup/install-gaia.sh` e `start-gaia.sh` usam o novo fluxo local,
sem contas seed, instalações sem lock ou AWS. Helpers anteriores foram arquivados
fora do checkout. `/workspace/aws-setup/STATUS.md` marca o setup AWS como histórico
supersedido; o marketplace/plugin global não foi removido.

O rascunho do ambiente foi salvo com instalação/início locais e retirada dos cinco
destinos customizados AWS. Demais configurações foram preservadas. Salvar esse
rascunho não publica o ambiente: revisar/salvar nas configurações e publicar é uma
etapa do produto, ainda não executada. Nenhum login ou serviço AWS foi utilizado
para o M0. A skill usada nessa configuração é
`cloud-environment-onboarding:setup`, em
`skill://plugin_connector_1p_ed5feb9070a08191b08c81c47947bc16/setup/SKILL.md`.

## Limitações e retorno operacional

M0 não implementa login, workspace/RLS, cofre, campanhas, ingestão, publicação,
políticas de gasto, Gemini, WhatsApp, voz, PWA ou passkeys. Suas rotas não existem;
o frontend apresenta apenas a fundação. Não há certificação de produção ou de
segurança do produto completo. Adoção de dados/identidades legados exige plano
de transformação e os próximos marcos; não se infere que conta seed seja owner.

O backup manual limita o dump a 128 MiB e comandos a 120 segundos. Backup/chave
estão protegidos localmente, mas não foi homologada segunda mídia nem recuperação
fora deste host. Agendamento/retenção/RPO/RTO pertencem a M7b. O banco interno usa
rede Docker local sem TLS; HTTPS de acesso usa CA local. Logs operacionais não
substituem auditoria durável de decisões/ações. Scanner e auditoria npm têm os
limites descritos em seus contratos, sem garantia de ausência de toda falha.
O script `check` roda o scanner depois do build, para examinar também o bundle
recém-gerado em uma execução limpa de CI.

Para parar, use `npm run local:down`, que preserva volumes. Não use `down -v` ou
reset. A recuperação é sempre em base nova; veja
[migration-runbook.md](migration-runbook.md) e [operations.md](operations.md).
Não reinicie o backend legado junto da nova aplicação como rollback automático:
seus riscos auditados continuam existindo. O snapshot anterior serve à inspeção
e a um plano de recuperação explícito, preservando os dois conjuntos de dados.
