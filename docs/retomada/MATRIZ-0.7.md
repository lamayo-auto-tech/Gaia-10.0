> Registro histórico da 0.7. A atualização 1.1.0 acrescenta conexão e consulta de contas TikTok/Spotify e outras redes; publicação nessas redes continua futura. Consulte [conexões 1.1.0](../ads/CONEXOES-1.1.0.md) para o estado atual.

# Situação da reconstrução 0.7.0-dev.1

Esta é uma versão **experimental e incompleta**, não a entrega integral 0.7.
Nenhuma alteração não publicada do ambiente perdido foi recuperada. As mudanças
listadas abaixo foram reimplementadas sobre a base remota 0.6.0 confirmada.

## Implementado nesta tarefa

| Área          | Alteração                                                                                                                                                              | Evidência local                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Comandos      | Revisão vinculada ao plano citado, trava síncrona contra submissão duplicada e espera Retry-After sem perder o pedido                                                  | Teste Chromium de comando, incluindo troca de plano, cota e rate limit           |
| Limites       | Exposição compartilhada entre execução e alteração de política; reservas pendentes/incertas não desaparecem; deduplicação por plano/moeda                              | Testes de exposição e fila                                                       |
| Contas        | Limites explícitos por plataforma, conta e moeda; migração 0010; configuração pelo proprietário; instalação legada exige configuração antes de novas ações financeiras | Teste concorrente: somente uma reserva aceita quando duas excederiam o teto      |
| Parada        | Pausa permanece disponível; parada de novas ações pode ser aplicada sem inventar limites ausentes                                                                      | Testes de política e execução                                                    |
| Cancelamento  | Endpoint idempotente e interface para trabalho ainda não iniciado; corrida com claim serializada; não cancela resultado incerto                                        | Testes de cancelamento e ausência de chamadas externas                           |
| Reconciliação | Atualizar status não cancela mais jobs incertos a partir de um único snapshot                                                                                          | Revisão do código; sem homologação externa                                       |
| Métricas      | Filtro por plataforma em relatório, comparação e CSV; conversões/receita/CPA/ROAS entre plataformas não são somados sem equivalência                                   | Teste funcional de banco e CSV                                                   |
| CSV           | Intervalo, moeda do plano, filtro e comparabilidade; proteção contra fórmulas com espaços iniciais                                                                     | Teste de exportação                                                              |
| Build         | Limpeza somente de saída compilada para evitar arquivos antigos de outra branch                                                                                        | Build e guard de simulação                                                       |
| Runtime       | Cache de extração verificado; bibliotecas existentes não são sobrescritas; origem validada por SHA-256                                                                 | Teste de arquivo mapeado, legado, alteração e reutilização real                  |
| Distribuição  | Metadados experimentais consistentes, build exige checkpoint e gera manifesto com commit/hash/plataforma/assinatura                                                    | Gerado em Linux e publicado como prévia no Git LFS; Windows ainda não confirmado |
| Persistência  | AGENTS.md e documento de continuidade, commits/pushes frequentes confirmados                                                                                           | Histórico da branch de reconstrução                                              |

## Encontrado e preservado

React/TypeScript, Express, PostgreSQL local, autenticação/sessões, permissões por
workspace, cofre, fila durável, campanhas, Meta e Google com credenciais manuais,
IA Gemini/OpenAI/Anthropic, voz voluntária/transcrição revisável, personalização,
backup criptografado e recuperação. Existência desses módulos não equivale a
homologação com uma conta real. Fixtures permanecem restritas aos testes.

A aparência e o nome do criador David Cruner foram preservados. TLS, assinatura
/checksum de artefatos, parâmetros de senha e limites de cobertura não foram
reduzidos para fazer os testes passarem.

## Ainda não concluído

- Publicação isolada por destino e resultados duráveis independentes em uma
  execução coordenada. Controle de pausa/ativação/orçamento/coleta já aceita
  seleção explícita, ainda em validação incremental. A projeção M0 de
  destinos ainda identifica operações antigas como compartilhadas pelo plano.
- OAuth desktop Google com loopback/PKCE/state, cancelamento, reconexão e
  descoberta paginada completa. A configuração manual anterior foi preservada;
  não deve ser anunciada como OAuth individual novo.
- Reconciliação conclusiva por operação, com evidência suficiente para liberar
  reservas incertas. Preservar a reserva é seguro, mas não conclui esse fluxo.
- Proveniência histórica completa persistida por coleta/destino, conta, moeda,
  fuso, definição de conversão e atribuição. Contexto legado permanece desconhecido.
  A moeda atual do plano não constitui prova de moeda histórica da coleta.
- Homologação de Google/Meta e contratos operacionais atuais de TikTok/Spotify.
- Execução e atualização reais do pacote em Windows; análise antivírus e assinatura
  digital legítima. Não há certificado de assinatura configurado confirmado.
- Confirmação de resultado do GitHub Actions e publicação de um instalador final
  correspondente a todo o escopo 0.7.

TikTok e Spotify permanecem indisponíveis para execução. Nenhum conector
financeiro ou campo de API foi inventado. Nenhum anúncio real foi publicado,
ativado ou teve orçamento alterado. AWS não foi usada nem implantada.

## Bloqueios externos observados

- Documentação oficial: CONNECT 403 para developers.google.com,
  developers.facebook.com, business-api.tiktok.com e developer.spotify.com.
- GitHub Actions API: Forbidden; página do workflow sem sessão acessível: HTTP 404.
  Git fetch/push funciona; isso não prova acesso à API ou ao CI.
- Ferramenta de rascunho do ambiente não confirmou a gravação dos domínios.
  Não há confirmação de que a política de rede foi atualizada.
- Google ainda depende de projeto OAuth/developer token e aprovação operacional.
  Credenciais devem ser configuradas de modo seguro, nunca enviadas no chat.

## Ensaios prolongados

1. Primeiro ensaio interrompido em ~420s por perda do PostgreSQL, coincidente com
   reextração de bibliotecas em uso. Cache corrigido; cgroup não indicou OOM.
2. Segundo interrompido em ~608s por expiração do access token fixo do harness.
   Renovação real com CSRF/single-flight adicionada, sem alterar segurança da sessão.
3. Terceiro ensaio passou no checkpoint 800d3bf: 1800,52s sustentados, 745.403
   operações, três renovações reais de sessão e integridade final confirmada.
   Hardware, latências, estados HTTP, CPU e memória estão em CARGA-0.7-dev.1.json.
   As alterações posteriores de controle por destino têm regressões separadas;
   não foram incluídas artificialmente no commit atribuído a esse ensaio.

Não confundir conflitos otimistas 409 ou sobrecarga controlada 503 com sucesso
HTTP 200. Contagens, latências, memória e CPU devem ser lidas com esses estados
separados. A carga local não mede capacidade comercial na AWS.

## Candidato publicado

Prévia experimental: `preview/gaia-0.7.0-dev.1`, commit `d0473e4`. O binário real
foi verificado novamente no remoto via Git LFS; tamanho/hash/origem e limitações
estão em `docs/installer-0.7.0-dev.1.json`. HTTP público sem autenticação retornou
404; não foi confirmado download público pelo navegador. O instalador estável
0.5 e sua branch histórica permanecem intactos.
