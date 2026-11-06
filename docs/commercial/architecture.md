# Arquitetura funcional 0.3

O produto desktop inclui Electron, cliente React, API Express e PostgreSQL 15.
O processo principal mantém a chave do cofre protegida pelo Windows. O renderer
fica sem Node, com isolamento de contexto, sandbox e CSP. A API usa loopback,
verifica Host/Origin e autentica as operações de negócio. O microfone só pode ser
solicitado pela origem local do aplicativo e para áudio.

```mermaid
flowchart LR
  Person[Pessoa] --> UI[React: comandos e revisão]
  UI --> API[Express /api/v1]
  API --> Identity[Contas e sessões]
  API --> Plans[Planos, políticas e aprovações]
  Plans --> PG[(PostgreSQL com RLS)]
  PG --> Jobs[Fila SQL durável]
  Jobs --> Ads[Adapters Meta e Google Ads]
  API --> Gemini[Gemini estruturado]
  API --> Messaging[Consentimento e templates WhatsApp]
  Messaging --> PG
  Jobs --> WA[WhatsApp Cloud API]
  PG --> Recovery[Cópias criptografadas e validação isolada]
```

## Fronteiras de confiança

Cada transação de negócio identifica pessoa e espaço. RLS é forçado nas tabelas
por espaço; leituras e escritas também passam por autorização na aplicação.
Proprietário configura políticas; administrador trabalha com campanhas e
conexões; analista consulta dados. A identidade de autenticação é separada da
identidade de negócio. Funções internas de fila têm grants específicos e
`search_path` fixo. A identidade de migração não é enviada ao renderer.

Senhas usam Argon2id com memória e concorrência limitadas. Tokens de sessão são
aleatórios, armazenados por hash, com refresh rotativo e revogação por replay.
Credenciais, telefones e parâmetros sensíveis de mensagens são autenticados e
criptografados por propósito/contexto. Logs não incluem corpos, chaves, URLs com
query ou erros brutos dos provedores.

## Comando e publicação

O Gemini devolve JSON validado pelo contrato. Ele não tem acesso ao cofre nem
concede autorização de execução. Um pedido de criação produz um rascunho. IDs
propostos precisam pertencer ao catálogo do espaço. Relatórios por comando usam
dados coletados; o texto do modelo não substitui os números.

```mermaid
sequenceDiagram
  participant U as Pessoa
  participant A as API
  participant G as Gemini
  participant D as PostgreSQL
  participant P as Plataforma
  U->>A: Comando e consentimento para IA
  A->>G: Contexto permitido e JSON Schema
  G-->>A: Proposta estruturada
  A->>D: Validar e salvar rascunho
  U->>A: Revisar plano, recursos e orçamento
  A->>P: Consultas e validação suportada
  A->>D: Aprovação vinculada a versões, sessão e expiração
  U->>A: Confirmar criação pausada
  A->>D: Consumir aprovação e inserir job na mesma transação
  D-->>A: Lease exclusiva
  A->>P: Criar campanha/grupos/anúncios PAUSED
  A->>D: Persistir IDs e etapas confirmadas
  A->>P: Conferir estado remoto
  A->>D: Concluir e auditar
  U->>A: Revisar e aprovar ativação separada
```

Aprovações expiram e incluem versão do plano, política, integração, credencial,
conta e conteúdo. Reserva de orçamento e criação do job são serializadas pelo
espaço. Os limites são de orçamento nominal configurado; não constituem garantia
de teto de cobrança da plataforma. Ativações e alterações conferem o estado
remoto antes e depois da operação. Alterações externas exigem reconciliação.

Criar começa pausado. Ativar habilita os filhos antes do pai. Se uma ativação ou
alteração ficar sem confirmação, o executor tenta uma pausa de segurança e
registra se ela foi confirmada. Não promete uma pausa que a API não confirmou.
Perda de lease, reinício ou resultado incerto impedem repetição cega de criação.
Retomada de falha conhecida exige nova revisão e só reutiliza etapas confirmadas
com o mesmo conteúdo/conta; conteúdo diferente não reaproveita um ID antigo.

## Loop do agente

```mermaid
flowchart TD
  Policy[Proprietário configura coleta e autonomia] --> Sync[Job coleta e reprocessa métricas]
  Sync --> Receipt[Dados e recibo de intervalo consultado]
  Receipt --> Level{Nível L2 autorizado?}
  Level -->|não| Report[Relatórios / recomendação solicitada]
  Level -->|sim| Quota[Cota diária de IA]
  Quota --> Proposal[Gemini: decisão estruturada e snapshot]
  Proposal --> Guard[Regras: amostra, atualização, confiança, limites e intervalo]
  Guard -->|bloqueada| Audit[Auditoria e motivo]
  Guard -->|permitida| Allowed{Ação habilitada pelo proprietário?}
  Allowed -->|não| Human[Aprovação humana]
  Allowed -->|sim| Queue[Fila de execução]
  Queue --> Verify[Conferir estado remoto e registrar resultado]
```

L0 permite recomendações e leituras. L1 exige aprovação de ações. L2 depende de
uma concessão explícita do proprietário, com ações permitidas, modelo e cota.
Coleta periódica também pode ser habilitada sem L2. O aplicativo precisa estar
aberto. Revogação de acesso, troca de política/credencial ou expiração bloqueiam
novas etapas. A amostra mínima e a confiança do modelo são filtros de decisão,
não uma promessa estatística de resultado comercial.

## Dados e estados

```mermaid
erDiagram
  USERS ||--o{ MEMBERSHIPS : participa
  WORKSPACES ||--o{ MEMBERSHIPS : delimita
  WORKSPACES ||--o{ CAMPAIGN_PLANS : organiza
  WORKSPACES ||--|| POLICIES : limita
  INTEGRATIONS ||--o{ CREDENTIALS : protege
  CAMPAIGN_PLANS ||--o{ APPROVALS : revisa
  APPROVALS ||--o| MARKETING_JOBS : consome
  MARKETING_JOBS ||--o{ MARKETING_STEPS : observa
  CAMPAIGN_PLANS ||--o{ REMOTE_ENTITIES : identifica
  CAMPAIGN_PLANS ||--o{ REMOTE_CAMPAIGNS : acompanha
  REMOTE_CAMPAIGNS ||--o{ METRICS_DAILY : coleta
  REMOTE_CAMPAIGNS ||--o{ METRIC_SYNC_RUNS : comprova
  CAMPAIGN_PLANS ||--o{ DECISIONS : analisa
  CONTACTS ||--o{ CONTACT_CONSENTS : registra
  CONTACTS ||--o{ NOTIFICATIONS : recebe
  DECISIONS ||--o{ CHANNEL_APPROVALS : autoriza
  NOTIFICATIONS ||--o{ NOTIFICATION_EVENTS : confirma
```

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> publishing: revisão e aprovação
  publishing --> paused: criação confirmada
  publishing --> attention: falha parcial / dúvida
  publishing --> failed: recusa sem recursos confirmados
  paused --> active: ativação aprovada e conferida
  active --> paused: pausa confirmada
  active --> attention: resultado incerto
  paused --> archived: arquivamento local
  draft --> archived: arquivamento local
  attention --> paused: reconciliação / retomada confirmada
```

Planos contêm grupos/anúncios/criativos em JSON validado e versionado. Entidades
externas têm chaves únicas por espaço/plano/plataforma/etapa. Métricas usam chave
por espaço/plano/plataforma/dia, com upsert e remoção de dados obsoletos em um
reprocessamento confirmado. Alcance/frequência não são somados entre dias.
Ausência de coleta difere de uma consulta válida que retornou zero registros.

## Comunicação e recuperação

WhatsApp usa templates aprovados compatíveis e consentimento registrado.
A fila não repete automaticamente um envio sem confirmação. Uma assinatura
HMAC válida é necessária antes de processar um webhook. Estado de entrega não
regride por evento fora de ordem; eventos que chegam antes do acknowledgement
são reconciliados. Opt-out é idempotente e invalida autorizações. Aprovação por
resposta exige número autorizado, código único, snapshot vigente e nova validação
das regras. O webhook precisa ser público HTTPS na futura hospedagem.

Snapshots antes de upgrade continuam usando `pg_dump`. A cópia portátil e a
cópia automática usam um snapshot consistente de registros PostgreSQL e arquivos
imutáveis, em formato autenticado. Esse formato permite restaurar dados somente
em tabelas e tipos de migrations conhecidas, sem executar SQL fornecido pelo
arquivo. A restauração valida constraints e envelopes em outra base, protege
chaves com DPAPI e só então muda o perfil ativo. O banco anterior é preservado.

Este runtime é desktop. Os dados e assets locais permitem trabalhar com
rascunhos sem internet; APIs externas precisam de conexão. PWA/IndexedDB e
WebAuthn são decisões para a distribuição web, não recursos declarados neste
instalador. A implantação SaaS precisará de entrada própria, TLS, gestão de
segredos adequada ao servidor, cobrança e homologação operacional.
