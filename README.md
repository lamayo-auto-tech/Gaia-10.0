<p align="center"><img src="https://github.com/keday49c/Gaia-10.0/blob/5a96fb20b897d4f57f93416b08f8b56ce23934a3/desktop/branding/gaia.png?raw=true" alt="GAIA" width="120" /></p>

# GAIA

Seu centro de campanhas, conexões e inteligência para marketing digital.
Criado por **David Cruner** para Windows 10/11 de 64 bits.

## Download

**Versão atual: GAIA 1.1.1** · Windows 10/11 x64

[**Baixar GAIA para Windows**](https://github.com/keday49c/Gaia-10.0/blob/5a96fb20b897d4f57f93416b08f8b56ce23934a3/gaia-1.1.1-windows-x64.exe)

[SHA-256](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/gaia-1.1.1-windows-x64.exe.sha256) · [Origem e verificações](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/installer-gaia-1.1.1.json)

Abra o arquivo com sua conta GitHub e use **Download**.

O instalador inclui os componentes necessários. Feche o GAIA antes de atualizar. Seus dados ficam separados da instalação e são preservados.

## Novidades da atualização 1.1.1

- Operações de campanha recusam plataformas sem suporte antes de qualquer chamada externa.
- Credenciais e recursos de uma plataforma não podem ser usados por outra.
- Catálogo e adaptadores compartilham as regras de suporte; as sete conexões adicionais continuam disponíveis para consulta de contas.

[Validação técnica desta atualização](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/VALIDACAO-1.1.1.json) · [Progresso do plano de campanhas e dashboard](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/planejamento/PROGRESSO-OPERACAO-ADS.md)

## Em desenvolvimento após a 1.1.1

A [branch de desenvolvimento](https://github.com/keday49c/Gaia-10.0/tree/feature/gaia-0.7-reconstrucao) contém um painel inicial na página Início: campanhas vinculadas ao GAIA, conexões, operações recentes e abertura do plano no Studio para revisar ações. A atualização lê registros locais, sem chamadas aos provedores ou publicação implícita. Cobertura e horários são explícitos; métricas e gastos unificados permanecem indisponíveis até a implementação da proveniência persistente. Inventário externo e os sete publicadores adicionais continuam pendentes.

Este painel ainda não integra o instalador 1.1.1 disponível acima. Não foi gerado um novo instalador nesta etapa.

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

[Operação e recuperação](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/commercial/operations.md) · [Privacidade das credenciais](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/adr/005-credenciais.md)

## Próximos upgrades

- Ampliar os novos conectores com campanhas, criativos, métricas e controles específicos de cada plataforma.
- Criar um dashboard unificado com ações por campanha/conta, métricas reais, cobertura e horário de atualização, além de gastos observados e controles financeiros.
- Acrescentar autorização guiada onde o provedor oferecer um fluxo seguro para aplicativos desktop.
- Avaliar outras redes, como Reddit, X e serviços de mídia programática, conforme os contratos oficiais disponíveis.
- Concluir os requisitos de reconciliação e coordenação por destino registrados na [matriz de evolução](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/retomada/MATRIZ-0.7.md).

Este roadmap descreve trabalho futuro e não funções já entregues.

[**Plano técnico de campanhas e dashboard unificado**](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/planejamento/PLANO-OPERACAO-UNIFICADA-ADS.md) · [**Roteiro para continuar em outro chat**](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/continuidade/RETOMAR-OPERACAO-ADS.md)

O plano registra a implementação existente, as lacunas, a arquitetura proposta, as fases, o backlog e os critérios de aceite. Exige APIs e dados reais, com origem e atualização explícitas; a latência das plataformas limita o acompanhamento e o controle de gastos. O dashboard e os publicadores adicionais planejados ainda não fazem parte do GAIA 1.1.1.

## Desenvolvimento e registros

> Esta página acompanha as entregas do GAIA. O código atual está na [branch de desenvolvimento](https://github.com/keday49c/Gaia-10.0/tree/feature/gaia-0.7-reconstrucao); a atualização deste README não altera o código histórico da master.

React, TypeScript, Express, PostgreSQL e Electron. Node 24 e npm 11; dependências fixadas no lockfile. Use o checkout isolado existente, sem criar worktrees automaticamente. O desenvolvimento atual está na [branch `feature/gaia-0.7-reconstrucao`](https://github.com/keday49c/Gaia-10.0/tree/feature/gaia-0.7-reconstrucao); selecione essa branch antes dos comandos abaixo.

```sh
npm ci
npm run check
npm run format:check
npm run functional:prepare
npm run test:functional
npm run desktop:test
```

[Ambiente na nuvem](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/cloud-environment.md) · [Continuidade e validações](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/continuidade/ESTADO-ATUAL.md) · [Histórico da entrega anterior](https://github.com/keday49c/Gaia-10.0/blob/057c6c5f2ec2c1bf627ce703141e44ddb13a49ff/README.md)

Build e testes automáticos não constituem homologação com contas reais. Instalação e execução no Windows serão verificadas pelo usuário. Assinatura digital e operação pública na AWS permanecem etapas separadas.
