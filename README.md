<p align="center"><img src="https://raw.githubusercontent.com/keday49c/Gaia-10.0/2bd3dd716cf7b356c740f64860c1f46fe4838d71/desktop/branding/gaia.png" alt="GAIA" width="120" /></p>

# GAIA

Seu centro de campanhas, conexões e inteligência para marketing digital.
Criado por **David Cruner** para Windows 10/11 de 64 bits.

## Download

**Versão atual: GAIA 1.2.0** · Windows 10/11 x64

[**Baixar GAIA 1.2.0 para Windows**](https://github.com/keday49c/Gaia-10.0/blob/f59dc336a492efa055c1e81cca25b22e4ebad617/gaia-1.2.0-windows-x64.exe)

[SHA-256](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/gaia-1.2.0-windows-x64.exe.sha256) · [Origem e verificações](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/installer-gaia-1.2.0.json)

Abra o arquivo com sua conta GitHub e use **Download**. Upload e download LFS em armazenamento vazio foram conferidos por tamanho e SHA-256. O instalador inclui os componentes necessários. Feche o GAIA antes de atualizar; os dados ficam separados da instalação e são preservados.

Pacote sem assinatura digital. A execução do instalador no Windows e a homologação com contas Ads reais ainda não foram validadas nesta entrega.

## Novidades da atualização 1.2.0

- Dashboard na página Início com campanhas vinculadas ao GAIA, conexões, operações recentes, período e cobertura explícitos. Ações abrem o Studio e preservam revisões, aprovações e limites.
- Coletas Meta/Google registram identidade, moeda, fuso e janela históricos. Totais separados por moeda/fuso, deduplicação por campanha externa e distinção entre subtotal observado, ausência e zero confirmado.
- Migração aditiva 0012 e preservação do journal em backup/restauração, com compatibilidade testada dos prefixes legados.
- Aparência técnica com resumos operacionais, detalhes expansíveis, foco, profundidade e layout responsivo. Temas, cores personalizadas e movimento reduzido preservados.

As sete conexões adicionais continuam disponíveis para consulta de contas; os novos publicadores completos ainda estão pendentes. Inventário externo e SSE não fazem parte desta versão. Atualizar o painel lê dados locais e não publica nem consulta os provedores implicitamente.

[Validação da atualização](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/ads/VALIDACAO-1.2.0.json) · [Escopo e limites](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/ads/ENTREGA-1.2.0.md) · [Progresso do plano](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/planejamento/PROGRESSO-OPERACAO-ADS.md) · [Entrega anterior 1.1.1](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/installer-gaia-1.1.1.json)

## Em desenvolvimento após a 1.2.0

A branch de desenvolvimento contém inventário externo de leitura para Google, Meta e Pinterest, com paginação durável, cobertura explícita e retomada de consultas. Também inclui operações em lote para até 20 planos gerenciados Meta/Google, revisão com destinos explícitos, aprovação protegida, resultados por plano e cancelamento apenas antes do envio. Esses recursos ainda não integram o executável 1.2.0.

A regressão Linux deste desenvolvimento passou com 120 testes funcionais e 14 desktop, sem falhas ou testes pulados. Os sete publicadores completos, inventário das demais redes, adoção de campanhas externas e execução independente entre destinos do mesmo plano continuam pendentes. As sete conexões de consulta não equivalem a publicação.


[Progresso e pendências](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/planejamento/PROGRESSO-OPERACAO-ADS.md).

## Conexões disponíveis desde a 1.1.0

- **Mais conexões de anúncios:** TikTok, Spotify, Pinterest, Microsoft Advertising, LinkedIn, Snapchat e Amazon Ads, além de Google e Meta.
- **Credenciais de cada usuário:** formulários próprios para salvar, substituir, verificar e desconectar contas, com armazenamento criptografado.
- **Consulta real de contas:** o botão de verificação consulta a API do serviço e mostra somente recursos retornados por ela. Não são usadas contas ou resultados de demonstração no produto.
- **Experiência mais clara:** instalador e interface usam o nome GAIA, mensagens compreensíveis e informações de suporte separadas do uso cotidiano.

As novas conexões da 1.1.0 permitem verificar credenciais e consultar contas autorizadas. A criação, publicação e consulta de métricas de campanhas pelo GAIA continuam disponíveis somente nos fluxos implementados para Google e Meta. Consultar uma conta não publica anúncios.

## Serviços

| Serviço                    | Configuração pelo usuário                   | Recursos no GAIA                                                                       |
| -------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------- |
| Google Ads                 | OAuth e token de desenvolvedor próprios     | Contas, pesquisa, revisão/publicação pausada, controle e métricas                      |
| Meta Ads                   | Token autorizado da própria conta           | Contas, campanhas de imagem para site, revisão/publicação pausada, controle e métricas |
| TikTok Ads                 | Token autorizado e ID do anunciante         | Conexão e consulta da conta                                                            |
| Spotify Ads                | Token autorizado e ID da conta              | Conexão e consulta da conta                                                            |
| Pinterest Ads              | Token autorizado                            | Conexão e consulta de contas                                                           |
| Microsoft Advertising      | Token autorizado e token de desenvolvedor   | Conexão e consulta de contas                                                           |
| LinkedIn Ads               | Token autorizado para Marketing API         | Conexão e consulta de contas                                                           |
| Snapchat Ads               | Token autorizado e ID da conta              | Conexão e consulta da conta                                                            |
| Amazon Ads                 | Token autorizado, ID do aplicativo e região | Conexão e consulta de perfis                                                           |
| Gemini, OpenAI e Anthropic | Chave e modelo do próprio usuário           | Assistente, propostas e análises conforme o serviço                                    |
| WhatsApp Business          | Credenciais da própria conta Cloud API      | Contatos, templates, fila e atualizações por webhook configurado                       |

Cada serviço exige que o usuário tenha acesso à API e às contas escolhidas. Tokens temporários precisam ser substituídos quando expiram. Conexões manuais não incluem um novo assistente OAuth automático. O acesso e os custos seguem as condições de cada plataforma.

## Começar

1. Instale e abra o GAIA. Crie sua conta e seu espaço na primeira abertura.
2. Em **Conexões**, escolha o serviço, informe suas credenciais e selecione **Verificar conexão**.
3. Para usar IA, conecte um provedor e selecione um modelo disponível para sua chave.
4. Em **Campanhas**, prepare e revise seus rascunhos. As ações disponíveis dependem da plataforma.
5. Configure seus limites e aprove cada ação que possa publicar ou alterar anúncios.

## Dados e recuperação

Contas locais, equipe, permissões, cofre criptografado, auditoria, cópias automáticas e exportação protegida por senha fazem parte do produto. Os dados ficam em `%APPDATA%\GAIA`. Preserve suas cópias em outro dispositivo e feche o aplicativo antes de atualizar.

[Operação e recuperação](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/commercial/operations.md) · [Privacidade das credenciais](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/ads/adr/005-credenciais.md)

## Próximos upgrades

- Ampliar os novos conectores com campanhas, criativos, métricas e controles específicos de cada plataforma.
- Ampliar o dashboard com inventário de campanhas externas, SSE, fatos das demais redes e controles financeiros por operação independente.
- Acrescentar autorização guiada onde o provedor oferecer um fluxo seguro para aplicativos desktop.
- Avaliar outras redes, como Reddit, X e serviços de mídia programática, conforme os contratos oficiais disponíveis.
- Concluir os requisitos de reconciliação e coordenação por destino registrados na [matriz de evolução](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/retomada/MATRIZ-0.7.md).

Este roadmap descreve trabalho futuro e não funções já entregues.

[**Plano técnico de campanhas e dashboard unificado**](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/planejamento/PLANO-OPERACAO-UNIFICADA-ADS.md) · [**Roteiro para continuar em outro chat**](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/continuidade/RETOMAR-OPERACAO-ADS.md)

O plano registra a implementação existente, as lacunas, a arquitetura proposta, as fases, o backlog e os critérios de aceite. Exige APIs e dados reais, com origem e atualização explícitas; a latência das plataformas limita o acompanhamento e o controle de gastos. O dashboard local inicial integra a 1.2.0 no escopo descrito acima. Inventário externo, operação unificada completa e os publicadores adicionais continuam pendentes.

## Desenvolvimento e registros

React, TypeScript, Express, PostgreSQL e Electron. Node 24 e npm 11; dependências fixadas no lockfile. Use o checkout isolado existente, sem criar worktrees automaticamente. O desenvolvimento atual está na [branch `feature/gaia-0.7-reconstrucao`](https://github.com/keday49c/Gaia-10.0/tree/feature/gaia-0.7-reconstrucao); selecione essa branch antes dos comandos abaixo.

```sh
npm ci
npm run check
npm run format:check
npm run functional:prepare
npm run test:functional
npm run desktop:test
```

[Ambiente na nuvem](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/cloud-environment.md) · [Continuidade e validações](https://github.com/keday49c/Gaia-10.0/blob/2bd3dd716cf7b356c740f64860c1f46fe4838d71/docs/continuidade/ESTADO-ATUAL.md) · [Histórico da entrega anterior](https://github.com/keday49c/Gaia-10.0/blob/057c6c5f2ec2c1bf627ce703141e44ddb13a49ff/README.md)

Build e testes automáticos não constituem homologação com contas reais. Instalação e execução no Windows serão verificadas pelo usuário. Assinatura digital e operação pública na AWS permanecem etapas separadas.
