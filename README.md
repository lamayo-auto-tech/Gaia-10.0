<p align="center"><img src="https://raw.githubusercontent.com/keday49c/Gaia-10.0/feature/gaia-0.7-reconstrucao/desktop/branding/gaia.png" alt="GAIA" width="120" /></p>

# GAIA

Seu centro de campanhas, conexões e inteligência para marketing digital.
Criado por **David Cruner** para Windows 10/11 de 64 bits.

## Download

**Versão atual: GAIA 1.3.1** · Windows 10/11 x64

[**Baixar GAIA 1.3.1 para Windows**](https://github.com/keday49c/Gaia-10.0/blob/4d09ece3f6435de9ae4ab0d383c8f3f9d8978f07/gaia-1.3.1-windows-x64.exe)

[SHA-256](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/gaia-1.3.1-windows-x64.exe.sha256) · [Origem e verificações](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/installer-gaia-1.3.1.json)

Abra o arquivo com sua conta GitHub e use **Download**. Upload e download LFS em armazenamento vazio foram conferidos por tamanho e SHA-256. O instalador inclui os componentes necessários. Feche o GAIA antes de atualizar; os dados ficam separados da instalação e são preservados.

Pacote sem assinatura digital. A execução do instalador no Windows e a homologação com contas Ads reais ainda não foram validadas nesta entrega.

## Continuação no código de desenvolvimento

Após o instalador 1.3.1, a branch de desenvolvimento recebeu coleta nativa de relatórios Microsoft e Amazon:

- Microsoft Reporting v13: impressões, cliques e gasto exato em micros/UTC, com pedido durável, consultas agendadas e validação CSV/ZIP.
- Amazon SPv3: impressões/cliques por campanha com GZIP_JSON regional; custo e fuso continuam indisponíveis até comprovar seus contratos oficiais.
- Interface mostra espera/próxima consulta e permite encerrar a coleta localmente; pausa financeira permanece disponível. Resultado incerto não gera reenvio automático.
- Schema 0016 e restauração do prefixo 0015 preservam os recibos e invalidam autorizações restauradas.
- Validação do código: 182 funcionais completos, 14 desktop Linux e 13 unidade/contrato passaram, sem falhas. Não substitui homologação Ads/Windows.

Essas alterações ainda não estão no executável 1.3.1. Publicação TikTok/Spotify/LinkedIn/Snapchat, mídia/públicos ampliados, reconciliação completa e normalização financeira Amazon permanecem pendentes. Os portais oficiais continuam bloqueados pela política de rede ativa da nuvem; os seis domínios foram salvos no rascunho, mas precisam ser aplicados/publicados pela plataforma. Não houve deploy público nem homologação com contas Ads reais.

[Escopo e bloqueios atuais](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/REPORTING-NATIVO.md) · [Validação do código](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/VALIDACAO-REPORTING-NATIVO.json)

## Novidades da atualização 1.3.1

- **Publicadores nativos iniciais:** Pinterest CONSIDERATION com Pin existente, Microsoft Search RSA e Amazon Sponsored Products manual criam hierarquias pausadas e permitem controles nos formatos implementados. Pinterest inclui métricas UTC; Microsoft e Amazon ainda não incluem reporting.
- **Recibos preservados:** IDs recebidos são registrados antes das consultas posteriores. Uma falha de confirmação conserva o resultado incerto e impede repetição automática.
- **Orçamento e pausa:** execução usa o orçamento aprovado atualizado e permite verificar pausa sem exigir novamente acesso ao Pin original.
- **Recuperação:** schema0015 preserva destinos, execuções e recibos; restauração invalida aprovações/sessões, cancela fila e mantém execuções iniciadas como incertas.
- **Interface e validação:** limites por conta incluem as sete redes;171 testes funcionais,14 desktop Linux e 13 unidade/contrato passaram. Cobertura96,59% de linhas/84,90% de ramos. Isso não homologa Windows nem contas Ads reais.

**Escopo do instalador 1.3.1:** TikTok ainda não publica; Spotify, LinkedIn e Snapchat continuam sem publicação/controle/relatórios. Reporting Microsoft/Amazon, mídia/públicos ampliados e reconciliação completa permanecem pendentes. Os sete publicadores não estão completos. A atualização não inclui deploy público.

[Validação1.3.1](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/VALIDACAO-1.3.1.json) · [Escopo1.3.1](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/ENTREGA-1.3.1.md)

## Recursos da atualização 1.3.0 preservados

- **Inventário externo:** consultas de campanhas Meta, Google e Pinterest, com paginação durável, cobertura explícita e preservação de registros em falhas. Contas e credenciais têm vínculos separados.
- **Operações em lote:** seleção dos destinos de até 20 planos gerenciados Meta/Google para pausa, retomada, orçamento e métricas, com revisão e resultado por plano.
- **Aprovações protegidas:** confirmação de uso único, vínculo à sessão, idempotência após perda de resposta e revalidação de versões, credenciais e limites financeiros.
- **Cancelamento com resultado claro:** interrompe apenas itens que o motor comprova ainda não terem sido enviados. Resultados incertos e etapas já executadas permanecem visíveis.
- **Recuperação preservada:** migrations aditivas 0013/0014 e backup/restore compatíveis com os prefixes legados exatos. Inventário e operações permanecem registrados; sessões e aprovações restauradas são invalidadas.
- **Interface técnica:** novas telas Inventário externo e Operações unificadas, detalhes expansíveis, foco e layout responsivo. Dashboard financeiro, proveniência, temas e contraste da atualização anterior preservados.

O inventário externo é de leitura. Cada item do lote usa o job existente de um plano; seus destinos internos ainda compartilham execução. Os sete publicadores completos, inventário das demais redes, adoção externa, independência entre destinos legados e SSE continuam pendentes. As sete conexões de consulta não equivalem a publicação.

[Validação da atualização](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/VALIDACAO-1.3.0.json) · [Escopo e limites](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/ENTREGA-1.3.0.md) · [Progresso do plano](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/planejamento/PROGRESSO-OPERACAO-ADS.md) · [Entrega anterior 1.2.0](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/installer-gaia-1.2.0.json)

## Conexões disponíveis desde a 1.1.0

- **Mais conexões de anúncios:** TikTok, Spotify, Pinterest, Microsoft Advertising, LinkedIn, Snapchat e Amazon Ads, além de Google e Meta.
- **Credenciais de cada usuário:** formulários próprios para salvar, substituir, verificar e desconectar contas, com armazenamento criptografado.
- **Consulta real de contas:** o botão de verificação consulta a API do serviço e mostra somente recursos retornados por ela. Não são usadas contas ou resultados de demonstração no produto.
- **Experiência mais clara:** instalador e interface usam o nome GAIA, mensagens compreensíveis e informações de suporte separadas do uso cotidiano.

As novas conexões da 1.1.0 permitem verificar credenciais e consultar contas autorizadas. No instalador 1.3.1, as campanhas usam os fluxos Google/Meta e os formatos nativos Pinterest/Microsoft/Amazon descritos acima. Consultar uma conta não publica anúncios.

## Serviços no instalador 1.3.1

| Serviço                    | Configuração pelo usuário                   | Recursos no GAIA                                                                                        |
| -------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Google Ads                 | OAuth e token de desenvolvedor próprios     | Contas, pesquisa, publicação pausada, controle, métricas, inventário e lote                             |
| Meta Ads                   | Token autorizado da própria conta           | Contas, campanhas de imagem para site, publicação pausada, controle, métricas, inventário e lote        |
| TikTok Ads                 | Token autorizado e ID do anunciante         | Conexão e consulta da conta                                                                             |
| Spotify Ads                | Token autorizado e ID da conta              | Conexão e consulta da conta                                                                             |
| Pinterest Ads              | Token autorizado                            | Contas, inventário, publicação nativa CONSIDERATION pausada com Pin existente, controles e métricas UTC |
| Microsoft Advertising      | Token autorizado e token de desenvolvedor   | Contas, publicação nativa Search RSA pausada e controles; reporting pendente                            |
| LinkedIn Ads               | Token autorizado para Marketing API         | Conexão e consulta de contas                                                                            |
| Snapchat Ads               | Token autorizado e ID da conta              | Conexão e consulta da conta                                                                             |
| Amazon Ads                 | Token autorizado, ID do aplicativo e região | Perfis, Sponsored Products manual pausado e controles; reporting pendente                               |
| Gemini, OpenAI e Anthropic | Chave e modelo do próprio usuário           | Assistente, propostas e análises conforme o serviço                                                     |
| WhatsApp Business          | Credenciais da própria conta Cloud API      | Contatos, templates, fila e atualizações por webhook configurado                                        |

Cada serviço exige que o usuário tenha acesso à API e às contas escolhidas. Tokens temporários precisam ser substituídos quando expiram. Conexões manuais não incluem um novo assistente OAuth automático. O acesso e os custos seguem as condições de cada plataforma.

## Começar

1. Instale e abra o GAIA. Crie sua conta e seu espaço na primeira abertura.
2. Em **Conexões**, escolha o serviço, informe suas credenciais e selecione **Verificar conexão**.
3. Para usar IA, conecte um provedor e selecione um modelo disponível para sua chave.
4. Em **Campanhas**, prepare e revise seus rascunhos. As ações disponíveis dependem da plataforma.
5. Configure seus limites e aprove cada ação que possa publicar ou alterar anúncios.
6. Em **Inventário externo**, selecione uma conexão verificada e uma conta para consultar campanhas.
7. Em **Operações unificadas**, selecione planos e destinos Meta/Google, revise o lote e confirme os itens elegíveis.

8. Em **Publicadores nativos**, escolha uma conta verificada e um formato disponível; salve o rascunho, revise e confirme antes do envio. Retomar exige aprovação separada.

## Dados e recuperação

Contas locais, equipe, permissões, cofre criptografado, auditoria, cópias automáticas e exportação protegida por senha fazem parte do produto. Os dados ficam em `%APPDATA%\GAIA`. Preserve suas cópias em outro dispositivo e feche o aplicativo antes de atualizar.

[Operação e recuperação](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/commercial/operations.md) · [Privacidade das credenciais](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/ads/adr/005-credenciais.md)

## Próximos upgrades

- Ampliar os novos conectores com campanhas, criativos, métricas e controles específicos de cada plataforma.
- Ampliar o inventário para as demais redes e oferecer adoção explícita de campanhas externas.
- Ampliar o dashboard com SSE, fatos das demais redes e execução independente por destino.
- Acrescentar autorização guiada onde o provedor oferecer um fluxo seguro para aplicativos desktop.
- Avaliar outras redes, como Reddit, X e serviços de mídia programática, conforme os contratos oficiais disponíveis.
- Concluir os requisitos de reconciliação e coordenação por destino registrados na [matriz de evolução](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/retomada/MATRIZ-0.7.md).

Este roadmap descreve trabalho futuro e não funções já entregues.

[**Plano técnico de campanhas e dashboard unificado**](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/planejamento/PLANO-OPERACAO-UNIFICADA-ADS.md) · [**Roteiro para continuar em outro chat**](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/continuidade/RETOMAR-OPERACAO-ADS.md)

O plano registra a implementação existente, as lacunas, a arquitetura proposta, as fases, o backlog e os critérios de aceite. Exige APIs e dados reais, com origem e atualização explícitas; a latência das plataformas limita o acompanhamento e o controle de gastos. A 1.3.0 inclui o dashboard, o inventário de três redes e os lotes Meta/Google no escopo acima. A operação unificada completa e os sete publicadores adicionais continuam pendentes.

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

[Ambiente na nuvem](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/cloud-environment.md) · [Continuidade e validações](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/docs/continuidade/ESTADO-ATUAL.md) · [Histórico da entrega anterior](https://github.com/keday49c/Gaia-10.0/blob/057c6c5f2ec2c1bf627ce703141e44ddb13a49ff/README.md)

Build e testes automáticos não constituem homologação com contas reais. Instalação e execução no Windows serão verificadas pelo usuário. Assinatura digital e operação pública na AWS permanecem etapas separadas.
