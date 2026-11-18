## Homologação financeira 17/11/2026, v16

- Gateway Wallet v16: CPF com dígitos verificadores validado antes de reservar qualquer ordem com PicPay. Frontend valida antes do cadastro anônimo.
- Compras Premium já existentes são restauradas mesmo se novas vendas estiverem desligadas. Ao reabrir o Windows, uma ordem pendente pode ser reconciliada sem criar outra cobrança, com intervalo mínimo de cinco minutos.
- Foram executados 9 testes isolados de autorização Premium, 8 de recibos PicPay e 9 de CPF (26/26). Testes automatizados foram adicionados ao repositório, mas o CI completo continua sem runner.
- **Não homologado com dinheiro real**: zero licenças ativas, três pedidos incertos, um expirado, um callback em fila e nenhuma compra comprovada. [Relatório técnico](docs/comercial/HOMOLOGACAO-PICPAY-PREMIUM-20261117.md).

# GAIA comercial: checkpoint de 17/11/2026 (não é release)

- Fluxo Windows com compra anônima protegida (sem exigir e-mail comercial), abertura segura de checkout no navegador e recuperação do link de pedido existente. Liberação Premium permanece dependente de recibo verificado no servidor.
- Supabase Wallet v15 publicado: separa falha de permissão de leitura PicPay (403) da referência não encontrada (404), mantendo as solicitações incertas para revisão e consulta de recibos de clientes existentes mesmo se novas vendas estiverem pausadas.
- Correção do pacote Windows: inclui `guest-wallet-session.mjs` e `checkout-url.mjs`, verifica os arquivos do Electron e impede que o CI confunda Candidate com executável estável ou hash de outro commit.
- Site Wix atualizado e verificado: [home](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/) e [situação](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/status.html), sem links antigos apresentados como atualização homologada.
- **Pendente:** novo build Windows nativo, instalação/reabertura/desinstalação verificadas, autorização comercial da modalidade anônima, conciliação de três pedidos incertos e prova de pagamento/ativação Premium. GitHub Actions registrou falha antes de executar passos no [workflow Windows 44213291197](https://github.com/keday49c/Gaia-10.0/actions/runs/44213291197). Nenhum novo instalador comercial publicado.

# 1.4.0 — em validação, pacote ainda não gerado

- Sete formatos nativos integrados: Microsoft Search RSA, Amazon Sponsored Products manual, Pinterest CONSIDERATION, TikTok TRAFFIC vídeo, Spotify áudio, LinkedIn post patrocinado e Snapchat WEB_VIEW. Recursos existentes são selecionados/validados na conta; revisão, recibos duráveis, publicação pausada e controles preservam limites e evitam reenvio automático de resultado incerto.
- Relatórios Microsoft/Amazon assíncronos; Amazon normaliza custo exato, moeda explícita e fuso do perfil. Métricas dos novos formatos mostram custos/unidades, fuso e dados sujeitos a revisão. Não equivale a homologação em conta real ou faturamento final.
- Editor guiado e descoberta de recursos da conta, orçamento em moeda, relatório estruturado e UI móvel/acessível nos cenários testados. JSON permanece avançado.
- Produto web completo e composição AWS com banco/mídia persistentes e download do instalador preparados. Deploy depende da conexão AWS; não realizado. Não há novo instalador disponibilizado neste checkpoint.

# 1.3.1

- Motor nativo: orçamento aprovado canônico, preflight por ação e persistência de IDs reconhecidos antes da leitura de confirmação.
- Recuperação schema0015 com revisões invalidadas, fila cancelada, execução iniciada incerta e compatibilidade com prefixes exatos.
- Limites por conta das sete redes e testes nativos de UI/idempotência/recuperação. IDs Pinterest numéricos fora do contrato recusados.
- Publicadores iniciais Pinterest/Microsoft/Amazon com escopo restrito; sete integrações completas e deploy público continuam pendentes. Ver docs/ads/ENTREGA-1.3.1.md.

# Changelog

## [0.6.0] — M0 Ads, fontes em revisão

- Catálogo consultado no backend separa evidência documental, implementação e verificação anterior de conexões. TikTok e Spotify permanecem indisponíveis.
- Identidades estáveis por plano/plataforma, com migração aditiva 0009 e isolamento por espaço de trabalho.
- Painel distingue recursos parciais, publicação confirmada, configuração, moderação e entrega. Jobs anteriores aparecem como operações compartilhadas, sem reenvio.
- Recuperação portátil aceita cópias conhecidas 0007/0008 e a atual 0009, com checksums e tabelas exatos. Cópias antigas recebem destinos derivados somente na base de restauração.
- Aprovações, orçamento, credenciais, mecanismos de execução e instalador 0.5 preservados. Nenhum novo conector, instalador ou deploy AWS nesta etapa.

## [0.5.0] — Interface compacta e personalizável

- Estilo grafite/violeta discreto, ícones originais de navegação, tipografia e controles menores. Comando, lista e detalhes da campanha compartilham o espaço da tela.
- Resumo apresenta contagens reais de planos, estados e IAs configuradas; não inventa métricas de campanha.
- Estilos Obsidiana, Rubi, Maré e Papel, cores personalizadas, três famílias locais de fonte, seis tamanhos de texto, densidade, barra lateral, cantos e brilho discreto.
- Contraste do texto recalculado por superfície, incluindo fundos personalizados; navegação por teclado e tela estreita preservadas.
- Preferências antigas compatíveis; persistência desktop restrita a exibição, sem acesso geral a arquivos ou processos. Campanhas, banco, quotas e aprovações preservados.
- Inclui o diagnóstico de limites de IA da 0.4.1. Continua sem assinatura digital, homologação em contas reais ou implantação AWS.

## [0.4.1] — Diagnóstico dos limites de IA

- Erros OpenAI distinguem cota/saldo insuficiente, limitação temporária e causa não especificada. Corpos de erro do provedor não são exibidos nem registrados.
- Mensagens e links orientam para faturamento/limites da API; assinatura ChatGPT é separada da API.
- Limites locais identificam usuário/espaço e retornam o tempo até a renovação diária no fuso configurado. Não são apresentados como uma espera de 15 segundos.
- Limite por usuário do fluxo de comandos fica visível e ajustável de 1 a 50, subordinado ao limite do espaço. Sem alteração automática de cotas ou contadores.
- Falhas de comandos registram somente código seguro na auditoria; não há repetição automática de chamadas pagas.

## [0.4.0] — Personalização, mais IAs e assistente de voz

- Preparar proposta sempre mostra validações, configuração ausente e processamento; limite do pedido alinhado à API. Teste completo do clique até o rascunho salvo.
- Gemini, OpenAI e Anthropic com descoberta de modelos, cofre, propostas estruturadas e as mesmas quotas e aprovações.
- Transcrição por Gemini/OpenAI, leitura por voz com seleção e velocidade, parada e orientação de permissão do microfone. Ações permanecem sujeitas à revisão.
- Temas claro/escuro/sistema, cores e texto maior; preferências do desktop persistem entre aberturas por ponte restrita a configurações de exibição.
- Ícone original no instalador, aplicativo e atalhos; painéis personalizados, progresso real de instalação e crédito ao criador David Cruner.
- Processo opcional de assinatura Authenticode preparado. Nenhum certificado incluído: o build desta sessão permanece não assinado e o aviso SmartScreen pode continuar.
- Migration 0008 preserva as anteriores; cópias portáteis 0.3 compatíveis são verificadas em banco isolado.

## [0.3.0] — Estúdio de campanhas e execução com aprovação

- Estúdio visual e comandos em português para propor e editar campanhas Meta e Google Search com grupos, anúncios, públicos, imagens e orçamento.
- Revisão vinculada ao plano e às credenciais; publicação inicialmente pausada, ativação separada, limites, cooldown e interrupção de emergência.
- Jobs duráveis, preservação dos IDs confirmados, retomada de falhas conhecidas e bloqueio de repetição quando o resultado remoto é incerto.
- Sincronização de métricas, comparação de períodos, exportação CSV e recomendações L1/L2 limitadas pela política e pelos dados disponíveis.
- WhatsApp Business com templates, consentimento, fila e verificação dos webhooks; voz para transformar áudio em proposta editável.
- Cópias portáteis criptografadas e cópias automáticas verificadas em banco isolado, com restauração sem apagar o perfil original.
- Interface responsiva, revisão por teclado e testes de acessibilidade, segurança, concorrência, recuperação e carga.
- Runtimes incluídos no instalador Windows; contas reais, webhook público, execução da GUI Windows e implantação AWS têm validação própria ainda pendente. Evidências e limites em `docs/commercial/validation.md`.

## [0.2.1] — Inicialização e diagnóstico Windows

- Comandos nativos passam a usar spawn com stdio fechado e confirmação pelo evento exit; processos descendentes não mantêm a inicialização presa aos pipes do comando.
- Falha, sinal e timeout são distinguidos; encerramento por sinal não é aceito como sucesso.
- Ambiente dos filhos não herda substituições PG*; Windows usa o cmd.exe do sistema para as operações internas do pg_ctl.
- Cada abertura usa um arquivo de log de startup próprio, evitando reabrir um log ainda bloqueado no Windows.
- O trecho final do log de startup é convertido em categorias seguras; texto bruto e caminhos não entram no diagnóstico.
- Erro informa etapa e código; botão Copiar diagnóstico inclui somente versão, plataforma, etapa e códigos seguros. Nenhum caminho, senha, argumento ou erro bruto é incluído.
- O código genérico da imagem enviada não permite comprovar a causa naquela máquina. A confirmação no Windows continua necessária.

## [0.2.0] — Fluxos locais funcionais

- Novo instalador `executavelgaia2.exe`, com preservação do perfil M0.
- Conta inicial protegida, sessões, convites, espaços e papéis de acesso.
- Campanhas locais: criar, editar, arquivar e restaurar rascunhos.
- Cofre AES-GCM/DPAPI, formulários específicos Meta/Google Ads/Gemini e verificações reais.
- Assistente Gemini com modelo selecionado, contexto restrito e autorização por envio.
- Navegação em português, ajuda, diagnóstico separado e testes axe/teclado.
- Backup criptografado e ensaio de restauração antes das migrations aditivas.
- Publicação, métricas e automação de anúncios permanecem pendentes.

## [0.1.0] — M0

### Added

- Instalador Windows `gaiaexecutavelwd.exe`, com Electron/PostgreSQL incluídos,
  atalho, janela própria e desinstalador; sem Docker ou Node instalado pelo usuário.
- Credenciais locais protegidas por DPAPI, banco exclusivo em AppData,
  portas dinâmicas em loopback e preservação de dados ao reinstalar/desinstalar.
- Testes nativos sem Docker e workflow Windows para testar o pacote instalado.

- Fundação Compose local com API compilada, PostgreSQL, pg-boss, worker,
  scheduler e frontend HTTPS.
- OpenAPI 3.1, cliente tipado gerado, validação de respostas e Problem Details.
- Migração com checksum/lock, roles mínimas, readiness real e logs restritos.
- Backup autenticado e criptografado com restore em banco novo e limite explícito.
- Verificações unitárias, contrato, PostgreSQL, fila, recuperação e navegador.

### Changed

- Workspaces, lockfile, scripts e configuração ESM reconciliados.
- Interface mostra somente a disponibilidade real da fundação.

### Removed

- Rotas, seeds, dados e telas de demonstração do runtime; credenciais públicas e
  criptografia reversível de senha no navegador.
- Variante serverless divergente e referências operacionais à infraestrutura
  anterior no setup dedicado ao Gaia.

### Security

- Handlers legados inseguros são retirados até substituição real em M1/M2.
- Nenhum segredo de conexão ou backup é distribuído nos arquivos versionados.
- M0 ainda não implementa autenticação, campanhas, provedores ou autonomia.
