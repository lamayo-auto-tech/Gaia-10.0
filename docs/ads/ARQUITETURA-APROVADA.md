# GAIA — proposta de produto e arquitetura multicanal

Status: arquitetura aprovada pelo usuário em **FASE 3 APROVADA**. O texto abaixo registra o desenho; funcionalidades entregues e limites constam no relatório de cada marco.

Data: 6 de novembro de 2026. Base examinada: GAIA 0.5.0, `1863921`.
Estado: **desenho aprovado na Fase 3; execução por marcos**. As verificações externas pendentes da Fase 2 continuam bloqueadores dos canais/operações afetados. Nenhum requisito desconhecido é tratado como acesso concedido.

## 1. Resultado pretendido e fronteira atual

O usuário cria um briefing, escolhe uma ou várias plataformas, ajusta o necessário por destino, revisa o orçamento e confirma a operação. O GAIA apresenta o resultado de cada destino, inclusive quando apenas parte foi concluída. Publicar, aprovar anúncios, ativar configuração e observar entrega são eventos diferentes.

[FATO] Hoje existem `Plans`, `Execution`, `Advertising`, `Resources`, `Metrics`, `Policies`, `Integrations`, `Vault`, `TenantStore`, `MarketingWorker` e tabelas de jobs/etapas no PostgreSQL. O plano aceita Meta e Google, mas a publicação exige todos os destinos do plano; ações e confirmação são agregadas. TikTok e Spotify não têm conector no GAIA.

[PROPOSTA] Evoluir esse monólito modular. Manter React/TypeScript, Express, PostgreSQL, o cofre, as permissões e o mecanismo de fila SQL existente. Não trocar por outro broker, criar outro produto, provisionar AWS ou introduzir serviços pagos. A proposta de sincronização da versão 0.5 é independente deste desenho e não contém implementação destas funções futuras.

## 2. Componentes e responsabilidades

| Componente              | Responsabilidade proposta                                                                                                 | Base existente a preservar                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Planejamento            | Briefing, objetivos, versões e seleção dos destinos; conteúdo comum é uma intenção, não payload universal                 | `modules/marketing/plans.ts`, `domain.ts`; `Studio.tsx`   |
| Registro de plataformas | Capabilities, versão do contrato, evidência, disponibilidade do conector e elegibilidade da conexão                       | Enums e tipos atuais evoluem para registro explícito      |
| Compilador por canal    | Converte briefing + ajustes nativos em plano de execução; relata incompatibilidades, sem descartar campos silenciosamente | Mapeamentos de `adapters/providers/advertising.ts`        |
| Validação e prévia      | Validação local, validação oficial quando disponível, recursos autorizados e resumo do gasto por destino                  | `Execution.review()`, `Resources`, `Media`                |
| Orquestração            | Aprovação vinculada a uma seleção imutável de destinos, orçamento e versão; cria trabalho durável por destino             | `Execution.enqueue()`, `marketing_jobs`                   |
| Workers e reconciliação | Executam um destino, persistem cada ID confirmado e tratam resultado incerto sem duplicar recursos                        | `MarketingWorker`, `executeStep()`, funções SQL de leases |
| Adaptadores             | Autorização, recursos, criação, status, orçamento e insights conforme o contrato de cada API                              | Gateway/adaptadores atuais Meta/Google                    |
| Políticas e auditoria   | RBAC, reservas de orçamento, limites, kill switch, aprovações e registro de transições                                    | `Policies`, `TenantStore`, `Vault`, `Audit`               |
| Relatórios              | Dados por origem, coleta, moeda, fuso e atribuição; totais apenas quando comparáveis                                      | `Metrics.report()`, `compare()`, CSV                      |

```mermaid
flowchart TD
    UI[Interface e comandos em português] --> API[API Express e contratos OpenAPI]
    API --> PLAN[Planejamento e versões]
    PLAN --> REG[Registro de capabilities e evidências]
    PLAN --> COMP[Compiladores por plataforma]
    COMP --> PREVIEW[Validação e prévia por destino]
    PREVIEW --> POLICY[Políticas e aprovação]
    POLICY --> ORCH[Orquestrador de publicação]
    ORCH --> DB[(PostgreSQL: operação, jobs, etapas e reservas)]
    DB --> WORKER[Worker com lease por destino]
    WORKER --> POLICY
    WORKER --> ADAPTER[Adaptador do destino habilitado]
    ADAPTER --> REMOTE[API oficial da plataforma]
    WORKER --> DB
    REMOTE --> RECON[Consulta e reconciliação]
    RECON --> DB
    DB --> METRICS[Métricas por origem e estado agregado derivado]
    METRICS --> API
    VAULT[Cofre e grants por workspace] --> ADAPTER
    DB --> AUDIT[Auditoria de eventos e IDs confirmados]
```

TikTok e Spotify permanecem indisponíveis para execução até haver conector completo, contrato verificado, acesso configurado e validação necessária. O registro diferencia descoberta de API, implementação e autorização; não transforma uma documentação encontrada em botão funcional.

## 3. Entidades propostas

| Entidade               | Campos/semântica essenciais                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plano de marketing     | IDs e workspace existentes; briefing; versão; objetivo de negócio; referência de orçamento autorizado; destinos selecionados                                |
| Destino de campanha    | UUID próprio; `planId`; provedor; integração; conta externa; versão; especificação nativa validada; moeda; orçamento; calendário/fuso; referências de mídia |
| Operação de publicação | UUID; ator; seleção explícita de destinos/versões; tipo de ação; hash da prévia; aprovação; horário; estado agregado derivado                               |
| Execução do destino    | Operação + destino; ação; versão do contrato; chave idempotente; tentativa; estado; próximo processamento; lease; último código seguro de erro              |
| Etapa/recurso externo  | Destino e etapa; tipo nativo; ID externo confirmado; hash do pedido; instante de envio/confirmação; certeza do resultado                                    |
| Reserva de orçamento   | Workspace/conta/campanha/destino; moeda; valor inteiro; tipo/período; operação responsável; estado reservada/consumida/liberada/em reconciliação            |
| Observação de status   | Origem; código nativo permitido; configuração, moderação e entrega separadas; momento da coleta e validade                                                  |
| Grant de conexão       | Provedor/app/conta/workspace; permissões confirmadas; versão da credencial; verificação; expiração/revogação quando conhecidas; referências ao cofre        |
| Métrica                | Provedor, conta e recurso; intervalo/fuso; moeda/unidade; definição de conversão/atribuição; coletado em; disponibilidade de cada medida                    |

A primeira entrega mantém uma conta por plataforma em cada plano, sem prometer publicação em múltiplas contas do mesmo canal. O espaço pode possuir várias contas conectadas e escolher a conta de cada destino. Uma ampliação desse limite exige escopo e testes próprios.

Preservar IDs legados de plano/campanha, chaves de recursos confirmados e histórico. O novo destino referencia os registros atuais em vez de recriar anúncios remotos. Nunca apagar ou recriar dados para tornar a migração mais simples.

## 4. Estados sem equivalência falsa

Separar três dimensões, sem exigir que um provedor ofereça todas:

- **Publicação:** rascunho local, validando, validação falhou, aguardando confirmação, rascunho na plataforma, agendado, na fila, publicando, publicado, falhou, resultado desconhecido, cancelamento solicitado, cancelado antes do envio.
- **Moderação:** não submetido, pendente, aprovado, rejeitado, desconhecido ou não informado pelo provedor.
- **Configuração/entrega:** configuração ativa/pausada/encerrada separada de entrega observada/limitada/desconhecida. Uma campanha configurada como ativa não prova impressão ou aprovação de todos os anúncios.

“Agendado” só existe quando o produto implementar agendamento seguro. Caso contrário, a interface não oferece essa ação. “Pausada” só é aplicado ao recurso e nível para os quais o adaptador confirmou essa semântica.

O agregado conserva contadores e resultados por destino:

| Condição                                  | Apresentação global                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| Nenhum destino enviado                    | Rascunho / aguardando confirmação                                                          |
| Algum destino em fila ou execução         | Em andamento, com os resultados já conhecidos visíveis                                     |
| Todos os destinos selecionados publicados | Publicação concluída; moderação/entrega continuam separadas                                |
| Pelo menos um publicado e outro falhou    | Publicação parcial, identificando o que concluiu e o que falhou                            |
| Há resultado desconhecido                 | Requer reconciliação, mesmo havendo outros destinos concluídos                             |
| Nenhum publicado e todos falharam         | Publicação falhou                                                                          |
| Usuário cancelou o restante               | Destinos não enviados cancelados; resultados e incertezas dos enviados permanecem visíveis |

Não substituir o estado de um destino por um estado global. Cada observação inclui `checkedAt`, origem e validade; estado antigo aparece como desatualizado, não como confirmação atual.

## 5. Capabilities e contratos

Cada capability registra: operação, suporte do provedor, estado de implementação, versão/hash do contrato aprovado, fonte/data da evidência, requisitos de permissão, limites conhecidos, comportamento financeiro, pré-requisitos de mídia e restrições. O estado de acesso da conta é separado e recalculado no contexto do workspace.

| Capability conceitual               | Regra                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Autorizar/renovar/revogar           | Fluxo oficial do tipo de cliente; não assumir suporte universal a PKCE ou refresh                         |
| Listar contas/recursos              | Somente recursos concedidos; paginação de acordo com o contrato                                           |
| Validar localmente                  | Schema e regras de produto; não afirmar que a plataforma aceitou                                          |
| Validar no provedor                 | Só disponível quando houver operação oficial comprovada; Google tem `validate_only` documentado           |
| Criar draft remoto / criar pausado  | Habilitar apenas se a API garantir o modo solicitado; são operações diferentes                            |
| Publicar com possibilidade de gasto | Requer política, reserva e confirmação financeira específica                                              |
| Consultar status/moderação          | Informar ausência de campos em vez de inventar equivalências                                              |
| Pausar/retomar/orçamento            | Disponível por recurso e plataforma, com efeitos e limites próprios                                       |
| Consultar insights                  | Definições, unidades e atribuição do endpoint específico                                                  |
| Idempotência remota                 | Só usar quando suporte e janela estiverem verificados; não presumir que `request_id` fornece deduplicação |

[FATO/Fase 2] TikTok documenta criação com padrão `ENABLE`; Spotify mostra publicação de draft retornando campanha `ACTIVE`. Portanto, não reutilizar cegamente o pressuposto atual “publicar cria tudo pausado”. Quando só houver draft sem gasto, a ação pode ser “Preparar rascunho na plataforma”. Quando publicar puder iniciar entrega, o resumo precisa dizer isso e exigir autorização correspondente. Não criar ativo para depois pausar como substituto de criação segura.

A referência oficial Spotify determina consulta ao OpenAPI e catálogo de produto atuais. Proposta sem dependência nova de execução: aprovar/compilar um snapshot de schema no build; no workflow, conferir a referência viva e seu hash. Mudança incompatível bloqueia mutação até revisão, em vez de aceitar campos desconhecidos. Detalhes de atualização e disponibilidade dependem da leitura do contrato vivo, ainda bloqueada nesta instância.

## 6. Publicar em várias ou em uma plataforma

Ambos os modos usam o mesmo orquestrador e as mesmas proteções. A diferença é a seleção explícita de destinos, não dois caminhos com validações diferentes.

1. O usuário escolhe plataformas e contas autorizadas.
2. O compilador produz uma prévia por destino e lista o que falta ou não é compatível.
3. A revisão mostra mídia/texto/CTA/público nativos, moeda, orçamento, fuso, calendário, lance e possibilidade de gasto.
4. O usuário pode selecionar todos os destinos prontos ou apenas um. Destinos incompatíveis devem ser completados ou removidos explicitamente da operação.
5. A aprovação captura exatamente essa seleção, suas versões e o efeito financeiro. Editar destino, credencial, política ou orçamento invalida a revisão correspondente.
6. A transação local cria a operação, suas reservas e seus jobs. O worker revalida identidade, acesso, política, aprovação e lease antes de cada efeito externo.
7. Um destino falhar não apaga IDs ou resultados dos outros. O processamento interrompe o destino dependente e segue os demais somente conforme a opção de execução confirmada pelo usuário.
8. Retry é por destino/etapa: rejeição conhecida permite nova revisão; resultado ambíguo exige reconciliação antes de reenviar criação.
9. “Cancelar restantes” bloqueia novos envios. Uma chamada já enviada pode continuar ou ficar incerta; a interface não promete revertê-la. Pausar recursos já criados é uma ação separada ou compensação previamente autorizada.

```mermaid
sequenceDiagram
    actor U as Usuário
    participant UI as Interface
    participant API as API/planejamento
    participant P as Políticas
    participant DB as PostgreSQL
    participant W as Worker
    participant A as Adaptador
    participant R as API oficial
    U->>UI: Seleciona um ou vários destinos
    UI->>API: Solicita validação e prévia por destino
    API->>A: Compila e valida capacidades disponíveis
    API->>P: Confere limites e efeitos financeiros
    API-->>UI: Prévia, avisos, versões e confirmação
    U->>UI: Confirma a seleção e o gasto permitido
    UI->>API: Aprovação vinculada à revisão
    API->>DB: Transação: operação, reservas e jobs
    loop Cada destino selecionado e habilitado
        W->>DB: Obtém lease do job
        W->>P: Revalida autorização, política e reserva
        W->>DB: Registra intenção antes do envio
        W->>A: Executa a etapa aprovada
        A->>R: Operação oficial permitida
        alt Resposta e ID confirmados
            R-->>A: ID/status do recurso
            W->>DB: Persiste confirmação e resultado do destino
        else Rejeição conhecida
            R-->>A: Erro conhecido
            W->>DB: Registra falha recuperável ou ação necessária
        else Resultado ambíguo
            W->>DB: Marca desconhecido e mantém reserva
            W->>A: Consulta/reconcilia sem repetir criação
        end
    end
    UI->>API: Consulta progresso
    API-->>UI: Resultado de cada destino e agregado derivado
```

A transação PostgreSQL cobre apenas o estado local. Não há transação atômica entre plataformas e nenhuma compensação desfaz gasto já ocorrido.

## 7. Orçamento, moeda e limites

- Guardar valores inteiros com moeda e expoente explícitos; adaptar unidades ao contrato nativo. Não reutilizar a conversão de centavos/micros para moeda incompatível.
- Cada destino possui alocação explícita. Alterar o total não redistribui dinheiro silenciosamente entre canais: mostrar e aprovar as novas parcelas.
- Para múltiplas moedas, o envelope é por moeda: por exemplo, BRL e USD aparecem em totais separados. Não somar moedas diferentes ou converter sem taxa, fonte, instante e aprovação explícitos. Não introduzir serviço cambial nesta fase.
- Os limites atuais de uma moeda continuam válidos para os planos legados. Destino com moeda sem política correspondente fica bloqueado até configuração aprovada.
- Aplicar limites por workspace, campanha, conta dentro do workspace e destino/plataforma. Reservar orçamento em transação sob os locks apropriados, incluindo operações em andamento e incertas, para evitar concorrência ultrapassando os limites.
- Liberar reserva apenas quando comprovado que a ação não foi executada ou após reconciliação. Timeout não é prova para liberar orçamento.
- Os limites controlam a configuração autorizada pelo GAIA. Cobrança, overdelivery e gastos fora do GAIA seguem as regras da plataforma; não prometer teto financeiro externo absoluto sem suporte oficial verificado.

## 8. UX em português

Fluxo proposto: **Contas de anúncios → Briefing → Plataformas e contas → Ajustes por canal → Revisar por plataforma → Confirmar → Acompanhar**.

No hub, cada conexão mostra recurso/conta verificados, última verificação e ação apropriada: conectar, reconectar, testar ou desconectar. Exibir “app aguardando habilitação” ou “operação não suportada” quando for o caso; não usar conexão apenas visual.

O criador separa campos comuns dos avançados de cada canal. A revisão mostra o que o comando de IA interpretou e o que exige decisão humana. Ações primárias: “Publicar nos destinos selecionados”, “Publicar somente neste destino” e, quando aplicável, “Preparar rascunho na plataforma”. O texto da confirmação diferencia publicação pausada de uma operação que pode iniciar gasto.

O centro de atividade mostra um cartão por destino: etapa real, ID confirmado, fila/execução, moderação, configuração, erro sanitizado e reconciliação. Não usar percentual fictício. Cada destino oferece apenas ações suportadas e seguras no estado atual. Filtros por canal/conta/estado e relatórios por origem preservam a identificação do espaço e permissões.

Estados de interface obrigatórios: sem conexão, conectando, conectado com verificação, credencial expirada, sem permissão, conta sem acesso, configuração bloqueada, validação pendente/falhou, aguardando confirmação, em publicação, revisão do provedor, publicação parcial, resultado desconhecido, erro recuperável e ação necessária.

O wizard pode usar estado em memória inicialmente. Autosave só entra quando houver persistência autenticada com versão, conflito explícito e recuperação verificada; não anunciar salvamento automático antes disso. Manter personalização 0.5, foco/teclado, tamanhos configuráveis e leitura responsiva.

## 9. OAuth, governança e dados

Usar o cofre AES-GCM existente e AAD de contexto; nunca devolver credenciais salvas à UI. Grants/credenciais e recursos permanecem vinculados ao workspace, conta, versão e permissões. OAuth usa state imprevisível, TTL, consumo único, validação de redirect e PKCE quando o fluxo oficial suportar. Expiração, renovação, revogação e rotação precisam ser específicos do provedor.

**Limite arquitetural do desktop:** cifrar um segredo no computador não torna confidencial um segredo do mantenedor distribuído a todos os clientes. Não incluir app secrets no instalador. Fluxos públicos/PKCE só podem ser usados onde oficialmente permitidos; fluxos confidenciais para público amplo exigem backend controlado pelo mantenedor. A eventual hospedagem desse backend é uma decisão posterior, sem implantação AWS ou novo serviço nesta etapa. O modo técnico atual de credenciais próprias pode ser preservado, identificado como configuração avançada.

RBAC e RLS são revalidados no servidor e antes de cada efeito externo. A IA só produz intenção estruturada e dados de planejamento; não recebe tokens e não contorna aprovação, capacidade, limites ou identidade. Conteúdo de páginas, arquivos e respostas de IA é tratado como entrada não confiável.

Preservar auditoria append-only: ator, operação, destino, versões, hash do pedido, IDs confirmados, transições, horário e código seguro de erro. Registrar somente resumo redigido permitido por schema, sem tokens, respostas brutas ou audiência identificável em logs.

Mídias e audiências usam referência autenticada do workspace, validação de tipo/tamanho/conteúdo e retenção explícita. PNG/JPEG atuais não significam suporte pronto a áudio/vídeo de Ads. Formatos novos exigem validação e contrato próprios; não introduzir transcodificação externa ou dependência paga silenciosamente. Revogar consentimento impede novos usos; remoção local não implica remoção automática de anúncios já enviados.

## 10. Migração e compatibilidade propostas

Propor migrations novas após a 0008, confirmando os números no momento de implementar. Manter 0001–0008 imutáveis. A primeira migração adiciona destinos/operações e referências nos jobs, preserva recursos existentes e aplica RLS/índices. Limites/reservas e grants OAuth podem exigir migrações separadas conforme o marco aprovado.

Para registros legados, mapear cada plataforma/conta existente para um destino sem chamada externa e sem recriar campanhas. Operações antigas completas permanecem históricas. Jobs em execução/incertos não são reenviados durante a migração; aguardar drenagem segura ou manter o executor legado até tratamento explícito. Backups devem ser verificados em banco isolado antes de migrar dados reais.

Rotas existentes de `plans/review/publish/action-review/action/remote/refresh` permanecem compatíveis até a paridade ser comprovada. Novos contratos de operações/destinos serão primeiro propostos no OpenAPI canônico, regenerados e testados; os nomes conceituais deste relatório não são endpoints já implementados.

## 11. Decisões para revisão

- [ADR 001 — modelo de campanha e destinos](adr/001-modelo-campanha.md)
- [ADR 002 — registro e adaptadores](adr/002-capabilities-adaptadores.md)
- [ADR 003 — orquestração e reconciliação](adr/003-orquestracao.md)
- [ADR 004 — filas e leases PostgreSQL](adr/004-filas.md)
- [ADR 005 — credenciais e OAuth](adr/005-credenciais.md)
- [ADR 006 — métricas e unidades](adr/006-metricas.md)
- [ADR 007 — suporte e habilitação de canais](adr/007-canais.md)

Todas são **propostas**, não decisões já implementadas/aceitas. Alternativas e trade-offs constam em cada ADR.

## 12. Rastreabilidade e limites

| Achado da Fase 1                                   | Tratamento proposto                                                     | Estado atual                                     |
| -------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------ |
| ADS-01: publicação indivisível no plano            | Destino e job próprios; seleção explícita em ambos os modos             | Proposto, não implementado                       |
| ADS-02: criação incerta sem reconciliação completa | Registro de intenção/IDs, reconciliação por canal e bloqueio de reenvio | Proposto; política conservadora atual preservada |
| ADS-03: OAuth manual e desconexão local            | Grants/fluxos oficiais; distinção de clientes públicos/confidenciais    | Proposto; requisitos externos pendentes          |
| ADS-04: limites incompletos por conta/plataforma   | Reservas e políticas por moeda/conta/destino                            | Proposto, não implementado                       |
| ADS-05: moderação misturada ao estado ativo        | Três dimensões e origem/frescor explícitos                              | Proposto, não implementado                       |
| ADS-06: parâmetros e redistribuição comuns         | Ajustes nativos por destino e alocações revisadas                       | Proposto, não implementado                       |
| ADS-07: atribuição não representada por origem     | Métricas com definições, unidade, fuso e atribuição quando disponível   | Proposto, sem inventar campos ausentes           |
| ADS-08: falta de homologação real                  | Habilitação depende de contrato, acesso e evidências de cada canal      | Bloqueador mantido                               |

Retorno seguro: desligar novos envios por feature flag e preservar observação/reconciliação e dados. Voltar ao executor legado somente para operações comprovadamente compatíveis; não apagar tabelas/IDs nem repetir publicação para “recuperar”. Kill switch não desfaz anúncios ou gastos existentes.

Não há migrations, endpoints novos, conector TikTok/Spotify ou alteração do executável implementados por este documento. O roadmap detalhado com marcos/Definition of Done pertence à próxima fase do PDF, após aprovação da arquitetura.

Checkpoint do documento: **FASE 3 APROVADA** antes de avançar ao roadmap. Requisitos externos não verificados permanecem gates, independentemente da aprovação do desenho.
