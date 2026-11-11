# GAIA — plano técnico de operação unificada de campanhas Ads

**Data:** 11 de novembro de 2026. **Tipo:** plano de implementação e transferência de contexto. **Estado:** planejamento; não comprova implementação das propostas abaixo.

**Objetivo solicitado:** o GAIA deve criar, publicar, operar e acompanhar campanhas reais nas plataformas conectadas, oferecendo um dashboard unificado com comandos, métricas e controle de gastos tão atualizados quanto as APIs efetivamente permitirem. Nenhum resultado fictício pode ser usado para preencher uma lacuna de integração.

> Baseline examinado: `bd17bafb7273c82aff2c39fe41f6a4d108640277`, branch `feature/gaia-0.7-reconstrucao`, produto 1.1.0, schema 0011. Este plano acrescenta documentação, não essas funcionalidades ao executável. A continuação deve verificar o HEAD remoto e tratar os desenhos marcados como PROPOSTA como trabalho pendente.

A implementação posterior ao baseline está registrada em [PROGRESSO-OPERACAO-ADS.md](PROGRESSO-OPERACAO-ADS.md). Consultar esse registro antes de retomar a tabela de planejamento original.

## Navegação rápida

[Retomar em outro chat](#retomada) · [Implementação existente](#estado-atual) · [Arquitetura-alvo](#arquitetura) · [Dados e migrations](#dados) · [Execução, idempotência e reconciliação](#execucao) · [Métricas e proveniência](#metricas) · [Dashboard e eventos](#dashboard) · [Gastos, reservas e emergência](#gastos) · [Escopo de cada plataforma](#plataformas) · [Backlog e ordem de execução](#backlog) · [Testes e evidência](#testes) · [GitHub e instalador](#publicacao)

<a id="retomada"></a>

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

**Atenção à master:** a página principal recebeu um README novo; o código da branch de desenvolvimento não foi integrado à master. Clonar a master e seguir este plano sem selecionar a branch correta produz outra base de código.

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

<a id="estado-atual"></a>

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
15. `Advertising.publish()` usa a bifurcação Meta/Google e envia o caso não Meta para `publishGoogle`. `PlatformResources.accountId()` também normaliza IDs segundo esses dois canais. Antes de ampliar os enums, substituir esses fallthroughs por resolução exaustiva de adaptador e falha fechada; não deixar um novo canal cair no publicador/normalizador Google.

<a id="arquitetura"></a>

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

<a id="dados"></a>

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

Um `UNIQUE` PostgreSQL comum permite mais de uma linha quando `provider_realm` é NULL. O desenho final deve usar realm canônico não nulo quando documentado, `NULLS NOT DISTINCT` quando a semântica de identidade justificar (PostgreSQL 15 suporta), ou uma área/identidade legada inconclusiva com restrições próprias. Não inventar uma região nem fundir contas ambíguas apenas para preencher o índice. Testar duas observações com realm ausente e transição posterior para realm comprovado.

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

<a id="execucao"></a>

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

Se a aprovação expirar durante uma chamada já enviada, impedir envios futuros não autorizados, mas conservar os IDs/receipts recebidos e reconciliar o efeito. Expiração não apaga uma aceitação remota. Um journal append-only de observações pode registrar um receipt vinculado ao intent mesmo quando o worker não pode mais finalizar o job; isso não concede permissão para concluir a operação ou liberar reservas com um fence inválido.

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

## 14. Inventário de todas as conexões e campanhas externas — PROPOSTA

O dashboard não deve limitar-se aos planos criados no GAIA. “Todas as conexões” significa descobrir o escopo realmente autorizado e explicitar a parte que falta, não assumir acesso a todas as contas do usuário.

Pipeline:

1. Consultar contas/organizações/perfis por grant, respeitando paginação e regiões.
2. Canonicalizar a identidade de cada conta e associar os grants que a enxergam.
3. Consultar campanhas e hierarquias permitidas, inclusive arquivadas/encerradas quando a API oferecer esse filtro.
4. Persistir inventário de leitura, checkpoint de paginação, cobertura, origem e último estado observado.
5. Associar opcionalmente um recurso a um plano/destino local. Uma campanha sem plano continua uma campanha externa válida.
6. Exigir adoção/revisão explícita antes de operar recursos externos. A permissão de leitura não se transforma em permissão de escrita.

Origem sugerida: `gaia_created`, `external_discovered`, `external_adopted`, `legacy_inferred`. A origem não decide sozinha a autorização; ela orienta a interface e a auditoria.

Deduplicar fatos de uma conta vista por dois tokens. Preferir um grant válido para a operação sem somar seus relatórios duas vezes. Se duas conexões expuserem metadados divergentes, persistir observações e resolver identidade; não tratar os nomes como chave.

Mudanças feitas no gerenciador do provedor são fatos externos. O GAIA deve detectá-las e invalidar uma revisão antiga, em vez de repor silenciosamente o orçamento/estado que estava em cache. Antes de alterar uma campanha importada, verificar propriedade, versão/ETag nativa quando disponível e estado atual.

<a id="metricas"></a>

## 15. Métricas reais e proveniência — PROPOSTA

### 15.1 Quatro relógios e quatro atrasos

Registrar separadamente:

```text
requestedAt             início da consulta externa
receivedAt/committedAt   recepção e persistência local
providerDataAsOf         até quando a plataforma diz que os dados representam; pode ser desconhecido
uiDeliveredAt           entrega do evento/snapshot à interface
```

Derivar, quando houver evidência:

```text
provider_lag = observation_time - providerDataAsOf
collection_age = now - committedAt
scheduling_lag = actual_request_time - scheduled_time
ingestion_lag = committedAt - receivedAt
ui_lag = uiDeliveredAt - committedAt
```

Definir o domínio de relógio em cada medição: duração interna por relógio monotônico, timestamps persistidos em UTC e offsets/incerteza quando cruzar browser, banco e provedor. Timestamp futuro ou lag negativo deve gerar `clock_skew`/qualidade desconhecida, nunca frescor artificial. Medir commit→UI com harness/offset controlado; não subtrair diretamente relógios independentes como se fossem sincronizados.

Não calcular `provider_lag=0` quando `providerDataAsOf` for ausente. Consultar agora pode devolver dados antigos. Relatórios de conversão, gasto e faturamento têm atrasos e correções próprias.

### 15.2 Fato, revisão e disponibilidade

Cada observação precisa de: provedor/realm, conta, recurso externo, destino opcional, janela e granularidade, fuso da origem, moeda/unidade/escala, definição da medida, atribuição, horário de coleta, data-as-of quando fornecida, versão/hash do contrato e identificação segura da requisição/coleta.

Disponibilidade sugerida por campo/série: `available`, `not_reported`, `not_authorized`, `unsupported`, `pending_report`, `partial`, `failed`. Estado de frescor separado: `fresh`, `stale`, `unknown`. Não combinar tudo em um booleano `complete`.

O mesmo provedor pode corrigir valores anteriores, inclusive para baixo. Não usar `max(previous, received)` como regra geral de gasto; reembolsos, invalid traffic e atribuição tardia podem mudar o relatório. Persistir revisões ou snapshots com versão aceita e impedir que uma resposta lenta antiga sobrescreva uma coleta logicamente mais recente.

Uma ausência em relatório paginado/parcial não prova exclusão. Só aplicar substituição da janela e remoção de linhas ausentes após uma coleta integral concluída com sucesso e escopo verificado.

### 15.3 Janela, unidade e agregação

- Usar intervalos com semântica definida, preferencialmente `[start, end)` internamente; mapear inclusividade de cada API explicitamente.
- Preservar o fuso da conta e o calendário do relatório. UTC de armazenamento não elimina horário de verão ou a data comercial da conta.
- Não somar buckets diários com horários sobrepostos. Escolher uma granularidade/fonte por série na consulta agregada.
- Custos e IDs via strings decimais/inteiros e tipos exatos no banco; `BigInt`/decimal no domínio. Não usar `Number` para dinheiro ou IDs de 64 bits.
- Validar unidade por métrica e produto: moeda decimal, minor units, micros ou outra unidade documentada. Nem todo dado “spend” usa a mesma escala do orçamento.
- CTR/CPC/CPA são razões de numeradores/denominadores compatíveis, não médias de médias. Denominador zero gera razão indisponível conforme contrato, sem `Infinity`.
- Conversões, receitas, atribuição, alcance e frequência não são deduplicados entre plataformas por simples soma.
- Mostrar totais por moeda. Uma visão convertida exige taxa real, fonte, instante, base de conversão e rótulo de visualização; não altera o ledger financeiro original.
- Comparação temporal exige janelas equivalentes, definições compatíveis e cobertura explícita. Não comparar um dia parcial com um dia fechado sem indicação.

A leitura Google atual usa default zero em alguns campos. BASE-01 deve verificar a semântica documentada de omissão de valores zero no protocolo antes de alterar esse comportamento; omissão não significa zero universalmente. O hash local da linha comprova integridade local, não que a plataforma mediu o valor.

### 15.4 Cobertura multidimensional

Retornar cobertura por provedor, conta, recurso, intervalo, medida e página. Exemplo de DTO conceitual, sem dados de uma conta real:

```json
{
  "snapshotVersion": "CURSOR_LOCAL",
  "coverage": {
    "authorizedAccounts": 9,
    "accountsWithSpendData": 7,
    "missing": [
      { "accountId": "ACCOUNT_UUID", "reason": "authorization_required" },
      { "accountId": "ANOTHER_ACCOUNT_UUID", "reason": "report_pending" }
    ]
  },
  "spendByCurrency": [
    {
      "currency": "BRL",
      "amount": null,
      "availability": "partial",
      "providerDataAsOf": null,
      "collectedAt": "TIMESTAMP_ISO8601"
    }
  ]
}
```

O contrato final também deve oferecer `knownSubtotal` com escopo/cobertura explícitos: é útil mostrar o gasto realmente observado de 7/9 contas enquanto `total` permanece desconhecido. Só calcular o subtotal de fatos compatíveis em janela/unidade/moeda; indicar contas excluídas, dados antigos e revisões. Se não há nenhum fato medido, não produzir subtotal zero.

Os números/IDs desse exemplo são somente ilustração de contrato. Na implementação, cobertura vem do inventário e das coletas. Uma conta conectada sem métrica suportada deve aparecer como tal, não desaparecer do denominador.

<a id="dashboard"></a>

## 16. Dashboard dedicado de ações e controle — PROPOSTA

### 16.1 Áreas obrigatórias

| Área               | Conteúdo real                                                                                           | Comandos e restrições                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Visão geral        | Contas autorizadas, cobertura, campanhas observadas, gasto por moeda, filas e alertas                   | Navegar/filtrar; nenhuma estatística fabricada para um card vazio                 |
| Campanhas          | Plataforma, conta, origem, estado de publicação/configuração/moderação/entrega, orçamento e atualização | Abrir, revisar, pausar, ativar e alterar orçamento somente se elegível            |
| Centro de ações    | Operação-pai, destinos, etapas e resultados confirmados/incertos                                        | Cancelar restante não enviado, reconciliar ou revisar nova operação               |
| Gastos e limites   | Gasto reportado, orçamento, reservas/exposição, limites operacionais e limites nativos confirmados      | Editar política com versão; pedir pausa de emergência e acompanhar cada resultado |
| Métricas           | Séries reais, intervalos, unidades, cobertura, definições e comparações                                 | Atualizar dentro da quota, exportar com contexto e origem                         |
| Conexões/cobertura | Recursos acessíveis, grants, permissões ausentes, expiração e última consulta                           | Reautorizar/substituir/desconectar sem apagar histórico                           |
| Alertas            | Limites, dados antigos, token expirado, operação incerta, moderação e coleta falha                      | Ação recomendada clara e resolução auditada                                       |

O usuário precisa conseguir selecionar uma campanha, várias campanhas ou uma conta, ver o impacto da seleção e revisar ações em lote. Nenhuma ação de lote pode assumir sucesso global quando um item falhar.

### 16.2 Filtros, consultas e desempenho

Filtros mínimos: workspace, plataformas, contas, campanhas, origem, ação/estado, moeda, intervalo e qualidade dos dados. Autorização é aplicada no servidor; filtros enviados pelo cliente não concedem acesso.

Usar paginação por cursor e ordenação estável, queries indexadas e projeções de leitura. Não carregar todas as campanhas e fatos no navegador nem fazer um `fetch` externo por linha. Agregações precisam ter limites explícitos de custo, janela, cardinalidade e exportação.

Um dashboard com cinco janelas abertas não deve multiplicar por cinco as chamadas às APIs. O scheduler compartilha as coletas e as interfaces leem a mesma projeção autorizada.

### 16.3 Atualização contínua local por eventos

Proposta: snapshots HTTP + stream SSE via `fetch`, com bearer no header. O `EventSource` nativo não aceita headers arbitrários; jamais colocar access token em query string. Não reaproveitar `raw()` sem adaptação: seu timeout de 65 segundos é destinado a chamadas finitas.

Endpoints conceituais propostos, ainda inexistentes:

```text
GET  /api/v1/workspaces/{workspaceId}/dashboard
GET  /api/v1/workspaces/{workspaceId}/ad-accounts
GET  /api/v1/workspaces/{workspaceId}/external-campaigns
GET  /api/v1/workspaces/{workspaceId}/dashboard/events?cursor={opaqueCursor}
POST /api/v1/workspaces/{workspaceId}/dashboard/refresh
POST /api/v1/workspaces/{workspaceId}/campaign-operations/review
POST /api/v1/workspaces/{workspaceId}/campaign-operations
GET  /api/v1/workspaces/{workspaceId}/campaign-operations/{operationId}
POST /api/v1/workspaces/{workspaceId}/campaign-operations/{operationId}/cancel
POST /api/v1/workspaces/{workspaceId}/emergency-pauses/review
POST /api/v1/workspaces/{workspaceId}/emergency-pauses
```

O cursor da URL é uma posição opaca, sem token/segredo. `refresh` agenda trabalho limitado e deduplicado; não executa um ciclo ilimitado no request HTTP. As rotas finais devem ser reconciliadas com os endpoints legados e descritas primeiro no OpenAPI.

Protocolo de stream:

1. Snapshot retorna uma versão/cursor transacional compatível com a projeção.
2. Conectar a partir desse cursor; fazer replay das alterações seguintes sem a janela de perda snapshot→subscribe.
3. Cada evento contém `id/cursor`, versão do agregado, tipo e DTO mínimo autorizado. Não transmitir tokens, respostas brutas de provedores ou stack traces.
4. Duplicatas são possíveis; aplicar por cursor/versão e descartar eventos antigos de forma determinística.
5. Manter keepalive, limites de frame/buffer e política de desconexão de consumidores lentos. Reconectar com backoff e token renovado em memória.
6. Cursor fora da retenção exige novo snapshot e aviso controlado, sem inventar eventos intermediários.
7. Revalidar sessão/associação ao workspace e encerrar a assinatura após revogação. Permissões de uma conexão não podem vazar eventos de outra conta sem autorização.

A outbox/event log é durável. `LISTEN/NOTIFY` pode acordar assinantes, mas não guarda histórico nem substitui replay. Não reservar uma conexão PostgreSQL por aba do navegador; compartilhar consumidores e consultar eventos persistidos.

Revisar o admission control atual de 128 requests: streams longos precisam de uma política própria para não impedir pausa ou login. Limitar assinaturas por usuário/workspace, replay, fan-out e exportações. Não deixar uma inscrição sem autorização impedir o encerramento do app.

### 16.4 Aparência e estados de falha

- “Atualizado agora” deve identificar se é atualização da interface, consulta ou dados do provedor.
- Exibir “consultado às …”, “dados informados até …” e cobertura conforme disponível; horários no fuso escolhido, com acesso à origem.
- Falha de um provedor não esvazia o painel dos demais nem mantém um badge verde para o dado antigo.
- Dado stale pode permanecer visível com rótulo, mas não ser confundido com coleta nova.
- Botões de escrita usam trava síncrona contra clique duplo e estado em andamento. A resposta de enqueue significa “solicitação registrada”, não “campanha pausada”.
- A UI não anima um gasto com incrementos artificiais entre coletas. Loading/skeleton são estados visuais, não medições de negócio.
- Detalhes técnicos ficam em suporte, com referência segura. Mensagens normais indicam o que ocorreu e o que o usuário pode fazer.

## 17. O que “tempo real” pode significar tecnicamente

Há duas promessas diferentes:

1. **Tempo de reação local:** depois de um fato ser persistido, o GAIA pode atualizar o dashboard e avaliar uma regra rapidamente.
2. **Atualidade externa:** a API pode disponibilizar o gasto/entrega com atraso, em lote ou após atribuição. O GAIA não consegue produzir fatos que o provedor ainda não disponibilizou.

Metas abaixo são **SLOs propostos para medir**, não resultados já atingidos:

| Medida                               | Meta inicial para benchmark                                          | Condição                                                               |
| ------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Commit de outbox → atualização da UI | p95 ≤ 2 s no cenário definido                                        | Produto ativo, rede local/cliente saudável                             |
| Leitura de snapshot local paginado   | p95 ≤ 1 s no cenário definido                                        | Projeção pronta e carga/volume publicados                              |
| Observação de status prioritário     | Cadência adaptativa de segundos/dezenas de segundos quando permitida | Contrato, quota e quantidade de recursos comportam a consulta          |
| Métricas/gasto intradia              | Cadência baseada na granularidade e atraso documentados do provedor  | Não impor atualização subminuto a uma API de relatório em lote         |
| Pausa                                | Medir enqueue→claim→envio→ack→observação separadamente               | Uma confirmação da API não estabelece instante de cessação de cobrança |

Benchmark inicial deve declarar hardware, contas, campanhas, concorrência, quotas simuladas nos testes, tamanho dos relatórios e cenário de rede. O histórico de carga 0.7 não mede este dashboard.

Polling e webhooks são específicos de cada provedor. Só usar webhook para um evento realmente oferecido, com assinatura, anti-replay e reconciliação. Não inventar um webhook de gasto instantâneo.

Produto fechado/computador suspenso: o modo desktop atual não monitora nem pausa continuamente. Um agente em segundo plano, serviço Windows ou backend sempre ativo seria uma entrega separada, com credenciais, disponibilidade, consentimento e operação próprios. Não provisionar nuvem ou anunciar proteção 24/7 automaticamente.

## 18. Scheduler de sincronização, quotas e coleta — PROPOSTA

Separar descoberta de inventário, estado operacional, relatórios de desempenho, gastos/cobrança e reconciliação de escritas. Cada classe tem prioridade e cadência próprias.

O agendamento deve considerar:

```text
next_due = função(idade do dado, campanha ativa/encerrada, urgência,
                  atraso nativo, quota restante conhecida, backoff,
                  cobertura faltante, custo da consulta e fairness)
```

Não prometer conhecer quota restante quando o provedor não a informa. Usar limites configurados/conservadores e headers documentados; uma ausência de header não significa quota infinita.

Requisitos:

- Chave de deduplicação de coleta por conta/escopo/janela e versão do contrato.
- Locks/leases de sync separados dos locks de mutação, com limitação para não consumir todo o pool.
- Fairness por workspace/conta/provedor e proteção contra starvation por backlog.
- Polling de tickets de relatório assíncrono com limites de idade/tentativas e cancelamento quando suportado.
- Paginação/cursores persistidos; checkpoints retomáveis e detecção de cursor expirado.
- Respeito a `Retry-After`, backoff/jitter, circuit breaker de operação e credencial; sem loops rápidos com token expirado.
- Prioridade para reconciliar uma escrita incerta e observar uma pausa solicitada, sem interromper permanentemente a coleta de outras contas.
- Conciliação periódica de inventário para mudanças feitas fora do GAIA e reprocessamento de janelas de atribuição tardia.
- Downloads de relatórios assinados apenas em hosts/rotas autorizados pelo contrato. Não liberar SSRF genérico por uma URL retornada pela API.
- Limites de bytes comprimidos/descomprimidos, linhas, tempo e armazenamento. Excesso vira falha explícita/partição segura, não truncamento silencioso apresentado como completo.

<a id="gastos"></a>

## 19. Controle de gastos em tempo de operação — PROPOSTA

### 19.1 Quatro números que nunca podem ser misturados

| Conceito              | Fonte                                             | Significado                                                |
| --------------------- | ------------------------------------------------- | ---------------------------------------------------------- |
| Orçamento configurado | Configuração observada/aprovada                   | Valor que a campanha pode usar segundo as regras nativas   |
| Exposição/reserva     | Ledger e operações locais                         | Compromisso operacional já autorizado, pendente ou incerto |
| Gasto reportado       | Relatório real da plataforma                      | Consumo informado para a janela, sujeito a atraso/correção |
| Custo final faturado  | Fonte de billing real, se disponível e autorizada | Cobrança confirmada; não deduzida de um orçamento          |

Se um serviço não oferece saldo/fatura pela API, mostrar indisponível. Não chamar `dailyBudgetMinor` de gasto em tempo real. Um ledger local de segurança não é uma fatura do provedor.

### 19.2 Políticas por escopo

Limites explícitos por workspace, conta, destino/campanha e período, sempre com moeda, fuso e autor/configuração. Não criar um teto financeiro arbitrário em produção para fazer a validação passar.

Suportar, conforme o modelo escolhido: orçamento diário, total/lifetime, janela de autorização, limite operacional de gasto reportado, aumento máximo de orçamento, cooldown e ações permitidas. Não traduzir automaticamente um orçamento diário em lifetime sem revisão.

Separar tipos de regra:

- **Autorização de novas ações:** verificar reserva/exposição antes de enviar criação, ativação ou aumento.
- **Limite operacional sobre gasto reportado:** avaliar observações reais e disparar ações protetivas; sujeito à atualidade/cobertura da fonte.
- **Limite nativo do provedor:** configurar e confirmar somente quando o produto/API documentar o comportamento. Registrar seu escopo e suas exceções.

Uma expressão conceitual de admissão é `compromisso_existente + nova_reserva <= teto_autorizado`, por conta/moeda/janela. O conteúdo de compromisso precisa ser definido por modalidade e incluir incertezas. Não somar a mesma campanha por duas integrações nem substituir o gasto por uma estimativa de exposição.

### 19.3 Ledger transacional e revisão

Estados sugeridos: `reserved`, `committed`, `released`, `uncertain`, com eventos imutáveis de ajuste. A reserva deve estar ligada à operação/destino e à base de cálculo usada. Reavaliar saldo de autorização sob lock/isolamento apropriado para impedir duas aprovações concorrentes de ultrapassar o mesmo teto.

Custos reportados devem ter revisions/adjustments. Correções negativas não autorizam automaticamente novas despesas se houver escrita incerta. Um grant revogado impede novas chamadas; não elimina obrigações já observadas.

Importação de campanhas ativas amplia a exposição do workspace conforme política definida. Se a cobertura de inventário é parcial, o valor não pode ser apresentado como exposição total de toda a conta. Campanhas externas controladas por outras ferramentas podem alterar orçamento enquanto o GAIA está aberto.

### 19.4 Guardião de gastos e pausa em lote

O guardião reage a um fato persistido, verifica política/qualidade e registra uma decisão determinística. A mesma observação/regra não pode gerar uma tempestade de pausas duplicadas.

“Pausar tudo” exige:

1. Mostrar escopo exato de contas/campanhas, capacidade e autorização.
2. Registrar operação-pai e filhos com prioridade, revisão/autorização aplicável e auditoria.
3. Bloquear novas ações financeiras localmente quando solicitado, separadamente do envio de pausas.
4. Enviar pausas conforme limites da plataforma, preservando IDs e resultados por recurso.
5. Observar e mostrar `pausa solicitada`, `confirmada`, `recusada`, `incerta` ou `sem permissão`, conforme a evidência.
6. Reconciliar após falha/reinício e continuar as contas elegíveis, sem apagar falhas de outras.

O kill switch atual não faz automaticamente esses seis passos. Limite local, atraso do relatório, entrega em voo, indisponibilidade, alteração externa e regras de overdelivery impedem garantir “nenhum centavo acima do teto”. O produto deve oferecer o máximo controle verificável e explicar a situação, não uma garantia de faturamento que a API não fornece.

### 19.5 Operação com dados antigos

Política explícita para `fresh`, `stale`, `partial`, `unknown` e `unavailable`:

- Reduzir/impedir novas ações financeiras quando não há evidência suficiente para autorizá-las.
- Preservar pausa/reconciliação permitidas e reservas incertas.
- Exibir último valor conhecido com idade/cobertura, sem atualizar seu timestamp artificialmente.
- Não inventar gasto zero para liberar uma autorização.
- Permitir ao usuário compreender o bloqueio e revalidar/reautorizar a conexão, sem receber uma mensagem SQL ou código interno cru.

## 20. Dossiê obrigatório por provedor

Antes de implementar uma operação nativa nova, salvar um dossiê versionado contendo:

```text
provider / produto publicitário / formato inicial
fonte oficial e data de consulta / API version / schema hash
método + host + path + auth headers + scopes + região
request schema / response schema / validação semântica de sucesso
IDs de conta, hierarquia e recursos; paginação e consistência eventual
campos e unidades de budget, bid, spend e métricas
moeda, expoente, timezone, calendário e inclusividade de intervalo
semântica de draft/paused/active/moderation/delivery
idempotência, request IDs, lookup/reconciliação e retenção
classificação documentada de erros e certeza por operação
quotas/Retry-After, reports assíncronos e atraso dos dados
pré-requisitos e status assíncronos de mídia
requisitos de aplicativo, elegibilidade e revisão do provedor
operações implementadas/testadas/homologadas e evidências correspondentes
```

Guardar fonte/hash e resumo suficiente para revisar drift, respeitando licenças. SDK antigo é evidência auxiliar, não garantia de que o contrato continua válido. Se o portal oficial estiver bloqueado, diagnosticar a rede e registrar a lacuna; continuar módulos independentes. Não inventar parâmetros/URLs ou declarar uma operação homologada por ter encontrado um SDK.

As URLs de leitura já usadas na 1.1.0 estão documentadas em [CONEXOES-1.1.0.md](../ads/CONEXOES-1.1.0.md). Elas não autorizam deduzir os endpoints de escrita por substituição de nomes.

<a id="plataformas"></a>

## 21. Fatia vertical por plataforma — PROPOSTA

Todas as fatias precisam de: descoberta de recursos → spec nativa → mídia → validação → revisão → criação controlada → observação → ativação/pausa/orçamento → métricas/gasto → reconciliação → testes e evidências. Cada uma pode ser entregue gradualmente por capability, mantendo o dashboard honesto quanto à cobertura.

### 21.1 Google Ads — `ADS-GO-01`

Base: `Advertising.googleOperations`, `googleMutate`, `publishGoogle`, `status`, `setStatus`, `setBudget`, `insights` e `PlatformResources.search`.

- Preservar pesquisa/RSA, grupos, palavras-chave/negativas e árvore de criação pausada; não anunciar Performance Max, YouTube ou Shopping como consequência desse suporte.
- Verificar OAuth, developer token, hierarquia MCC/login-customer e recursos reais por conta. Completar descoberta/paginação e grant de operação.
- Manter `validate_only` quando disponível e separar validação de escrita efetiva. `partialFailure` e respostas por operação precisam de tratamento explícito e testes.
- Mapear unidades `amount_micros`, orçamento compartilhado/individual, estratégia de lance, calendário/fuso e permissões por recurso. Não generalizar isso para outras APIs.
- Confirmar IDs e `resourceName` dentro da conta correta, inclusive no read-back e na reconciliação.
- Descobrir campanhas existentes e preservar associação de budget/árvore de recursos. Pausa/ativação de filhos e pai precisam de semântica testada.
- Evoluir relatórios para proveniência/horário/granularidade suportados, revisão tardia e cobertura. Verificar a semântica documentada de valores zero omitidos.
- Gate: testes existentes não regridem e o adaptador extraído passa pelos mesmos contratos; evidência externa permanece específica ao cenário executado.

### 21.2 Meta Ads — `ADS-META-01`

Base: publicação de imagem para site, recursos de página/pixel/público, status, orçamento e insights em `advertising.ts`/`resources.ts`.

- Preservar os formatos existentes e mapear objetivos nativos vigentes; não afirmar que todo objetivo/placement ou categoria regulada já funciona.
- Verificar conta, Business, página/identidade, pixel/dataset, públicos e permissões necessárias para cada etapa.
- Upload de imagem e reutilização de hash devem ser vinculados à conta e ao conteúdo correto. Vídeo/carrossel, se incluídos, são formatos adicionais com specs/testes próprios.
- Criação de campanha, conjunto e anúncio precisa de passos duráveis com IDs separados e estado pausado confirmado nos níveis adequados.
- Diferenciar `status` configurado, `effective_status`, moderação, erro de criativo e entrega. Não mapear tudo para active/paused.
- Verificar daily/lifetime budget, regras de scheduling e fuso. Ajustes e estimativas nativas não autorizam exceder uma revisão local.
- Relatórios de `actions/action_values` precisam conservar definição de conversão/atribuição, ausência e revisões; não declarar deduplicação com Google.
- Gate: retomada após falha parcial não duplica recursos confirmados; mudanças de conta/página/mídia invalidam reuso e aprovação.

### 21.3 TikTok Ads — `ADS-TT-01`

Base atual: token + advertiser ID e consulta de dados do anunciante. Não há publicador TikTok.

- Verificar contrato atual, acesso do app/advertiser e scopes para campanhas, grupos, criativos, identidades e reporting.
- Escolher um primeiro produto/objetivo e formato de vídeo para website se o contrato e a conta permitirem. Spark Ads/identidade de criador não entram implicitamente nesse formato.
- Modelar campanha → grupo → anúncio e recursos de vídeo/identidade, pixel/eventos, localidades/audiências/placements e objetivo de otimização.
- Implementar upload/processamento de vídeo, regras de duração/proporção/codec e status de reprovação. IDs devem pertencer ao advertiser correto.
- Verificar onde a API suporta criação desabilitada/pausada, em quais níveis e com quais códigos nativos. Não enviar a string genérica `PAUSED` por analogia.
- Mapear orçamento/lance mínimo e unidade, timezone e scheduling; bloquear configuração inválida com orientação específica.
- Implementar alterações de estado/orçamento e reports com paginação/janelas/latência reais. Documentar idempotência e caminhos de reconciliação antes da primeira escrita.
- Gate: árvore completa em conta de teste autorizada quando disponível, ou código/contratos automatizados com status de homologação explicitamente pendente; nenhum sucesso fabricado em produção.

### 21.4 Spotify Ads — `ADS-SP-01`

Base atual: token Ads e consulta de uma conta informada. O projeto oficial de referência distingue businesses, ad accounts e operações de campanha; não inferir uma descoberta top-level inexistente.

- Verificar a versão vigente da Ads API, catálogo de produtos/objetivos, elegibilidade do aplicativo e grants da conta.
- Escolher formato inicial documentado; áudio exige arquivo, possíveis assets acompanhantes, validação e processamento nativo. Não transformar um arquivo de imagem em um anúncio de áudio.
- Implementar a hierarquia nativa e os recursos de segmentação/placement que o produto escolhido realmente oferece.
- Verificar suporte a draft remoto, validação e criação pausada; draft e paused são capabilities diferentes.
- Confirmar unidades/escala de orçamento, bid e spend separadamente. A normalização não pode assumir a escala Google ou Meta.
- Modelar mídia em processamento, mínimo de audiência quando aplicável, revisão/moderação, publicação e observação de entrega.
- Implementar reports agregados e/ou assíncronos conforme contrato, com cobertura, atribuição, atraso e identificadores reais.
- Gate: nenhum contador/custo da fixture aparece no runtime; fontes nativas de estado e gasto alimentam o mesmo modelo unificado.

### 21.5 Microsoft Advertising — `ADS-MS-01`

Base atual: consultas REST de usuário e contas usando OAuth + developer token.

- Verificar o contrato vigente dos serviços necessários e as combinações CustomerId/AccountId/manager; a consulta de contas não comprova escopo de escrita.
- Primeira fatia recomendada: pesquisa e anúncio responsivo, conforme suporte da conta, sem clonar payload Google diretamente.
- Modelar campanha, grupos, budget, anúncios, palavras-chave, negativas e extensões/assets realmente suportados.
- Escolher REST/SDK/SOAP somente após confirmar a operação oficial. XML, se necessário, exige parser seguro sem XXE e limites; não remover TLS.
- Mapear valores monetários, status, shared budgets, fuso/calendário, partial errors e IDs retornados por item.
- Reporting pode gerar tickets/arquivos assíncronos; persistir estado do relatório e evitar que “pendente” vire zero.
- Gate: contas de manager não podem fazer o destino operar um AccountId diferente; respostas e resultados parciais são validados por item.

### 21.6 Pinterest Ads — `ADS-PI-01`

Base atual: listagem de ad accounts no contrato v5.

- Verificar escopos de anúncios e Pin/board, recursos compartilhados e direitos de escrita por conta.
- Selecionar objetivo/formato inicial suportado, com specs de campanha/grupo/anúncio e vínculo de Pin real.
- Criar/publicar um Pin pode produzir conteúdo orgânico visível: isso é um efeito externo próprio e deve constar da revisão, mesmo sem gasto imediato.
- Implementar validação de imagem/vídeo conforme o formato, recursos de segmentação e distribuição, orçamento/lance/unidades e calendário.
- Tratar paginação/bookmarks, limites e erros nativos sem truncamento silencioso.
- Implementar status, pausa, ativação, orçamento e analytics com origem/unidade/janela preservadas.
- Gate: recurso de mídia/Pin/conta de outro workspace ou conta externa não pode ser reutilizado por troca de IDs.

### 21.7 LinkedIn Ads — `ADS-LI-01`

Base atual: consulta de contas via REST com versão de API e protocolo Rest.li explícitos.

- Revisar a versão mensal suportada e expiração; não fixar indefinidamente uma versão que pode sair de suporte.
- Confirmar aprovação do produto de Marketing API e permissões para account, campaign group, campaign, creative e organização/conteúdo.
- Modelar URNs e IDs numéricos sem perda de precisão. URN de organização não é intercambiável com conta de anúncio.
- Escolher formato inicial oficialmente acessível, por exemplo imagem patrocinada se suportada. Criar conteúdo orgânico patrocinável tem uma autorização/efeito próprios.
- Validar targeting facets e recursos nativos consultados; não aceitar texto livre como uma URN verificada.
- Implementar hierarquia, estados, budgets e analytics conforme contrato, com reporte de regras de audiência e acesso específicas.
- Gate: header de versão/protocolo, identidade de owner/account e escopos acompanham todo request; mudanças nativas invalidam revisões incompatíveis.

### 21.8 Snapchat Ads — `ADS-SNAP-01`

Base atual: consulta de uma ad account por token e UUID.

- Verificar direitos na organização/conta e modelo campaign → ad squad → creative/ad conforme o contrato atual.
- Escolher um formato inicial de vídeo/imagem suportado; validar proporção, duração, mídia, identidades, placement e recursos associados.
- Upload e status de processamento precisam de etapas e vínculos duráveis; sub-request com falha em um response global não é sucesso.
- Confirmar orçamento/lance e unidades do ad squad e das métricas; não reutilizar conversores de minor units sem evidência.
- Implementar estado configurado/moderação/entrega por nível, mudanças e relatórios com fuso/período/granularidade.
- Gate: UUIDs de conta/recurso, resultado de cada sub-request e relação pai-filho são validados antes de confirmar uma etapa.

### 21.9 Amazon Ads — `ADS-AMZ-01`

Base atual: perfis v2 por região com token e ID do aplicativo. Isso não implementa Sponsored Products, Sponsored Brands ou DSP.

- Escolher um produto inicial explicitamente; Sponsored Products só é candidato quando conta/perfil/mercado/itens elegíveis e contrato permitem.
- Verificar host regional, client ID, token e profile scope de cada operação. Um profileId correto no host errado não é uma campanha válida.
- Descobrir/validar produtos e identificadores reais do catálogo quando exigidos; não adaptar uma URL genérica de landing page como se fosse um ASIN.
- Modelar campanhas, ad groups, anúncios/produtos e targeting por palavra-chave/produto conforme o produto selecionado.
- Preservar budgets, bids, moeda, timezone, placements e limitações do produto. Outros produtos Amazon são novos adaptadores/formatos, não um toggle universal.
- Implementar relatórios assíncronos e downloads seguros, limites de decompression e revisões de atribuição.
- Gate: ausência de produtos elegíveis gera motivo real e nenhum anúncio artificial; não declarar integração Amazon inteira concluída ao entregar um produto.

### 21.10 Redes adicionais

Reddit, X e outras plataformas podem entrar no roadmap depois do mesmo dossiê e dos mesmos gates. Não adicionar um campo de token e marcar suporte a campanha sem implementação. Priorizar por contrato disponível, formato necessário e valor para os usuários, sem prometer acesso por existir um SDK.

<a id="backlog"></a>

## 22. Backlog executável e dependências

Todos os itens desta tabela são **pendentes de implementação/revalidação futura**. O documento não os conclui. Dividir em PRs/checkpoints pequenos; não misturar nove integrações e uma migração estrutural em um único diff sem revisão.

| ID          | Prioridade     | Trabalho / arquivos principais                                    | Depende de                        | Critério objetivo de aceite                                                                      |
| ----------- | -------------- | ----------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------ |
| BASE-01     | P0             | Revalidar baseline, zeros/ausência, capabilities, chaves e testes | Nenhum                            | Inventário atualizado com caminhos/SHAs e divergências; sem alegação de live validation          |
| BASE-02     | P0             | Dossiês de APIs e matriz por operação/formato                     | BASE-01                           | Fontes, versões/hash, auth, unidade, estado, quota e reconciliação documentados                  |
| BASE-03     | P0             | Caracterização dos fluxos Google/Meta e jobs legados              | BASE-01                           | Testes de payload/estado/replay existentes preservados antes da refatoração                      |
| CI-01       | P0             | Portabilidade dos testes novos e inclusão em cobertura/Windows    | BASE-01                           | Resolver `postgres-linux`/Chromium hardcoded; seleção CI cobre conectores e não pula em silêncio |
| REG-01      | P0             | Registro de adaptadores/capabilities contextual                   | BASE-02                           | Cap de conexão não habilita escrita/métricas; versão e grant verificados                         |
| DB-01       | P0             | Identidade canônica de contas/grants/recursos externos            | BASE-01                           | Duas conexões da mesma conta não duplicam identidade/gasto; RLS/FKs corretos                     |
| DB-02       | P0             | Destinos/revisões e ponte para UUIDs legados                      | DB-01, BASE-03                    | Duas contas do mesmo provedor em um plano, IDs antigos preservados                               |
| DB-03       | P0             | Operação-pai, execuções, etapas, ledger e outbox                  | DB-02                             | Enqueue transacional e unicidades revisadas, sem replay de aprovação                             |
| DB-04       | P0             | Upgrade/restore/round-trip e cutover                              | DB-01..03                         | Restore/upgrade de 0011 e prefixes permitidos sem perder dados/jobs                              |
| AUTH-01     | P0             | Grants/scopes, rotação, refresh e revogação                       | REG-01, DB-01                     | Credencial não cruza conta/workspace; expiração/replay/concor­rência testados                    |
| SPEC-01     | P0             | Envelope + schemas discriminados por plataforma/formato           | REG-01, DB-02                     | Payload incompatível é recusado; IA não inventa IDs ou suporte                                   |
| EXEC-01     | P0             | Extrair Google/Meta para interface comum versionada               | BASE-03, REG-01                   | Regressões equivalentes; nenhum efeito financeiro novo implícito                                 |
| EXEC-02     | P0             | Operação-pai e execução independente por destino                  | DB-03, SPEC-01, EXEC-01           | Um filho confirma e outro falha/incerto; resultado persiste após reinício                        |
| EXEC-03     | P0             | Reconciliação de escrita e codecs/chaves versionados              | EXEC-02, BASE-02                  | Crash pós-aceitação não gera criação duplicada; incerteza conserva reserva                       |
| EXEC-04     | P1             | Prioridades, cancelamento restante e encerramento                 | EXEC-02..03                       | Pausa não sofre starvation; cancelar não desfaz efeitos anteriores                               |
| MONEY-01    | P0             | Money/unidades/moedas/janelas e reservas por conta                | DB-03, BASE-02                    | Sem float/dupla contagem; concorrência não excede autorização local                              |
| MEDIA-01    | P1             | Tipos/validação/upload/processamento de assets                    | BASE-02, SPEC-01                  | Arquivo inválido/recurso de outra conta nunca chega à publicação                                 |
| INV-01      | P1             | Descoberta paginada de contas/campanhas externas                  | DB-01, REG-01                     | Inventário sem planos fictícios e com cobertura por conta                                        |
| INV-02      | P1             | Adoção e controle explícito de campanhas externas                 | INV-01, EXEC-02                   | Leitura não vira escrita; alteração externa invalida revisão                                     |
| MET-01      | P0             | Fatos/revisões, sync runs e proveniência                          | DB-01, BASE-02                    | Zero/ausência, unidade, moeda/fuso/atribuição e versões preservados                              |
| MET-02      | P1             | Coleta/tickets/paginação e scheduler adaptativo                   | MET-01, AUTH-01                   | Partial/failed não apaga fatos nem vira cobertura completa                                       |
| MET-03      | P1             | Projeções e agregações autorizadas do dashboard                   | MET-01..02, INV-01                | Conta duplicada não dobra gasto; totais mostram cobertura/moeda                                  |
| UI-01       | P1             | Dashboard de leitura e drill-down                                 | MET-03                            | Todas as conexões aparecem com estado real de suporte/cobertura                                  |
| UI-02       | P1             | Outbox → SSE via fetch + replay                                   | DB-03, UI-01                      | Sem janela de perda, sem token em URL e sem vazamento entre workspaces                           |
| UI-03       | P1             | Centro de ações, prévias e lote por destino                       | EXEC-02..04, UI-01                | Enqueue/ack/observação distintos; clique duplo/reconexão seguros                                 |
| MONEY-02    | P1             | Guardião de gasto observado e alertas                             | MONEY-01, MET-02..03              | Dados stale/ausentes não são zero; ação determinística auditável                                 |
| MONEY-03    | P1             | Pausa de emergência orquestrada                                   | MONEY-02, EXEC-04, UI-03          | Resultado por campanha, inclusive recusa/incerteza; sem promessa de estorno                      |
| ADS-GO-01   | P1             | Fatia Google revisada e inventário/reporting                      | EXEC-01..03, MET-01               | Pesquisa mantém contrato e integra o modelo novo sem regressão                                   |
| ADS-META-01 | P1             | Fatia Meta revisada e inventário/reporting                        | EXEC-01..03, MET-01, MEDIA-01     | Hierarquia pausada/estados/recursos preservados                                                  |
| ADS-TT-01   | P1             | Fatia TikTok do item 21.3                                         | REG, AUTH, SPEC, EXEC, MEDIA, MET | DoD do adaptador e testes nativos do formato escolhido                                           |
| ADS-SP-01   | P1             | Fatia Spotify do item 21.4                                        | REG, AUTH, SPEC, EXEC, MEDIA, MET | DoD do adaptador, áudio e unidades corretas                                                      |
| ADS-MS-01   | P2             | Fatia Microsoft do item 21.5                                      | Mesmos fundamentos                | Hierarquia, partial errors, conta e reporting corretos                                           |
| ADS-PI-01   | P2             | Fatia Pinterest do item 21.6                                      | Mesmos fundamentos                | Pin/efeitos orgânicos revisados, targeting e métricas reais                                      |
| ADS-LI-01   | P2             | Fatia LinkedIn do item 21.7                                       | Mesmos fundamentos                | Versão/URNs/organização/scopes e estados corretos                                                |
| ADS-SNAP-01 | P2             | Fatia Snapchat do item 21.8                                       | Mesmos fundamentos                | Asset processado e sub-requests conferidos                                                       |
| ADS-AMZ-01  | P2             | Um produto Amazon do item 21.9                                    | Mesmos fundamentos                | Perfil/região/catalogo/unidades/reporting corretos                                               |
| AI-01       | P2             | Propostas/comandos baseados em capabilities                       | SPEC-01, UI-03                    | Modelo não executa diretamente nem inventa recursos/estatísticas                                 |
| OBS-01      | P1             | Observabilidade, SLO e incidentes                                 | DB-03, MET-02, UI-02              | Métricas internas/traços sanitizados e alertas úteis                                             |
| TEST-01     | P0 contínuo    | Testes de contrato/caos, RLS e cenários financeiros               | Cada fatia                        | Matriz da seção 24 vinculada às mudanças, sem relaxar assertions                                 |
| TEST-02     | P2             | Benchmark/recovery e testes sustentados                           | UI-02, EXEC-04, MET-03            | Carga declarada e resultados por status/cobertura, sem extrapolar capacidade                     |
| TEST-03     | Por capability | Evidência externa opt-in/autorizada                               | Adaptador correspondente          | Operação/conta/formato e limites registrados; ausência fica pendente                             |
| REL-01      | P2             | Windows, pacote, README e proveniência                            | Gates concluídos                  | Build limpo, hashes/remoto, teste Windows quando realizado e notas verdadeiras                   |

Os grupos REG/AUTH/SPEC/EXEC/MEDIA/MET nas dependências das fatias representam os itens anteriores relevantes; não exigem que todos os provedores estejam prontos. Um formato pode ter dependências adicionais identificadas no dossiê.

### 22.1 Ordem prática de entrega

1. **F0 — caracterização:** BASE/CI, fontes e gates. Preservar o produto existente e registrar os bloqueios externos sem esperar credenciais pessoais.
2. **F1 — núcleo:** identidade, revisões, operação-pai, ledger/outbox, compatibilidade e grants. Refatorar Google/Meta sob testes antes de ampliar a matriz financeira.
3. **F2 — inventário e painel real inicial:** leitura de campanhas/métricas Google/Meta e projeções; incluir as demais conexões com cobertura real/indisponibilidade, sem números de preenchimento.
4. **F3 — TikTok e Spotify completos por formato:** não apenas conexão. Cada fatia entrega recursos/mídia/revisão/escrita/controle/relatórios e aparece no dashboard.
5. **F4 — Microsoft/Pinterest e LinkedIn/Snapchat/Amazon:** repetir a mesma fatia e matriz, respeitando produtos/acessos específicos.
6. **F5 — operação unificada:** lotes independentes, emergência, scheduler, frescor, correções, limites e observabilidade sob falhas.
7. **F6 — distribuição e evidência:** Windows, arquivos e fonte/README compatíveis com o que de fato entrou na entrega.

A coleta/dashboard e os dossiês podem avançar em frentes independentes quando não alteram a mesma migration/contrato ou runtime. Não iniciar rebuild/extração enquanto suites nativas usam os mesmos arquivos. Integração financeira só depois dos fundamentos de certeza/limites.

### 22.2 Definition of Done por adaptador

- Contrato oficial e escopo do produto/formato registrados; unidades, estados e auth revisados.
- Implementação real de todas as operações anunciadas para aquela fatia, com recursos/contas reais na requisição; capability não anuncia função ausente.
- Validação local, revisão, política/grant e revalidação no envio; no mínimo a segurança financeira exigida pela operação.
- Criação controlada/pausada somente se garantida pelo contrato, passos duráveis, reconciliação e resultado por recurso.
- Ativação/pausa/orçamento e coleta seguem semântica nativa; erros, parcialidade e indisponibilidade são honestos.
- Inventário/reporting alimentam dashboard com proveniência, unidade, cobertura e frescor; nenhum dado fictício.
- Testes automatizados positivos/negativos/caos passam e pacote não contém fixtures/segredos.
- Evidência de conta real existe quando alegada. Se não foi obtida, marcar homologação como pendente; não substituir por garantia verbal.
- Documentação e README distinguem implementação, autorização da conta e homologação. Não chamar o provedor inteiro de “completo” ao entregar somente um formato.

## 23. Observabilidade e suporte — PROPOSTA

Métricas internas, sem confundir com métricas de campanha:

```text
queue_depth{class,provider} / oldest_job_age
claim_latency / lease_renewal_failures / uncertain_steps
provider_request_latency / provider_status_class / rate_limit_events
sync_age / coverage_gap / report_pending_age / revisions_applied
outbox_backlog / stream_replay_lag / slow_subscribers
dashboard_query_latency / projection_age
reservation_conflicts / unresolved_exposure / emergency_pause_age
```

Usar labels de cardinalidade limitada. Não usar accountId, campaignId, URLs com query, emails ou tokens como labels de um sistema de métricas. IDs de correlação controlados ficam em eventos/auditoria autorizados, com retenção definida.

Alertar sobre escrita incerta sem reconciliação, coleta muito antiga para a regra de gasto, repetição de token expirado, backlog que impede pausa, projeção parada, drift de schema e quotas. Um alerta interno não deve gerar uma notificação alarmista em cada frame do dashboard; deduplicar e permitir resolução.

Não registrar bodies/headers/erros nativos brutos. Guardar somente os campos seguros necessários à reconciliação; request IDs e receipts precisam de política de confidencialidade/retencão. URLs assinadas de mídia/relatório são credenciais temporárias e não entram em logs ou outbox.

<a id="testes"></a>

## 24. Matriz de testes e aceitação

### 24.1 Camadas de evidência

| Camada                | Ambiente                                         | O que afirmar                                                                          |
| --------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Domínio/compiladores  | Dados controlados                                | Regras e conversões nos casos testados                                                 |
| Contrato do adaptador | Transport fixtures, schemas oficiais versionados | Método/path/headers/payload e parsing coerentes com a referência usada                 |
| Integração local      | PostgreSQL/API/worker reais                      | Transações, isolamento, persistência, claims e recuperação locais                      |
| UI                    | Chromium/Electron com backend local              | Interação, estados, segurança de mensagens e acessibilidade                            |
| Runtime Windows       | Pacote instalado em Windows                      | Instalação, abertura, DPAPI, upgrade, retomada e desinstalação nos cenários realizados |
| Plataforma real       | Conta autorizada e escopo/limites explícitos     | Somente operação, formato e permissões efetivamente observados                         |

Fixtures nunca comprovam efeito remoto. Por outro lado, não usar a ausência de conta pessoal do mantenedor como desculpa para deixar o código num stub ou exigir que ele forneça tokens no chat.

### 24.2 Cenários obrigatórios

| ID   | Cenário                                              | Resultado exigido                                                                                             |
| ---- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| T-01 | Clique duplo/replay de confirmação                   | Uma operação local válida; aprovação não consumida duas vezes                                                 |
| T-02 | Dois destinos: um confirma, outro rejeita            | Resultado parcial durável e independente                                                                      |
| T-03 | Crash após aceite remoto, antes do receipt           | Incerto, reserva conservada, nenhuma repetição cega                                                           |
| T-04 | Lease expira enquanto request está em voo            | Worker antigo não finaliza localmente; efeito remoto reconciliado                                             |
| T-05 | Política/plano/mídia/grant alterado após revisão     | Revisão inválida, nenhuma escrita não autorizada                                                              |
| T-06 | Duas contas no mesmo provedor/plano                  | IDs, budgets, recursos e fatos sem colisão                                                                    |
| T-07 | Duas conexões para uma mesma conta                   | Um inventário/fato; sem soma duplicada de gasto                                                               |
| T-08 | Mesma conta externa em workspaces diferentes         | Isolamento total, sem suposta autoridade global automática                                                    |
| T-09 | Campanha externa descoberta                          | Leitura permitida; adoção/revisão antes da escrita                                                            |
| T-10 | Credencial expira/rotaciona/revoga em voo            | Escopo revalidado, segredo protegido e certeza correta                                                        |
| T-11 | Falha HTTP/JSON/sub-request/200 com erro             | Nenhum sucesso artificial ou corpo bruto na UI                                                                |
| T-12 | Arquivo falso, bomba comprimida, URL privada         | Nenhum upload/download inseguro, XXE ou SSRF                                                                  |
| T-13 | Resposta vazia integral versus parcial/pending       | Só a integral pode confirmar janela vazia                                                                     |
| T-14 | Zero explícito versus campo ausente                  | Distinção mantida conforme semântica do contrato                                                              |
| T-15 | Relatório corrigido para cima/baixo                  | Revisão aplicada sem duplicação e sem regra max artificial                                                    |
| T-16 | Query antiga termina após uma mais nova              | Não sobrescreve um snapshot logicamente mais recente                                                          |
| T-17 | Moedas, unidades, timezones e DST distintos          | Conversão exata/agrupamento e janelas corretas                                                                |
| T-18 | Buckets diários e horários sobrepostos               | Não somar o mesmo fato duas vezes                                                                             |
| T-19 | Conversões/alcance entre redes                       | Não inventar deduplicação/comparabilidade                                                                     |
| T-20 | Nenhuma coleta e painel recém-aberto                 | Indisponível, sem custo/curva zero de preenchimento                                                           |
| T-21 | Quota/rate limit/report demorado                     | Backoff/fairness e estado de atraso reais                                                                     |
| T-22 | Muitas abas/assinantes lentos                        | Não multiplicar API calls nem esgotar pool/admission                                                          |
| T-23 | Outbox perdida no NOTIFY/reconexão                   | Replay durável, sem janela de perda snapshot→stream                                                           |
| T-24 | Evento duplicado/fora de ordem/cursor estranho       | Aplicação idempotente ou rejeição/novo snapshot                                                               |
| T-25 | Sessão/membership revogada durante SSE               | Stream interrompido e nenhum novo evento indevido                                                             |
| T-26 | Dashboard inclui conta sem permissão de métrica      | Cobertura parcial explícita, não zero nem conta escondida                                                     |
| T-27 | Reservas concorrentes perto do teto                  | Admissão transacional correta sem perder incerteza                                                            |
| T-28 | Ajuste negativo em gasto com escrita incerta         | Reserva não liberada indevidamente                                                                            |
| T-29 | Emergência durante backlog/rate limit                | Prioridade, resultado por recurso e reconciliação                                                             |
| T-30 | Usuário fecha app/suspende computador/offline        | Estado de monitoramento honesto e retomada sem duplicatas                                                     |
| T-31 | Atualização externa de budget/status                 | Drift detectado e revisão antiga invalidada                                                                   |
| T-32 | Upgrade/restore 0011 e anteriores                    | UUIDs/grants/fatos/leases/checksums preservados                                                               |
| T-33 | Rebuild ou extração concorrente de runtime           | Procedimento impede interferência; nunca validar a execução afetada como estável                              |
| T-34 | Código/fonte e instalador divergentes                | Build recusado ou release bloqueada; manifesto exato                                                          |
| T-35 | UI recebe título/stack/SQL nativo malicioso          | Mensagem controlada; nada bruto no fluxo do usuário                                                           |
| T-36 | Scanner anti-simulação passa                         | Registrar somente o resultado do scanner, sem transformá-lo em garantia integral                              |
| T-37 | Aprovação expira enquanto a API processa uma escrita | Bloquear próximos envios; preservar recibos/efeitos, reconciliação e reservas sem concluir com fence inválido |
| T-38 | Relógio do provedor/browser desalinhado              | Marcar skew/incerteza; não fabricar lag zero, frescor ou SLO atingido                                         |
| T-39 | Duas observações de conta com realm ausente          | Sem duplicidade por NULL nem merge arbitrário; resolução posterior preserva histórico                         |

Adicionar property-based tests para dinheiro/janelas/idempotência quando trouxerem cobertura não trivial. Não criar testes que apenas repetem o conteúdo de uma constante para aumentar a contagem.

### 24.3 Comandos existentes e lacunas

Na raiz da branch correta, Node 24/npm 11:

```sh
export npm_config_cache=/workspace/.npm-cache
npm ci
npm run contracts:generate
npm run contracts:check
npm run type-check
npm run lint
npm test
npm run build
npm run check:no-simulation
npm run format:check
npm run functional:prepare
npm run test:functional
npm run test:coverage
npm run desktop:test
```

Não rodar todos os comandos de rebuild em paralelo. `test:functional` e `desktop:test` fazem build; executar sequencialmente ou executar runners diretos somente após um build válido, sem alterá-lo durante a suite.

Para laboratório M0: seguir `scripts/cloud-install.sh`, `scripts/cloud-start.sh` e `npm run test:stack`. O E2E HTTPS usa CA local específica e precisa da confiança correspondente. A autorização dada nesta sessão para uma CA não autoriza substituir silenciosamente outra CA em outro ambiente. Preservar TLS e seguir o fluxo de confiança do ambiente, sem bypass. Containers/volumes e CA de teste não são o produto Windows.

O teste novo `tests/functional/ad-connections.test.mjs` precisa de portabilidade antes de rodar em Windows: caminhos dos runtimes e resolução do Chromium não podem permanecer hardcoded para Linux. Não acrescentar o nome à lista do workflow e chamar isso de teste Windows aprovado.

## 25. Segurança, revisão humana e execução real

Autorizar uma aplicação e aceitar termos de um provedor não equivalem a autorizar qualquer gasto. O fluxo deve exigir os limites e aprovações próprios do usuário que operará aquela conta. Uma autorização existente no GAIA só vale para o escopo/revisão demonstrado.

Antes de um ensaio real:

- Conta/grant autorizados e recursos identificados; nenhuma conta pessoal exigida do mantenedor.
- Objetivo, escopo, ambiente, valor máximo e período de autorização explícitos.
- Preferir sandbox e/ou criação realmente pausada quando esses modos existirem e forem adequados. Não inventar sandbox ou assumir que “teste” é gratuito.
- Consultas e validações também podem ter quota/custo próprio; documentar o efeito conhecido.
- Pausa e acompanhamento preparados, resultados sanitizados e confirmação por API/gerenciador quando disponível.
- Não ativar campanhas, publicar conteúdo orgânico, enviar mensagens, fazer uploads financeiros ou consumir saldo como consequência automática de um teste de conexão.

A conclusão deve dizer exatamente o que aconteceu: request emitido, ID confirmado, configuração observada, moderação e entrega observadas, gasto informado e horário. Resultado parcial, incerto ou sem permissão permanece explícito.

<a id="publicacao"></a>

## 26. Publicação, README e instalador

Cada entrega precisa atualizar:

1. Código/contratos/migrations/testes do escopo implementado.
2. `docs/continuidade/ESTADO-ATUAL.md` e situação dos itens deste backlog, com fonte/evidência.
3. README da branch de código e README da página principal, com download atual, novidades, recursos por plataforma e roadmap separados.
4. Manifesto do pacote com versão, source commit, hash, tamanho, plataforma de build e estado real de assinatura/Windows.
5. Logs/resultados sanitizados úteis; nunca publicar bancos, chaves, CA privada, tokens ou perfis.

Apenas README.md na master está autorizado para manter a página principal atualizada. Preservar todos os outros arquivos dessa branch e usar links para documentos da branch de desenvolvimento. Não fazer merge do código para master ou force push por este plano.

`desktop:build` exige checkpoint limpo e HEAD estável. Não editar fonte, trocar branch ou extrair runtime enquanto um build/teste usa seus arquivos. O executável deve corresponder ao source commit registrado, não a uma árvore com alterações sem commit.

Após publicar:

```sh
git status --short
git rev-parse HEAD
git ls-remote origin refs/heads/feature/gaia-0.7-reconstrucao refs/heads/master
```

Para binários, garantir regra LFS, upload do objeto e download em storage novo/vazio, comparando tamanho/SHA-256 com pointer/manifesto. Git/LFS autenticado funcionando não prova download HTTP público sem login. Workflow configurado não prova resultado CI; assinatura ausente não pode ser marcada como válida.

Não gerar uma nova versão do instalador apenas para aparentar que este plano foi implementado. Enquanto só houver mudanças de documentação, o link correto continua o 1.1.0 existente, com os limites declarados.

## 27. Riscos, decisões abertas e tratamento

| Risco/decisão                                  | Regra para a continuação                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| APIs/portais bloqueados na rede                | Registrar host/erro, usar configuração suportada e continuar tarefas independentes; não forjar contrato |
| Formato inicial de cada canal                  | Escolher explicitamente com base no dossiê; não prometer todos os formatos                              |
| Moedas e medidas não suportadas                | Bloquear conversão/ação até implementar unidade exata; painel pode mostrar indisponibilidade            |
| Relatório sem dado-as-of                       | Frescor da origem desconhecido; coleta recente não elimina atraso                                       |
| Controle 24/7                                  | Desktop atual não oferece; runtime sempre ativo requer desenho/autorização próprios                     |
| Conta administrada por terceiros               | Detectar drift; GAIA não tem exclusividade remota garantida                                             |
| Fatura/saldo sem API                           | Indisponível; não inferir de orçamento ou gasto estimado                                                |
| Credenciais reais indisponíveis                | Código/testes offline continuam; homologação fica pendente sem garantia verbal                          |
| Histórico com origem ambígua                   | Preservar como desconhecido e limitar agregação/controle                                                |
| API aceita parcialmente a criação              | Resultado por etapa; conservar IDs e reserva; reconciliar                                               |
| Nova migration concorrente                     | Revalidar manifest e replanejar números; nunca sobrescrever SQL publicado                               |
| Credencial confidencial compartilhada          | Não embutir no desktop; avaliar backend separado ou credenciais próprias do cliente                     |
| Versão nova exige tabela/arquivo de mídia novo | Testar backup/exportação/restore antes do rollout                                                       |
| Fonte/download desatualizados no README        | Atualizar ambos READMEs e verificar referências remotas na mesma entrega                                |

Decisões podem mudar a ordem, mas não dispensam prova, isolamento, unidade, limites ou honestidade da interface.

## 28. Primeira sessão de implementação sugerida

Executar BASE-01/02/03 e CI-01 em uma fatia limitada:

1. Confirmar a base e gerar um inventário de contratos/tabelas/capabilities com divergências do plano.
2. Rodar somente verificações necessárias com o ambiente disponível; declarar claramente o que não executou.
3. Corrigir a portabilidade/seleção dos testes novos, sem alterar as assertions de negócio para esconder falhas.
4. Caracterizar Google/Meta e produzir ADR do núcleo canônico/operação-pai antes de uma migration irreversível.
5. Escolher a primeira migração aditiva e uma primeira fatia completa, mantendo o produto atual utilizável.
6. Salvar checkpoint e atualizar backlog/continuidade com o próximo passo concreto.

Não é necessário solicitar novamente “posso continuar?” a cada marco de código já autorizado. Credenciais, permissões de provedores, gasto/publicação reais e infraestrutura nova continuam sujeitos ao escopo efetivamente concedido.

## 29. Checklist de encerramento de qualquer continuação

- [ ] Branch/HEAD e diferenças locais registrados; nenhum trabalho do usuário perdido.
- [ ] Tarefas identificadas como implementadas, testadas, propostas, bloqueadas ou sem evidência externa.
- [ ] Nenhuma conta/estatística/sucesso artificial no produto; fixtures fora do payload.
- [ ] Permissões, versões, dinheiro, reservas e escritas incertas preservados.
- [ ] Dashboard informa cobertura, unidade, frescor e limitações reais.
- [ ] Nenhum novo conector anunciado como publicador apenas porque consulta contas.
- [ ] Código, testes úteis, contrato e documentação commitados/pushados e SHAs remotos confirmados.
- [ ] README principal aponta para o instalador que existe e descreve o recurso que foi entregue.
- [ ] Pacote novo, se houver, tem proveniência e hash remoto conferidos; Windows/assinatura/live estão marcados conforme evidência.
- [ ] Próximo chat recebe um resumo objetivo e os caminhos deste plano, sem depender do histórico desta conversa.
