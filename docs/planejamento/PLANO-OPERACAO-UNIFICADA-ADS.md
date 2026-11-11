# GAIA — plano técnico de operação unificada de campanhas Ads

**Data:** 11 de novembro de 2026. **Tipo:** plano de implementação e transferência de contexto. **Estado:** planejamento; não comprova implementação das propostas abaixo.

**Objetivo solicitado:** o GAIA deve criar, publicar, operar e acompanhar campanhas reais nas plataformas conectadas, oferecendo um dashboard unificado com comandos, métricas e controle de gastos tão atualizados quanto as APIs efetivamente permitirem. Nenhum resultado fictício pode ser usado para preencher uma lacuna de integração.

> Baseline examinado: `bd17bafb7273c82aff2c39fe41f6a4d108640277`, branch `feature/gaia-0.7-reconstrucao`, produto 1.1.0, schema 0011. Este plano acrescenta documentação, não essas funcionalidades ao executável. A continuação deve verificar o HEAD remoto e tratar os desenhos marcados como PROPOSTA como trabalho pendente.

## 1. Como usar este documento em outro chat

1. Abrir um ambiente ativo com `keday49c/Gaia-10.0` na branch `feature/gaia-0.7-reconstrucao`.
2. Ler `AGENTS.md`, este plano, `docs/continuidade/ESTADO-ATUAL.md` e `docs/ads/CONEXOES-1.1.0.md`.
3. Conferir branch, HEAD, alterações locais e migrations antes de executar qualquer instalação ou edição.
4. Usar o checkout isolado existente. Não criar worktree, resetar dados, apagar volumes ou sobrescrever alterações do usuário para preparar a tarefa.
5. Revalidar as afirmações sobre código quando o HEAD divergir do baseline. Os números de testes registrados não se transferem automaticamente para código novo.
6. Começar pelo próximo item não concluído do backlog, conservando seus IDs. Atualizar situação, evidência e riscos em cada checkpoint.
7. Não transformar este plano em uma alegação de que nove publicadores já existem. Conexão, publicação, entrega e cobrança são capacidades distintas.

O roteiro curto com um prompt copiável está em [RETOMAR-OPERACAO-ADS.md](../continuidade/RETOMAR-OPERACAO-ADS.md).

## 2. Requisitos do usuário que devem persistir

- Credenciais e autorizações pertencem a cada usuário/cliente do GAIA. Não exigir a conta pessoal de anúncios do mantenedor para implementar o código.
- Desenvolver o máximo viável de integrações, habilitando operações específicas somente quando houver código e contrato correspondente.
- Criar e operar campanhas, não se limitar a cadastrar tokens ou listar contas.
- Unificar contas, campanhas, ações, métricas e gastos, inclusive recursos criados fora do GAIA quando a API e a autorização permitirem descobri-los.
- Mostrar dados reais, estado de cobertura e horário de atualização. Não fabricar números, curvas, contas, campanhas, aprovações, publicação ou sucesso.
- Separar falhas e detalhes internos da experiência cotidiana. O usuário recebe orientação compreensível; diagnóstico técnico fica no suporte.
- Usar a marca GAIA e versões convencionais. Não exibir “Versão Final”, nomes de testes ou marcos internos no instalador e fluxo normal.
- Salvar checkpoints no GitHub e manter README, continuidade, download, recursos entregues e roadmap coerentes com a implementação.
- Preservar React, TypeScript, Express, PostgreSQL, Electron, cofre e dados existentes. Não trocar de stack nem provisionar AWS como consequência implícita deste plano.

## 3. Identidade exata da entrega existente

| Item                                        | Valor confirmado no registro da entrega                              |
| ------------------------------------------- | -------------------------------------------------------------------- |
| Versão do produto                           | 1.1.0                                                                |
| HEAD examinado para este plano              | `bd17bafb7273c82aff2c39fe41f6a4d108640277`                           |
| Código usado para compilar o instalador     | `429d4aba6803f1d71a9b74d4572ef9a4b5ceb85b`                           |
| Commit que contém o instalador              | `e93ccebb5a9835813b97e0df063834e3e5c1c56a`                           |
| Arquivo                                     | `gaia-1.1.0-windows-x64.exe`                                         |
| Tamanho                                     | 154.425.109 bytes                                                    |
| SHA-256                                     | `36a3f3333a3a7f0ecce8c896de55a34b5e4b186139e8043ccf97dc933a02f7c0`   |
| Schema nativo                               | 0011                                                                 |
| README principal atualizado                 | `083b7b348caaf9a1bdbe79d7574edf6f5d3c6d80`, somente README na master |
| Assinatura digital                          | Ausente no pacote registrado                                         |
| Execução do pacote no Windows               | Não confirmada nesta entrega                                         |
| Homologação com contas reais dos provedores | Não realizada nesta entrega                                          |

[Instalador existente](https://github.com/keday49c/Gaia-10.0/blob/e93ccebb5a9835813b97e0df063834e3e5c1c56a/gaia-1.1.0-windows-x64.exe). Origem e verificações: [installer-gaia-1.1.0.json](../installer-gaia-1.1.0.json).

**Atenção à master:** a página principal recebeu um README novo; o código histórico da master não foi integrado à branch atual. Clonar a master e seguir este plano sem selecionar a branch correta produz outra base de código.

## 4. Linguagem de evidência e regra de não simulação

Usar as seguintes categorias nos relatórios de engenharia:

| Categoria                            | O que comprova                                                           | O que não comprova                                                        |
| ------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Implementado no código               | Há um caminho executável até uma API/DB real                             | Acesso concedido a qualquer conta ou operação aceita pelo provedor        |
| Testado automaticamente              | Os cenários registrados passaram com dependências/transportes declarados | Resultado em uma conta real quando o provedor foi substituído por fixture |
| Verificado com conta real autorizada | A operação indicada teve evidência externa sanitizada                    | Todas as contas, formatos, moedas, regiões ou situações futuras           |
| Não observado / não coletado         | Não há evidência suficiente                                              | Zero gasto, zero conversão, falha definitiva ou sucesso                   |
| Resultado incerto                    | Uma escrita pode ter sido aceita sem confirmação conclusiva              | Liberação de reserva ou autorização para repetir a criação                |
| Proposto neste plano                 | Desenho e tarefas futuras                                                | Recurso entregue no instalador 1.1.0                                      |

Regras de produção:

- Dados de negócio apresentados como observados precisam de origem, identidade, período e evidência de coleta persistida.
- Ausência de uma API, campo ou permissão gera indisponibilidade explícita. Não existe fallback para dados de demonstração.
- Uma resposta HTTP 200 precisa de validação semântica; APIs podem retornar erro no corpo com status 200.
- Testes podem usar fixtures isoladas. Elas não entram no transporte de produção, no pacote ou em uma opção de “modo real” que apenas altera rótulos.
- Um scanner de padrões é uma proteção auxiliar. `scripts/check-no-simulation.mjs` declara que não é uma prova de correção; sua aprovação não garante inexistência de todo erro ou dado enganoso.
- Valores nulos e estados incompletos devem chegar à interface. Não preencher gráficos com números aleatórios, tendências artificiais ou linhas interpoladas apresentadas como medição.
- Estimativa, previsão e simulação de cenário, se algum dia aprovadas, precisam ser áreas separadas com rótulo explícito e nunca alimentar o valor de gasto observado ou o motor financeiro como se fossem fatos.

## 5. O que já foi feito

### 5.1 Fundação e produto local

- Workspaces, contas locais, sessões, papéis, RBAC/RLS, auditoria e armazenamento de credenciais cifradas.
- Aplicativo Electron que inicia PostgreSQL 15 local, migrations, API e worker do produto; não depende de Docker instalado no computador do usuário.
- Backup, verificação de restauração, exportação portátil e proteção dos dados em atualizações. Migrations antigas são preservadas por checksum.
- Build com dependências/artefatos fixados, TLS e SHA-256 verificados, checkpoint Git limpo e manifesto do executável.
- Scripts de preparação da nuvem, documentação de continuidade e publicação Git/LFS com download remoto conferido.

### 5.2 Campanhas e operação existentes

- Campanhas locais e `CampaignBlueprint`, rascunhos, revisões e duplicação/arquivamento.
- `Plans`, `Execution`, `Advertising`, `PlatformResources`, `Resources`, `Media`, `Metrics`, `Policies`, `Decisions` e `AutomaticCampaigns`.
- Caminhos de código para Google Search e Meta em formatos limitados, criação pausada, ativação, pausa, orçamento e coleta de métricas.
- Aprovação vinculada a versões, sessão/ator e hash do payload; job persistente, etapas, lease e heartbeat.
- Reutilização de etapas confirmadas, resultado incerto após escrita ambígua e cancelamento antes do início.
- Limites de orçamento configurado por workspace, campanha, plataforma/conta/moeda e parada de novas ações.
- IDs locais de destinos e seleção explícita de destinos para parte dos controles. A publicação continua mais agregada que o desenho pretendido.
- IA/voz para propostas e recomendações, sujeitas a schemas, limites e aprovações; não considerar texto da IA uma confirmação externa.

### 5.3 Ampliação 1.1.0

- TikTok, Spotify, Pinterest, Microsoft Advertising, LinkedIn, Snapchat e Amazon Ads entraram em `ProviderSecret`, OpenAPI, formulários, cofre, consulta e desconexão.
- `ad-connections.ts` executa consultas de leitura, com hosts HTTPS fixos, headers de autenticação, timeout, validação de resposta/ID e limite de tamanho.
- Alguns serviços consultam uma conta cujo ID o usuário informa; não existe descoberta universal de todas as contas.
- IDs inteiros grandes são preservados sem arredondamento no parser dos provedores.
- Migração 0011 amplia os provedores permitidos em conexões. Ela não amplia o motor de campanhas nem as tabelas de execução remota.
- Instalador/interface usam GAIA; cartões técnicos de SDK foram retirados do fluxo de Conexões. Mensagens externas são traduzidas para orientações controladas; falhas de página têm tela HTML de orientação.

### 5.4 Matriz operacional atual, com precisão

“Código” nesta tabela não significa homologação externa.

| Plataforma            | Configurar/verificar credenciais e consultar conta | Criar/publicar/controlar pelo GAIA                                          | Métricas de campanhas pelo GAIA                     |
| --------------------- | -------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- |
| Google Ads            | Código existente                                   | Código existente para pesquisa, com limites e lacunas descritos neste plano | Código existente para campanhas vinculadas ao plano |
| Meta Ads              | Código existente                                   | Código existente para campanhas de imagem/site dentro do modelo atual       | Código existente para campanhas vinculadas ao plano |
| TikTok Ads            | Código de leitura na 1.1.0                         | Pendente                                                                    | Pendente                                            |
| Spotify Ads           | Código de leitura na 1.1.0                         | Pendente                                                                    | Pendente                                            |
| Pinterest Ads         | Código de leitura na 1.1.0                         | Pendente                                                                    | Pendente                                            |
| Microsoft Advertising | Código de leitura na 1.1.0                         | Pendente                                                                    | Pendente                                            |
| LinkedIn Ads          | Código de leitura na 1.1.0                         | Pendente                                                                    | Pendente                                            |
| Snapchat Ads          | Código de leitura na 1.1.0                         | Pendente                                                                    | Pendente                                            |
| Amazon Ads            | Código de leitura na 1.1.0                         | Pendente                                                                    | Pendente                                            |

Gemini, OpenAI, Anthropic e WhatsApp são integrações de outras naturezas; sua presença não implementa uma rede de anúncios adicional.

### 5.5 Evidência automática registrada

Baseline de código do instalador: `429d4ab`. O registro final contém 13 testes de unidade/contrato, 89 funcionais, 14 desktop Linux, 8 de integração da imagem e 3 E2E HTTPS: **127 testes aprovados, nenhum pulado**, além de contratos, tipos, lint, build, formatação e scanner auxiliar.

Os testes de provedores usam respostas controladas. PostgreSQL, HTTP e Chromium foram exercitados nos cenários indicados. A imagem Docker exercitada é o laboratório M0; os testes nativos exercitam a composição do produto completo. Os testes Linux/PE/checksum não substituem a execução do instalador no Windows.

A cobertura histórica 97,24%/82,12% pertence ao checkpoint 0.7 e à seleção de arquivos daquela execução. Não atribuí-la à 1.1.0 inteira nem ao dashboard futuro. `test:coverage` usa uma lista explícita e precisa ser ampliado para os novos adaptadores; a suíte funcional usa glob. O workflow Windows também precisa passar a cobrir os novos testes com pré-requisitos portáveis.

## 6. Mapa do código para quem continuará

| Caminho                                                                         | Papel atual                                                                       | Ampliação necessária                                                   |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `shared/contracts/openapi.yaml`                                                 | Contrato HTTP canônico                                                            | Destinos/formatos nativos, operação unificada, dashboard e streams     |
| `shared/contracts/generated/schema.d.ts` e `client/src/api/generated/schema.ts` | Tipos gerados                                                                     | Gerar por script; nunca editar manualmente                             |
| `server/src/bootstrap/product.ts`                                               | Composição do produto e início do worker                                          | Injetar registro de adaptadores, descoberta, projeções e sincronização |
| `server/src/adapters/providers/gateway.ts`                                      | Transporte, allowlist, leitura limitada, classificação de erro                    | Separar classificação por provedor/operação, quotas e rastreio seguro  |
| `server/src/adapters/providers/ad-connections.ts`                               | Sete verificadores de leitura                                                     | Reusar para conexão; não tratá-lo como publicador                      |
| `server/src/adapters/providers/advertising.ts`                                  | Publicação/controle/insights Meta e Google                                        | Extrair adaptadores sem mudar resultados existentes                    |
| `server/src/adapters/providers/resources.ts`                                    | Recursos Meta/Google                                                              | Descoberta paginada por adaptador e grants                             |
| `server/src/modules/integrations/application.ts`                                | Cofre, versões, verificação e desconexão                                          | Grants, expiração, refresh/revogação e cobertura                       |
| `server/src/modules/marketing/domain.ts`                                        | Blueprint, dinheiro, políticas e estados                                          | Núcleo comum + especificações discriminadas por plataforma             |
| `server/src/modules/marketing/plans.ts`                                         | Persistência/versionamento de planos                                              | Versões por destino e associação com inventário externo                |
| `server/src/modules/marketing/destinations.ts`                                  | Projeção de destinos legados                                                      | Identidade canônica, estados independentes e múltiplas contas          |
| `server/src/modules/marketing/execution.ts`                                     | `bound`, `review`, `check`, `enqueue`, `executeStep`, `process`, `sync`, `finish` | Operação-pai e execução independente por destino                       |
| `server/src/modules/marketing/account-limits.ts` e `exposure.ts`                | Exposição de orçamento configurado                                                | Reservas explícitas e integração com gasto observado, sem confundi-los |
| `server/src/modules/marketing/metrics.ts`                                       | `report`, `compare`, CSV por plano                                                | Modelo com origem e projeções unificadas por conta/campanha            |
| `server/src/modules/marketing/automation.ts` e `decisions.ts`                   | L0/L1/L2 e sincronização agendada                                                 | Escopo por destino, qualidade/frescor e fairness de coleta             |
| `server/src/modules/marketing/media.ts` e `adapters/media/files.ts`             | PNG/JPEG e armazenamento local                                                    | Áudio/vídeo e uploads remotos, com validação/limites reais             |
| `server/src/http/commercial.ts` e `product.ts`                                  | Rotas e validação                                                                 | Rotas propostas, autorização e respostas conformes                     |
| `client/src/features/Studio.tsx`                                                | Campanhas, revisões, jobs e relatórios                                            | Editor por canal e ações por destino                                   |
| `client/src/features/Connections.tsx` e `AdPlatforms.tsx`                       | Configuração e catálogo de contas                                                 | Fluxos guiados, escopos e cobertura sem alegações falsas               |
| `client/src/api/product.ts`                                                     | Sessão, refresh e HTTP com timeout                                                | Cliente de stream separado; não colocar token em URL                   |
| `client/src/api/messages.ts`, `features/ui.tsx`, `Diagnostics.tsx`              | Mensagens controladas e suporte                                                   | Novos códigos traduzidos; suporte separado do uso normal               |
| `desktop/service.mjs`                                                           | Ciclo nativo e processos locais                                                   | Atualização segura das novas migrations e desligamento                 |
| `desktop/portable-backup.mjs` e `backup.mjs`                                    | Exportação, restore e pré-upgrade                                                 | Preservar ledgers e novas tabelas no round-trip                        |
| `db/migrations/manifest.json`                                                   | Ordem/checksums                                                                   | Somente migrations aditivas após 0011                                  |
| `tests/functional/*.test.mjs`                                                   | Regressões de negócio/HTTP/UI                                                     | Matriz descrita no plano, sem fixtures em produção                     |

## 7. Limites estruturais que impedem a unificação hoje

1. `BlueprintPlatform.provider`, `DeliveryTarget.provider`, `CampaignDestination.provider` e vários filtros aceitam somente `meta`/`google_ads`. `CampaignBlueprint.platforms` tem máximo 2 e proíbe repetição do provedor.
2. Há um único `currency` por blueprint, restrito a BRL/USD/EUR. `micros()` assume minor units de moedas com duas casas (`minor * 10000`). Não generalizar esse conversor para todas as moedas/medidas.
3. `Execution.bound()` exige correspondência entre targets e plataformas do blueprint. A publicação não tem a independência por subconjunto que parte dos controles já oferece.
4. `Execution.process()` percorre `job.payload.targets` sequencialmente dentro de um job. `LegacyDestinationOperation.scope` é `legacy_shared`; IDs de destinos não equivalem a jobs independentes.
5. `marketing_jobs` tem unicidade `(workspace_id, approval_id)`. Criar N jobs com a mesma aprovação, sem redesenhar a operação-pai, viola o modelo ou abre replay indevido.
6. `campaign_destinations` é única por `(workspace_id, plan_id, provider)`. `remote_campaigns` tem chave equivalente; `remote_entities` usa plano/provedor/chave. Não suportam múltiplas contas do mesmo provedor no mesmo plano.
7. `metrics_daily` é identificada por plano/provedor/dia e depende de `remote_campaigns`. Campanhas externas sem plano local não têm um lugar canônico adequado.
8. O catálogo de conexões não comprova permissões atuais para publicação ou moderação/entrega. Verificação de conta é um snapshot anterior.
9. `Media` só aceita imagem PNG/JPEG. Não existe o pipeline necessário para vídeo TikTok/Snapchat ou áudio Spotify.
10. Relatórios atuais são diários e por plano. `complete` indica cobertura registrada de sincronização, não dados frescos nem gasto final faturado.
11. Relatórios usam a moeda atual do plano; não preservam toda a moeda/fuso/atribuição da observação histórica. Ausência de linhas pode produzir totais numéricos zero com cobertura incompleta: o dashboard novo deve distinguir isso de zero informado.
12. `Studio` faz polling de jobs em execução a cada ~1800 ms; não é atualização contínua de métricas de todas as contas.
13. A política de coleta tem `syncIntervalMinutes` entre 15 e 1440. O worker consulta um job por vez, tick ~500 ms e heartbeat 20 s; a agenda automática é acionada quando não há job de campanha, permitindo starvation sob backlog.
14. O worker funciona no processo desktop. Aplicativo fechado, computador suspenso ou falta de internet impedem consulta e reação local. Isso não é operação 24/7 na nuvem.

## 8. Arquitetura-alvo — PROPOSTA

```mermaid
flowchart TD
    UI[Dashboard e editor por plataforma] --> API[API autenticada e contratos]
    API --> CAT[Capabilities e grants por conta]
    API --> PLAN[Plano e versões por destino]
    PLAN --> COMP[Compilador nativo de cada canal]
    COMP --> REVIEW[Prévia e aprovação imutável]
    REVIEW --> BUDGET[Políticas e ledger de reservas]
    BUDGET --> OP[Operação-pai e jobs por destino]
    OP --> WORK[Workers com leases e quotas]
    WORK --> ADS[Adaptadores reais por operação]
    ADS --> REMOTE[APIs oficiais]
    REMOTE --> DISC[Descoberta e reconciliação]
    REMOTE --> SYNC[Sincronização com cobertura e proveniência]
    DISC --> DB[(PostgreSQL: inventário, fatos e auditoria)]
    SYNC --> DB
    WORK --> DB
    DB --> OUTBOX[Outbox durável]
    OUTBOX --> PROJECT[Projeções do dashboard]
    PROJECT --> API
    OUTBOX --> STREAM[Stream autenticado com replay]
    STREAM --> UI
```

Não introduzir um broker para substituir a fila SQL antes de medir uma necessidade real. Não usar pg-boss do laboratório M0 como se já fosse o executor de marketing do produto.

<!-- Continuação técnica: modelos, protocolos, fases e critérios de aceite nas seções seguintes. -->

## 9. Identidade canônica, inventário e compatibilidade — PROPOSTA

### 9.1 Chaves e titularidade

Uma integração representa uma credencial/grant. Uma conta externa existe independentemente de quantas integrações a enxergam. Uma campanha externa existe independentemente de ter sido criada pelo GAIA.

Identidades lógicas propostas:

```text
account_key = (workspace_id, provider, provider_realm, external_account_id)
resource_key = (workspace_id, account_id_local, resource_type, external_resource_id)
destination_key = UUID estável; não derivado apenas de provider
spec_revision_key = (workspace_id, destination_id, revision)
execution_key = (workspace_id, operation_id, destination_id)
metric_series_key = (workspace_id, account_id_local, external_campaign_id,
                    metric_definition_version, attribution_window, granularity,
                    interval_start, interval_end, currency, dimensions_hash)
```

`provider_realm` identifica região/partição quando fizer parte da identidade do provedor. Não inventar uma região default para recursos legados sem evidência. Normalizar IDs com regras do adaptador, sem converter identificadores de 64 bits para `Number`.

O mesmo anúncio visto por duas conexões no workspace deve gerar um recurso, dois possíveis grants e uma série de fatos. Contas compartilhadas entre workspaces conservam isolamento; não expor dados de um workspace para deduplicar outro. Limites globais sobre uma conta operada por vários atores externos exigem um mecanismo do próprio provedor ou autoridade compartilhada explicitamente desenhada.

### 9.2 Novas entidades lógicas

Nomes abaixo são propostas, não tabelas já existentes.

| Entidade proposta                            | Campos/índices mínimos                                                                                            | Invariante                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `ad_accounts`                                | UUID, workspace, provider/realm, external ID, nome, moeda, fuso, first/last observed, status, versão              | Unique da identidade externa dentro do workspace            |
| `ad_account_grants`                          | account UUID, integration UUID, versão da credencial, scopes, validade, verificação, capacidades observadas       | Uma autorização pode expirar sem apagar a conta/histórico   |
| `ad_external_resources`                      | account UUID, tipo, external ID, parent, origem, configuração/moderação/entrega, observedAt, native safe metadata | Não exigir um plano local para representar campanha externa |
| `ad_destinations_v2` ou extensão equivalente | UUID, plan nullable/associação separada, account UUID, contrato do adaptador, formato, revision                   | Identidade estável com múltiplas contas por provedor        |
| `ad_spec_revisions`                          | destination, revision, spec JSON validada, schema/hash/codec version, criada por/em                               | Revisão imutável após aprovação                             |
| `ad_operations`                              | UUID, workspace/ator, ação, approval, seleção/hash, timestamps e estado derivado                                  | Consome aprovação exatamente uma vez localmente             |
| `ad_destination_executions`                  | operation, destination, spec revision, state, tentativa, lease/fence, availableAt, códigos seguros                | Falha de um destino não apaga evidência do irmão            |
| `ad_execution_steps`                         | execution, step key, request hash/version, intentAt, sentAt, acknowledgedAt, external IDs, certeza                | Unicidade por execução/etapa; cache não cruza conta/revisão |
| `ad_budget_reservations`                     | conta/destino/operação, moeda, período/fuso, valor, estado, origem da evidência                                   | Reserva incerta não é liberada por timeout                  |
| `ad_sync_runs`                               | escopo, request/contract version, janela, páginas, completude, início/fim, erro seguro                            | Falha/parcialidade não vira relatório vazio completo        |
| `ad_metric_facts`                            | identidade da série, valor/unidade, origem, dados-as-of, coleta, revisão, disponibilidade                         | Fato mantém unidade e proveniência histórica                |
| `ad_event_outbox`                            | workspace, sequência/cursor, tipo, aggregateId/version, DTO seguro, committedAt                                   | Evento e alteração de negócio na mesma transação            |
| `ad_dashboard_projections`                   | chave de filtro/agregação, versão/cursor, valores, cobertura/frescor                                              | Projeção derivada, reconstruível a partir dos fatos         |

Chaves estrangeiras sensíveis devem incluir `workspace_id` para impedir referências cruzadas. Habilitar e forçar RLS; revisar grants de `gaia_app`, `gaia_auth`, `gaia_owner` e funções `SECURITY DEFINER`. Uma função privilegiada não pode aceitar um workspace arbitrário sem verificar ator/grant e o fencing token.

### 9.3 Migrações e rollout de leitura/escrita

Próximo número disponível no baseline: **0012**. Confirmar o manifest antes de reservar números; não assumir que outro chat não adicionou migrations.

Sequência sugerida, a refinar em ADR antes de SQL definitivo:

1. Adicionar novas estruturas de identidade/inventário/outbox sem remover as tabelas legadas.
2. Backfill de contas e vínculos quando houver prova suficiente. Duplicidades exigem um mapa determinístico; bindings ambíguos conservam estado desconhecido.
3. Preservar UUIDs de `campaign_destinations` já expostos pela API. Associar o UUID antigo ao destino novo, em vez de gerar outro recurso externo.
4. Introduzir operação-pai e filhos em uma transação. Tratar jobs legados como execuções de codec legado, sem reinterpretar payloads antigos.
5. Fazer leitura comparativa das projeções novas com os dados legados; documentar diferenças justificadas antes do cutover.
6. Habilitar escrita nova por capability/conta; desativar novos enqueues do caminho antigo para o mesmo escopo, evitando dual-writes financeiros independentes.
7. Preservar histórico, checksums, auditoria, backups e capacidade de reconstrução. Remoção física de tabelas antigas fica fora do primeiro rollout.

Esboço de restrições (não executar diretamente):

```sql
-- PROPOSTA de forma, com tipos/nomes finais definidos pela migration revisada.
UNIQUE (workspace_id, provider, provider_realm, external_account_id)
UNIQUE (workspace_id, account_id, resource_type, external_resource_id)
UNIQUE (workspace_id, operation_id, destination_id)
UNIQUE (workspace_id, execution_id, step_key)
FOREIGN KEY (workspace_id, account_id)
  REFERENCES gaia_business.ad_accounts(workspace_id, id)
```

Não criar planos fictícios para cumprir a FK atual de métricas. Não copiar a moeda atual do plano para fatos antigos como se ela fosse a moeda da coleta. Uma associação legada inconclusiva deve produzir `provenance=unknown` e restringir agregação/controle até resolução.

### 9.4 Backup, upgrade e jobs em voo

A mudança exige revisar `desktop/portable-backup.mjs`, `backup.mjs`, `scripts/migrate-all.mjs`, `bootstrap/migrations.ts`, readiness e enums OpenAPI. O restore atual aceita ledger atual exato e prefixes específicos até 0010; não ampliar essa condição por simples troca de versão sem um teste de cada estrutura nova.

Aceite de migração:

- Banco 0011 com usuários, credenciais, destinos, mídia, jobs e reservas lógicas preservado.
- Ledgers 0007/0008/0009/0010 aceitos somente pelos caminhos documentados e com checksums exatos.
- Jobs `queued`, `running`, `uncertain` e etapas completas não são apagados ou executados duas vezes após upgrade.
- Antes do cutover, parar claims e drenar os workers iniciados pelo produto. Lease remoto incerto continua incerto.
- Contagens, UUIDs, FKs, grants, RLS e hashes de mídia/credenciais precisam de testes de round-trip.
- Rollback de código que não entende o novo schema não é downgrade automático. Exige restore compatível e reconciliação de efeitos externos já enviados.

## 10. Contrato de adaptadores e compilação nativa — PROPOSTA

### 10.1 Separação de responsabilidades

`ProviderGateway` transporta chamadas seguras. Um adaptador conhece autenticação, recursos e semântica da plataforma. Um compilador transforma a intenção do usuário em uma especificação nativa validada. O orquestrador não pode inferir payloads nativos por um grande `if` de provedor.

Interface conceitual, a ajustar aos contratos finais:

```ts
type ProviderId = string; // No contrato real: enum/union versionada e allowlist.
type Money = { currency: string; amount: string; exponent: number };
type EffectCertainty = "rejected_before_effect" | "confirmed" | "unknown";

interface AccountContext {
  workspaceId: string;
  accountId: string; // UUID canônico local
  provider: ProviderId;
  externalAccountId: string;
  providerRealm: string;
  grantId: string;
  credentialVersion: number;
}
interface CompiledDestination {
  destinationId: string;
  specRevision: number;
  adapterVersion: string;
  contractHash: string;
  requestCodecVersion: number;
  specHash: string;
  money: Money;
  steps: NativeStepIntent[]; // Tipos discriminados, validados por canal.
}
interface CampaignAdapter {
  capabilities(ctx: AccountContext): Promise<AccountCapabilities>;
  discoverCampaigns(
    ctx: AccountContext,
    page: PageCursor
  ): Promise<CampaignPage>;
  discoverResources(
    ctx: AccountContext,
    query: ResourceQuery
  ): Promise<ResourcePage>;
  compile(
    input: DestinationSpec,
    resources: VerifiedResources
  ): CompiledDestination;
  validateLocal(plan: CompiledDestination): ValidationResult;
  validateRemote?(
    ctx: AccountContext,
    plan: CompiledDestination
  ): Promise<ValidationResult>;
  executeStep(
    ctx: AccountContext,
    step: NativeStepIntent
  ): Promise<NativeStepReceipt>;
  observe(
    ctx: AccountContext,
    resource: RemoteResourceKey
  ): Promise<RemoteObservation>;
  reconcile(
    ctx: AccountContext,
    intent: PersistedStepIntent
  ): Promise<ReconciliationEvidence>;
  requestReport(ctx: AccountContext, query: ReportQuery): Promise<ReportTicket>;
  collectReport(
    ctx: AccountContext,
    ticket: ReportTicket
  ): Promise<ReportResult>;
}
```

Todos os nomes de tipos não existentes acima são desenho, não um contrato já exportado. Paginação/report assíncrono deve ter tipos próprios, sem representar “ainda processando” como uma lista vazia de resultados.

### 10.2 Capability por operação/formato/conta

Modelo mínimo proposto:

```text
provider + format + operation
implementationStatus
adapterVersion + contractVersion + contractHash + evidenceURL + reviewedAt
requiredScopes + accountAccessState
financialEffectClass
supportsPausedCreation + pauseSemantics
supportsIdempotencyKey + idempotencyScope + retention
supportsRemoteValidation + validationCostClass
reportGranularity + expectedProviderLag + quotaClass
mediaTypes + size/duration/aspect-ratio rules
rolloutState + disabledReasonSafe
```

`account_connected=true` não habilita `create`, `activate` ou `metrics` por herança. Os novos conectores 1.1.0 ficam somente com suas operações de leitura enquanto os demais adaptadores não forem entregues.

Separar disponibilidade interna da mensagem para o usuário. Estados internos detalhados não viram códigos crus na tela; a interface explica a ação necessária sem esconder uma falha.

### 10.3 Blueprint discriminado

Manter um envelope comum de briefing/objetivo e introduzir `oneOf` com discriminador por plataforma/formato. Não anexar os campos `keywords` de Google a Spotify ou os campos `pixel` de Meta a qualquer rede por conveniência.

Cada destino deve ter conta, moeda, calendário/fuso, objetivo nativo, estratégias de lance, segmentos/recursos e criativos compatíveis. Formatos desconhecidos são rejeitados, não aproximados por outro produto publicitário.

O compilador deve retornar:

- Erros bloqueantes com campos e instruções controladas.
- Avisos e alterações nativas explicitamente revisáveis.
- Árvore de recursos a criar e efeito financeiro por etapa.
- Conversões de unidade exatas e versões/hash usados na revisão.
- Recursos e autorizações que foram consultados, com validade.

A IA pode sugerir a especificação, mas não pode criar IDs de contas/segmentos, inventar suporte ou alterar silenciosamente um canal para outro. A confirmação do usuário vincula a especificação determinística já validada.

## 11. Autorização e ciclo de credenciais — PROPOSTA

### 11.1 Preservar o modo manual sem exigir a conta do mantenedor

O código pode ser desenvolvido e testado sem a conta pessoal do usuário que mantém o repositório. Cada instalação configura os próprios acessos. Testes externos, quando necessários para alegar homologação, usam contas voluntárias/autorizadas e limites explícitos; a ausência delas deve constar como falta de evidência, não bloquear os demais trabalhos de implementação.

Não solicitar chaves, refresh tokens ou client secrets no chat. Não embutir credencial global do mantenedor em React, Electron, instalador, README ou fixtures.

### 11.2 Fluxos guiados por plataforma

Para cada plataforma, verificar oficialmente:

1. Tipo de aplicativo permitido: desktop público, web confidencial ou outro.
2. Consentimento, permissões de leitura/escrita, escopos adicionais de mídia/relatórios e elegibilidade da conta.
3. PKCE/loopback, URIs permitidas, `state`, expiração, refresh, rotação e revogação reais.
4. Necessidade de backend confidencial. Um instalador distribuído não consegue esconder um segredo compartilhado; não contornar isso com ofuscação.
5. Se a aprovação da plataforma se aplica por aplicativo, por conta, por organização ou por operação.

OAuth desktop deve ter `state` aleatório de uso único, PKCE S256 quando suportado, callback em loopback com porta/rota limitadas, expiração e proteção contra replay. Não aceitar uma autorização por navegador como prova de acesso a todas as contas.

Refresh deve usar single-flight por grant, atualização atômica do token rotacionado e proteção contra concorrência/revogação. Jobs guardam IDs/versões de grants, não tokens em payloads. Uma credencial substituída durante um job exige revalidação; não transferir autorização de uma conta para outra.

## 12. Operação financeira, aprovação e orquestração — PROPOSTA

### 12.1 Máquina de estados por destino

Separar publicação, configuração, moderação e entrega. Estados conceituais:

```text
publicação: draft_local -> validating -> awaiting_approval -> queued
           -> executing -> confirmed | rejected | uncertain
cancelamento: queued -> cancelled_before_send
              executing -> cancel_requested -> remaining_steps_stopped
configuração observada: paused | active | ended | unknown | not_observed
moderação observada: pending | approved | rejected | not_reported | unknown
entrega observada: delivering | limited | not_delivering | not_reported | unknown
```

Nenhuma seta é automática só por existir no desenho. “Publicado”, “aprovado” e “gastando” não são sinônimos. O agregado da operação-pai é derivado de filhos e preserva estados mistos; um sucesso não apaga um irmão incerto.

### 12.2 Transação local de enqueue

Na mesma transação PostgreSQL:

1. Bloquear/validar aprovação e versões de plano, destinos, política, grants e especificações.
2. Resolver a seleção explícita de destinos/contas, incluindo o efeito de adoção de campanhas externas.
3. Calcular e verificar reservas por conta/moeda/período e autorizações do ator.
4. Consumir a aprovação uma vez; criar operação-pai, filhos e intents iniciais.
5. Registrar auditoria e outbox.
6. Commit. Só depois realizar chamadas de rede pelo worker.

Não manter uma transação DB aberta durante uma chamada externa. Não prometer uma transação atômica entre PostgreSQL e nove APIs. O objetivo é persistir intenção/resultado e impedir repetição insegura.

### 12.3 Protocolo de escrita remota

```text
VALIDAR CONTEXTO -> PERSISTIR INTENT + RESERVA -> CLAIM COM FENCE
-> REVALIDAR VERSÕES/ESCOPO -> MARCAR SENDING -> ENVIAR
-> VALIDAR ACK/IDENTIDADE -> PERSISTIR RECEIPT + IDS + OUTBOX
-> OBSERVAR ESTADO -> CONFIRMAR EFEITO ESPECÍFICO
```

O hash deve incluir provedor, realm, conta, destino/revisão, contrato, versão do codec e conteúdo relevante. Uma chave de idempotência nativa só pode ser usada onde a API documentar suporte e retenção. O namespace da chave não pode cruzar contas ou operações.

O fencing token evita que um worker com lease antigo finalize dados locais, mas não cancela uma requisição já em voo. Após perder o lease durante uma escrita, reconciliar; não transferir cegamente o envio para outro worker.

### 12.4 Classificação de falhas e reconciliação

O gateway atual usa categorias genéricas. Antes de ampliar escrita, revisar por operação: HTTP 4xx, 409, 429 e erros no corpo não são uma prova universal de ausência de efeito. Um conflito pode referir-se a uma criação anterior; um proxy pode falhar após a aceitação.

| Ocorrência                                      | Regra futura                                                 |
| ----------------------------------------------- | ------------------------------------------------------------ |
| Validação local falhou antes de enviar          | Nenhum efeito remoto; manter rascunho e motivo               |
| Rejeição oficial com garantia de não criação    | Pode finalizar como rejeitado, preservando evidência         |
| Timeout, conexão perdida ou falha DB após envio | Incerto; conservar reserva e IDs conhecidos                  |
| API confirmou ID da conta/recurso corretos      | Persistir receipt e observar estado específico               |
| Busca remota não encontrou imediatamente        | Consistência eventual; ausência isolada não libera repetição |
| Etapa completa com mesmo hash/conta/revisão     | Reusar conforme política versionada                          |
| Payload, conta, mídia ou política mudou         | Nova revisão/aprovação; não reutilizar um hash incompatível  |

O reconciliador precisa identificar a operação concreta: request ID nativo, idempotency key quando suportada, IDs já confirmados e observações contextualizadas. Busca apenas por nome não prova unicidade. Estabelecer janela de consistência, critérios de prova e estado para intervenção manual. Nunca fabricar um ID externo para seguir a fila.

### 12.5 Concorrência, prioridades e cancelamento

- Leases/fencing persistidos e claims exclusivos com `SKIP LOCKED` ou mecanismo equivalente já revisado.
- Concorrência limitada por provedor, grant, conta e recurso; revisões de orçamento/status do mesmo recurso devem serializar.
- Filas lógicas prioritárias para pausa de emergência, ações normais, reconciliação e relatórios; impedir starvation nos dois sentidos.
- Retry de leitura com backoff/jitter e `Retry-After`, limitado por quota/idade. Retry de escrita somente com certeza/idempotência comprovada.
- Cancelar o que ainda não foi enviado. Cancelar restante de uma operação não desfaz anúncios criados nem estorna custos.
- Recuperar estados após reinício sem reabrir automaticamente operações expiradas ou consumir novamente uma aprovação.

## 13. Mídia e recursos reais — PROPOSTA

Preservar o validador de PNG/JPEG e adicionar validação por tipo, tamanho, dimensões, duração e codec para formatos realmente aceitos. Não confiar em extensão/MIME informado pelo usuário; verificar conteúdo e limites de descompressão/processamento.

O pipeline deve incluir upload local com checksum, quota/isolamento de armazenamento, revisão da mídia, upload nativo e processamento remoto assíncrono. Guardar o vínculo de mídia remota com provedor, conta, hash de bytes, formato e versão do adaptador. Não reusar um ID de vídeo/imagem de outra conta.

Estados sugeridos: `local_validated`, `upload_queued`, `uploading`, `processing_remote`, `ready`, `rejected`, `uncertain`. Upload recebido não significa criativo utilizável. Expiração, rejeição ou revogação do asset bloqueiam a etapa dependente.

Recursos como páginas, identidades, pixels, catálogos, produtos, localidades, públicos e placement precisam vir de consultas autorizadas. Caches têm validade; remover acesso não apaga histórico, mas impede nova escrita. Não construir um identificador a partir de texto digitado como se ele tivesse sido verificado.
