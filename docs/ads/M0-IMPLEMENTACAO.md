# GAIA 0.6.0 — fundação M0 Ads

Implementação limitada ao M0 autorizado pela instrução **“prossiga”**, após a arquitetura e o roadmap. Base de fontes: `474ca111be3683d712034f6704c74dbcda1e66be` (`sync/gaia-0.5-source`). Os marcos seguintes permanecem sujeitos ao checkpoint **PRÓXIMO MARCO** do prompt fornecido pelo usuário.

## Comportamento entregue

Em **Conexões**, o catálogo de anúncios consulta o backend e separa evidência documental, implementação parcial e fatos da última verificação das conexões. Meta e Google mantêm os fluxos existentes. TikTok e Spotify aparecem como conectores indisponíveis; não foram adicionados ao enum de criação de conexões. O catálogo não abre o cofre nem chama provedores. Referências de SDK fixadas por commit não comprovam habilitação de aplicativo, permissões atuais ou homologação em conta real.

No detalhe de um plano, **Estado por plataforma** mostra publicação confirmada, recursos parciais, resultado não confirmado ou ausência de publicação confirmada. Configuração, moderação e entrega são campos separados. Uma configuração ativa não comprova aprovação ou entrega; as duas últimas permanecem explicitamente não consultadas. Operações legadas são identificadas como compartilhadas pelo plano, sem atribuir seu estado agregado como resultado individual de cada destino.

O painel conserva as cores, tipografia e densidade configuráveis. Falhas de leitura são visíveis e oferecem nova consulta; nenhum erro de leitura é convertido em sucesso ou ausência de recursos.

## Contratos e persistência

- `GET /api/v1/workspaces/{workspaceId}/ad-platforms` — catálogo e observações locais das conexões do espaço.
- `GET /api/v1/workspaces/{workspaceId}/plans/{id}/destinations` — projeção local dos destinos selecionados de um plano existente.
- Autenticação e associação ao espaço são verificadas a cada consulta. Analistas podem ler. RLS impede leitura de destinos de outro espaço; a aplicação não recebe permissão direta de inserir ou atualizar destinos.
- `0009_campaign_destinations.sql` acrescenta IDs estáveis por espaço/plano/provedor. A seleção é derivada do blueprint em uma função de trigger com `search_path` fixo e execução pública revogada. Remover e readicionar uma plataforma preserva sua identidade anterior. Migrações 0001–0008 não foram alteradas.
- Jobs, etapas, recursos externos, orçamento, credenciais e aprovações existentes são preservados. A migração não reconstrói jobs, não solicita publicação e não repete escritas incertas. A projeção associa o histórico pelos IDs e pelo provedor das tabelas legadas.
- Readiness exige o ledger e os checksums atuais, incluindo 0009. Um executável antigo não deve abrir esse banco por suposição de compatibilidade.

## Recuperação

O backup pré-migração continua criptografado, autenticado e verificado por restauração isolada. A recuperação portátil aceita exatamente o ledger/checksums 0009 ou os prefixos conhecidos 0007 e 0008. Cópias antigas devem conter exatamente as tabelas antigas; destinos são derivados somente na nova base de restauração. Uma cópia antiga contendo a tabela nova, checksum divergente ou tabela desconhecida é rejeitada.

Na cópia atual, os IDs de destinos são preservados. O processo existente continua revogando sessões, acionando a parada de novas ações, exigindo revisão de operações pendentes e preservando a base original. Não é um procedimento de downgrade.

## Rastreabilidade do aceite

| Critério | Evidência                                                                                                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0-01    | Testes do catálogo com credencial salva, verificação anterior e desconexão; contrato validado na resposta HTTP real.                                                                    |
| M0-02    | RLS em consulta direta, plano de outro espaço, UUID sem associação e leituras de analista; sem acesso a segredos.                                                                       |
| M0-03    | TikTok/Spotify indisponíveis no catálogo/UI e rejeitados na criação de conexão via HTTP.                                                                                                |
| M0-04    | Plano sem recurso confirmado mantém ID, versão e blueprint após upgrade; sem ID remoto fabricado.                                                                                       |
| M0-05    | Recursos parciais e campanha confirmada são projetados separadamente; upgrade compara todas as linhas das tabelas de negócio/identidade anteriores.                                     |
| M0-06    | Jobs queued/running/uncertain e etapas são preservados byte a byte na comparação JSON de linhas durante upgrade; nenhuma chamada externa. Restore exige revisão sem reenvio automático. |
| M0-07    | Regressões de campanhas, IA, conexões, políticas, autorização, publicidade e mensageria usam o produto compilado com PostgreSQL temporário.                                             |
| M0-08    | Backup de 0008 verificado por pg_restore; cópias portáteis 0007/0008/0009, IDs atuais preservados e origem intacta.                                                                     |
| M0-09    | Chromium com interface compilada: teclado, WCAG automatizado, cores extremas, texto 18px e viewport 390px; falha de leitura e recuperação visíveis.                                     |
| M0-10    | Indisponibilidade de tabela retorna 503 sanitizado; painel oferece nova consulta. Erros existentes de provedores continuam cobertos.                                                    |
| M0-11    | Transporte instrumentado nos novos testes registra zero chamadas. Nenhuma nova rota de escrita financeira.                                                                              |
| M0-12    | Contratos gerados, documentação aprovada, changelog, integridade da base e relatório de validação acompanham o ramo de revisão.                                                         |

## Validação executada

Foram aprovados **109 casos distintos**, sem skip na validação final. Detalhes e métricas estão em [M0-VALIDACAO.json](M0-VALIDACAO.json).

- `npm run check`: contratos/tipos, ESLint, 12 testes unitários/contratos, build e guarda contra simulação.
- `npm run test:functional`: 73 casos, incluindo os seis novos testes M0, comandos, UI, segurança, recuperação e carga.
- Testes desktop + UI compilada: 15 casos; dois já pertencem à suíte funcional, portanto não são somados duas vezes.
- `npm run test:coverage`: 70 casos repetidos para medir cobertura dos módulos selecionados: **96,75% das linhas e 81,82% das ramificações**. Não é cobertura de toda a aplicação.
- Imagens de produção recompiladas; `npm run test:stack` passou com oito testes de integração e três E2E HTTPS. O teste da composição cobre a fundação operacional; os fluxos Ads usam a composição nativa nos testes funcionais.
- A loja NSS preexistente tinha um alias de CA conflitante. O teste HTTPS executou em um processo com lojas NSS temporárias isoladas por montagem; HOME e certificados existentes foram preservados, sem desativar TLS.
- A compilação Docker esgotou o disco na primeira tentativa. Somente cache descartável de build foi removido; imagens em uso, contêineres, volumes, fontes e bancos foram preservados. A repetição das imagens e das verificações afetadas passou.
- Carga local com 10/50/100 operações concorrentes, 1.000 operações por etapa e sustentação de 30 segundos. Na etapa de concorrência 100: p95 de 326,95 ms, p99 de 395,40 ms. A rajada de 220 consultas retornou 207 respostas 200 e 13 rejeições 503 controladas. Conflitos otimistas 409 são esperados nesse cenário. Isso não define capacidade comercial na AWS.
- Formatação, imutabilidade das migrations antigas e SHA do instalador anterior conferidos. Índice principal e HEAD locais preservados; nenhuma dependência nova de runtime.

## Limites e distribuição

Esta entrega é de **fontes 0.6.0 em revisão**, dependente da revisão de sincronização 0.5; não representa merge em master. O instalador público `executavelgaia2.exe` continua na **0.5.0**, SHA-256 `68583dee86db16abcbe2b066795200694d6a7dda71a96f12c64a784fc8722c9d`. Não foi reconstruído nem assinado neste M0.

Os testes locais não comprovam homologação com contas reais de anúncios, funcionamento da GUI no Windows, reputação SmartScreen, pentest independente ou capacidade SaaS para público amplo. Não houve implantação AWS. Requisitos atuais dos portais oficiais ainda precisam ser verificados para cada operação dos próximos conectores. O ensaio de carga é local e limitado aos cenários e recursos medidos.

O próximo marco é **M1A — Google Search**, conforme [roadmap](ROADMAP.md). Não iniciar TikTok, Spotify, publicação real, serviços pagos ou AWS a partir desta entrega sem o escopo correspondente.
