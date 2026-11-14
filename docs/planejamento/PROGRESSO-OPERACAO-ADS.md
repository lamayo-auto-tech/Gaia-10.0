# Atualização1.4.0 — sete formatos integrados, release em validação

Publicação inicial TikTok TRAFFIC vídeo, Spotify áudio, LinkedIn post patrocinado e Snapchat WEB_VIEW implementada junto dos três publicadores anteriores. Contas/recursos/públicos nativos, aprovação, criação pausada, recibos, controles e relatórios integrados no motor/API/UI. Amazon agora normaliza cost decimal e fuso do perfil; Microsoft Reporting assíncrono preservado. Editor guiado e descoberta de recursos adicionados. [Escopo e limites atuais](../ads/REPORTING-NATIVO.md).

Domínios documentais acessíveis após publicação do ambiente pelo usuário; bloqueios abaixo são históricos. Nenhuma configuração anterior foi reaplicada. Produto web completo e infraestrutura AWS preparados, ainda sem deploy por ausência de ferramentas/identidade AWS. Regressão completa1.4.0 em andamento; não há novo instalador disponibilizado.

O plano futuro de inventário ampliado, adoção externa, reconciliação completa, uploads adicionais, SSE/outbox e independência dos destinos legados permanece separado deste recorte. Nenhuma homologação Ads real foi executada.

---

# Continuação de relatórios nativos — 13/11/2026

Código na branch `feature/gaia-0.7-reconstrucao`, schema0016. Microsoft Reporting v13 integrado com ticket durável, polling, CSV/ZIP, moeda e Spend exato em micros/UTC. Amazon SPv3 integrado com GZIP_JSON regional e impressões/cliques; custo e fuso continuam indisponíveis, explicitamente null/incompleto. Catálogo informa os formatos nativos sem habilitar as rotas legadas. Cancelamento local de coleta não cancela o pedido remoto nem reenvia escrita incerta.

[Escopo, validação e bloqueios atuais](../ads/REPORTING-NATIVO.md). O instalador1.3.1 não contém esta continuação. Publicação TikTok/Spotify/LinkedIn/Snapchat, mídia/públicos ampliados, reconciliação completa e normalização financeira Amazon ainda não concluídos. A política de rede ativa não aplicou os seis domínios documentais já salvos no rascunho; é necessário aplicar/salvar/publicar pela plataforma. Não depende de pedir tokens em chat.

---

# Retomada de13/11/2026 — execução nativa e recuperação

Base recuperada3b01913; checkpointsf7567b1/ad73149/4c41acf enviados e conferidos no remoto. O check central passou (13 unidade/contrato, contratos/tipos/lint/build/scanner); regressão ampla em execução. Primeiros resultados expuseram expectativas de schema0014 ainda presentes nas fixtures, sendo corrigidas para0015 sem enfraquecer verificações de backup/dados.

Implementado nesta retomada: preflight contextual do worker, uso do orçamento canônico aprovado, ACK Microsoft/Amazon persistido antes da leitura de confirmação, proteção Pinterest contra ID numérico fora de contrato, restore nativo com invalidação/fencing e prefixes0007..0014, UI de limites para sete redes, testes de interface/idempotência/permissão/acessibilidade e recuperação.

Continua pendente: publicação TikTok; publicação/controle/relatórios Spotify, LinkedIn e Snapchat; reporting Microsoft/Amazon; seleção ampliada de assets/públicos e reconciliação completa de recursos parcialmente criados. Pinterest é limitado a CONSIDERATION com Pin existente. Não há homologação real das plataformas. Cinco portais documentais bloqueados pelo proxy; requisitos salvos no rascunho, ainda não aplicados. Não alegar conclusão de todos os publicadores nem deploy público.

---

# GAIA 1.3.0 — inventário e operação-pai inicial publicados

- Inventário0013: leitura paginada Meta/Google/Pinterest, conta canônica separada de grants, checkpoints/leases, isolamento por workspace e preservação de observações em falhas/restore. Não faz adoção ou controle de campanhas externas e não abrange as nove redes.
- Operação-pai0014: lote de até20 planos gerenciados distintos Meta/Google, seleção explícita de destinos, revisão com confirmações de filhos cifradas, consumo único/idempotência, revalidação financeira e estados/cancelamento por filho. Cada filho ainda usa o job legado de um plano: EXEC-02 completo e independência de destinos internos permanecem pendentes.
- A API e o Chromium exercitaram perda da resposta após commit, retry com mesma chave sem duplicação, resultados mistos, versão/credencial/sessão, limites acumulados, RLS e restore atual/prefix13. Regressão:120 funcionais e14 desktop Linux aprovados, nenhum falho/pulado.
- O executável público1.3.0 contém0013/0014, com [distribuição, origem e SHA-256 conferidos](../installer-gaia-1.3.0.json). Sete publicadores completos, codecs nativos integrados, inventário das outras redes, adoção, SSE/outbox e execução por destino continuam trabalho aberto. Domínios documentais estão salvos no rascunho da nuvem; política observada revisão1 ainda não os aplica.

# Progresso da operação unificada de Ads

Registro de execução do [plano técnico](PLANO-OPERACAO-UNIFICADA-ADS.md). Atualizado em 11/11/2026. Não transformar uma entrega do núcleo em suporte a campanhas de novas redes.

## Evolução 1.2.0 — pacote publicado e download verificado

| Item                                     | Situação                                          | Evidência e limite                                                                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MET-01                                   | Parcial implementado para Meta/Google gerenciados | Journal 0012, contexto atual verificado, snapshots integrais imutáveis, início lógico e testes de concorrência/upgrade/restore. Identidade canônica e métricas das sete redes pendentes.                            |
| MET-03 / UI-01                           | Projeção local implementada no escopo inicial     | Janela, deduplicação de identidade externa, moeda/fuso separados, total desconhecido quando incompleto, limite de 100 planos e acesso ao Studio. Inventário externo e projeção por buckets independentes pendentes. |
| BASE-02                                  | Dossiês avançaram; contratos completos pendentes  | Fontes oficiais fixadas e preparadores/parsers restritos TikTok/Pinterest/Microsoft; portais bloqueados registrados nos dossiês. Nenhuma nova capability de publicação habilitada.                                  |
| UI / REL-01                              | Aparência implementada; pacote em preparação      | Temas/contraste/teclado/mobile sob testes, versão convencional 1.2.0, origem e hash exigidos antes de anunciar distribuição. Windows/assinatura/live não comprovados.                                               |
| DB-01..03 / INV / UI-02 / ADS adicionais | Pendentes                                         | Esta entrega não conclui identidade canônica, operação-pai/outbox, inventário, SSE, mídia nem os sete publicadores completos.                                                                                       |

Detalhes funcionais e limites: [entrega 1.2.0](../ads/ENTREGA-1.2.0.md). Validação Linux: 13 unidade/contrato, 108 funcionais e 14 desktop aprovados, nenhum falho/pulado. Cobertura da seleção (105 testes): 97,60% linhas e 84,23% ramos. Distribuição `f59dc336a492efa055c1e81cca25b22e4ebad617`: [manifesto e link](../installer-gaia-1.2.0.json), upload/download LFS com armazenamento vazio e SHA-256 confirmados. Windows, assinatura e conta real sem homologação.

## Painel local inicial — UI-01 parcial (12/11/2026)

- Retomada em ambiente novo na base remota `37035c3`; nenhum rascunho local anterior encontrado.
- Contrato `DashboardSnapshot`, GET autenticado e autorizado por workspace, composição do produto e página Início com abertura do plano no Studio. Polling local a cada 15 segundos, sem enqueue, consulta ou escrita em provedores no GET.
- Catálogo das nove redes, destinos em lote, operações recentes e cobertura de até 100 planos com truncamento explícito. O escopo inicial é `gaia_managed`.
- MET-01/MET-03 permanecem pendentes: moeda/fuso/valores financeiros não são inferidos do plano ou da conexão atual. As métricas do painel retornam valores nulos e `complete=false`; esta fatia não agrega fatos legados nem calcula totais. Relatórios anteriores de Google/Meta permanecem no Studio.
- Sem SQL novo: schema 0011, upgrade/restore e instalador 1.1.1 preservados. DB-01..04, inventário externo, SSE, operação-pai e os sete publicadores seguem pendentes.
- Checkpoint inicial: `34cff345f5ce0edfca9da899fe2dbb98f304c7ee`, push e SHA remoto conferidos. Validação final registrada na continuidade.

## Primeira fatia — roteamento seguro e testes portáveis

Base: `8f908ea980db735acf70344f6718e23f832913c7`, branch `feature/gaia-0.7-reconstrucao`; schema 0011 preservado. Versão 1.1.1 publicada; [origem, arquivo e verificações](../installer-gaia-1.1.1.json).

| Item                                             | Situação nesta fatia                           | Evidência / restante                                                                                                                                                                                                                                                       |
| ------------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BASE-01                                          | Revalidado para roteamento e seleção de testes | Publicação/controle/recursos tinham bifurcações Meta/Google sem guarda comum de runtime. Os tipos TypeScript não impedem valores incorretos vindos de payloads legados ou futuras ampliações. Restante do inventário continua sujeito à revalidação por fatia.             |
| BASE-02                                          | Pendente                                       | Dossiês por operação/formato e referências oficiais versionadas precisam ser completados antes dos novos publicadores.                                                                                                                                                     |
| BASE-03                                          | Caracterização preservada                      | Regressões existentes verificam Google Search pausado, validateOnly, IDs por conta, status/orçamento, hierarquia Meta e reutilização de imagem. Novas regressões cobrem os caminhos que devem falhar antes de qualquer request/etapa. Não equivalem a homologação externa. |
| CI-01                                            | Implementado e validado no Linux               | Teste de conexões usa runtimes conforme o sistema, Chromium configurado/sistema/bundled e seleção explícita em cobertura e Windows. Workflow instala Chromium; os dez testes de conexão passaram no Linux e o resultado Windows não foi observado.                         |
| REG-01                                           | Fundação implementada; item completo pendente  | `capabilities.ts` compartilha operações com o catálogo e aplica guardas a publicação, validação, status, orçamento, insights e recursos. Contexto por grant/conta/formato/revisão depende de DB/AUTH/SPEC e permanece pendente.                                            |
| DB-01..04, AUTH/SPEC/EXEC/MET/MEDIA/INV/UI/MONEY | Pendentes                                      | Nenhuma migration nova, operação-pai, inventário externo, fato de métrica novo, SSE ou dashboard entregue nesta fatia.                                                                                                                                                     |
| ADS-TT/SP/MS/PI/LI/SNAP/AMZ                      | Pendentes                                      | Conexão/consulta de contas existentes preservadas; nenhuma nova escrita de campanha anunciada.                                                                                                                                                                             |
| REL-01                                           | Pacote 1.1.1 publicado                         | Pacote gerado de checkpoint limpo; upload LFS e download com cache vazio confirmados por tamanho/hash. Windows, assinatura e homologação real continuam sem confirmação.                                                                                                   |

### Invariantes implementadas

- Nenhum provedor desconhecido ou somente de conexão cai no publicador/normalizador Google.
- Uma credencial Meta não pode ser enviada pelo adaptador Google ou vice-versa.
- Entidades de outra plataforma invalidam o lote antes da primeira etapa, inclusive na pausa.
- O catálogo informa fatos de implementação, sem conferir permissão, grant, aprovação ou capacidade financeira a uma conta.
- `validate()` conserva a compatibilidade Meta: não alega validação remota; Google preserva validateOnly. O catálogo mantém `provider_validation` indisponível para Meta.
- A normalização de `act_` e hífens conserva os contratos existentes de Meta/Google; as demais redes exigirão seus próprios normalizadores.

### Arquivos

- `server/src/adapters/providers/capabilities.ts`: operações, suporte e guardas de runtime.
- `advertising.ts` / `resources.ts` na mesma pasta: guardas antes de efeitos, validação ou normalização.
- `server/src/modules/marketing/platform-registry.ts`: catálogo usa a mesma decisão de suporte.
- `tests/functional/provider-routing.test.mjs`: rejeição sem transporte/etapa, incompatibilidade de credenciais e entidades, capacidades e normalização.
- `tests/functional/ad-connections.test.mjs`, `package.json`, `.github/workflows/windows-desktop.yml`: portabilidade e seleção em CI/cobertura.

## Validação desta fatia

[Registro sanitizado](../ads/VALIDACAO-1.1.1.json): 13 testes de unidade/contrato, 93 funcionais e 14 desktop Linux aprovados, nenhum pulado. Cobertura da seleção: 97,42% linhas / 82,57% ramos. A seleção de cobertura inclui os novos conectores; não equivale a cobertura de todo o produto. Carga padrão curta aprovada. Não houve novo ensaio Docker M0/HTTPS, Windows ou conta real.

## Próxima fatia

1. Revalidar o HEAD e consultar a evidência desta entrega antes da próxima mudança.
2. Completar BASE-02 e o ADR de DB-01/DB-02 antes do primeiro SQL. Separar conta canônica de credenciais e recursos externos; preservar UUIDs e incertezas legadas.
3. Implementar identidade/grants e compatibilidade com backfill comprovado, RLS e testes de upgrade/restore. Confirmar o próximo número de migration, sem sobrescrever 0011.
4. Evoluir operação-pai/filhos e fatos com proveniência antes do painel financeiro e dos novos publicadores.

Não há conta pessoal do mantenedor necessária para desenvolvimento. Credenciais de testes reais devem ser configuradas fora do chat; nenhuma falta de acesso autoriza simular sucesso no produto.
