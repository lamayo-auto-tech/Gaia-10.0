# GAIA — Versão Final 1

Versão interna: **1.0.0-final.1**. Instalador atualizado solicitado para teste no Windows:

[**executavel-versao-final-1.exe**](https://github.com/keday49c/Gaia-10.0/blob/feature/gaia-0.7-reconstrucao/executavel-versao-final-1.exe)
· [SHA-256](executavel-versao-final-1.exe.sha256)
· [Origem do pacote](executavel-versao-final-1.exe.build.json)

Windows 10/11 x64; componentes incluídos. Feche o GAIA antes de atualizar e
preserve seu perfil. Este pacote será validado pelo usuário no Windows e ainda
não tem assinatura digital. O nome solicitado não altera as pendências funcionais
registradas na [matriz de continuidade](docs/retomada/MATRIZ-0.7.md).

[Ambiente de desenvolvimento e testes](docs/cloud-environment.md) ·
[Registro de continuidade](docs/continuidade/ESTADO-ATUAL.md)

# Histórico — reconstrução 0.7.0-dev.1 (incompleta)

Checkpoint de desenvolvimento, não release estável. Consulte
[continuidade](docs/continuidade/ESTADO-ATUAL.md) e
[reconstrução](docs/retomada/RECONSTRUCAO-0.7.md) para resultados desta tarefa.
A versão 0.7 ainda não foi concluída nem homologada com provedores reais.
O instalador histórico indicado abaixo continua 0.5.0 e não contém as correções.

A [prévia experimental 0.7.0-dev.1](https://github.com/keday49c/Gaia-10.0/blob/preview/gaia-0.7.0-dev.1/PREVIEW-0.7.md)
foi publicada separadamente. Consulte suas limitações de Windows/assinatura e
[hash/origem](docs/installer-0.7.0-dev.1.json). O objeto remoto foi validado pelo
Git LFS; download HTTP público sem autenticação não foi confirmado (404).

# Base histórica 0.6.0 / M0 Ads

Este ramo contém a fundação M0 de Ads: catálogo de capacidades e estado por
plataforma, sem novos conectores ou ações financeiras. Consulte o
[escopo, validação e limites](docs/ads/M0-IMPLEMENTACAO.md).

O instalador disponível abaixo continua na **0.5.0** e não contém este M0.
Não abra um banco migrado para 0009/0010 com o executável antigo. Não há novo
instalador publicado por esta etapa.

Crie campanhas por comandos em português, revise grupos e anúncios, publique
pausado e aprove a ativação. O GAIA inclui seu banco e todos os componentes de
execução: você não precisa instalar Docker, Node.js ou PostgreSQL separadamente.

[Baixar executavelgaia2.exe](https://github.com/keday49c/Gaia-10.0/raw/refs/heads/gaia-windows-installer/executavelgaia2.exe)
· [Arquivo no repositório](https://github.com/keday49c/Gaia-10.0/blob/gaia-windows-installer/executavelgaia2.exe)
· [SHA-256](executavelgaia2.exe.sha256)

Windows 10/11 x64. O instalador ainda não tem assinatura digital. Feche a versão
anterior antes de atualizar. Os dados existentes são preservados.

Criado por **David Cruner**. Visual compacto em grafite e violeta, com detalhes
discretos inspirados no estilo cyberpunk. Em **Configurações → Personalização**,
escolha estilos prontos ou ajuste cores do fundo, painéis e destaque, fonte,
tamanho, espaçamento, cantos, iluminação e barra lateral.
[Conheça a aparência 0.5](docs/personalization/appearance-0.5.md). O assistente de voz permite ditar,
revisar, ouvir a resposta, escolher a voz e interromper a leitura.

O alerta SmartScreen de editor não identificado pode continuar enquanto o
instalador não tiver assinatura digital. Veja [assinatura e confiança](docs/personalization/windows-trust.md).

Se aparecer um limite da OpenAI ao preparar a proposta, consulte o
[guia de saldo, cota e limites](docs/personalization/usage-limits-0.4.1.md).
A verificação da conexão consulta os modelos; a geração também depende de cota
disponível no projeto do provedor.

## Começar

1. Instale e abra o GAIA. Na primeira abertura, crie sua conta e seu espaço.
2. Em **Conexões**, configure os serviços que pretende usar. Verifique a conexão;
   para IA, selecione um modelo Gemini, OpenAI ou Anthropic retornado pela sua chave. Para transcrever voz, use Gemini ou OpenAI.
3. Em **Campanhas**, descreva objetivo, site HTTPS, orçamento diário, plataformas
   e período. O comando pode preparar vários grupos e variações de anúncios.
   Você também pode começar pelo formulário, sem IA.
4. Revise o rascunho. Selecione contas, páginas, pixels e locais consultados nas
   plataformas. Remarketing Meta exige um público personalizado verificado.
5. Em **Limites e segurança**, configure os valores permitidos e libere a parada
   de novas ações. A criação na plataforma começa **pausada**. Ativar exige outra
   aprovação e pode gerar cobrança.

Exemplo de pedido — substitua o endereço e os detalhes pelos seus:

> Prepare uma campanha de pesquisa Google Ads para meu site HTTPS, com dois
> grupos e três anúncios por grupo, palavras-chave de frase e negativas. Use
> R$ 60 por dia, de 10 a 20 de dezembro de 2026. Quero revisar antes de publicar.

Se faltar informação essencial, a IA deverá pedir esclarecimento. Nenhuma chave
ou senha deve ser colada no chat: use os campos de conexão do aplicativo.

## Funções desta versão

- Campanhas com grupos, anúncios, imagens, textos, palavras-chave, negativas e
  segmentação verificada. Meta: anúncios de imagem para site; Google: pesquisa.
- Publicação pausada, ativação, pausa e alteração de orçamento com aprovação,
  limites, versões, auditoria e fila persistente. Resultado incerto não provoca
  repetição automática da publicação. Etapas confirmadas podem ser reutilizadas
  em uma retomada explicitamente aprovada.
- Métricas consultadas nas plataformas, reprocessamento, indicadores, comparação
  de períodos e exportação CSV. Ausência de coleta não vira resultado fictício.
- Recomendações da IA selecionada com amostra mínima, dados recentes e regras no servidor.
  L0 recomenda; L1 exige aprovação; L2 executa somente ações autorizadas pelo
  proprietário dentro dos limites. A execução periódica depende do GAIA aberto.
- Voz: gravação ou arquivo → transcrição Gemini ou OpenAI → comando editável. Leitura da
  proposta usa uma voz disponível no sistema. Ações continuam sujeitas à revisão.
- WhatsApp Business: contatos e consentimento, templates aprovados, revisão de
  envio, fila, assinaturas de webhook, opt-out e aprovação de recomendações por
  resposta vinculada ao número autorizado.
- Contas locais, equipes, convites, permissões, sessões, cofre criptografado,
  histórico de atividades e recuperação de dados.
- Cópias automáticas diárias enquanto aberto, retenção de sete cópias e validação
  em banco separado. Exportação portátil protegida por senha e restauração pela
  interface, preservando o banco anterior.

**Custos e limites:** os limites do GAIA controlam o orçamento configurado; a
entrega e a cobrança efetivas seguem as regras das plataformas. Os provedores de IA e WhatsApp
podem gerar custos próprios. As categorias de anúncio reguladas não são
publicadas por este fluxo. O aplicativo não configura a medição de conversões no
seu site. Conversões de plataformas diferentes podem se sobrepor.

**WhatsApp no computador:** envio pode usar a conexão de saída. Entrega, leitura
e aprovação por resposta precisam de um webhook público HTTPS. O servidor local
não está exposto à internet; essa ligação será feita na etapa de hospedagem. Até
lá, aprove as recomendações no painel.

## Dados e recuperação

O PostgreSQL 15 incluído salva o cluster em `%APPDATA%\GAIA\postgres` e escuta
somente no computador local. Credenciais e chaves locais usam o armazenamento
protegido do Windows; os valores do cofre usam AES-256-GCM.

Em **Configurações**, o proprietário da instalação pode exportar uma cópia
portátil e restaurar uma cópia compatível. Guarde a cópia e a senha em locais
seguros, fora deste computador. Cópias automáticas no mesmo disco não protegem
contra perda do equipamento. O limite atual de cópia é 128 MiB de conteúdo
serializado; o aplicativo não deve declarar uma cópia incompleta como válida.

Após restaurar, feche e abra o GAIA e entre com a conta existente na cópia.
Sessões anteriores são invalidadas e novas ações ficam bloqueadas. A restauração
não reverte campanhas ou gastos já existentes nas plataformas externas. O banco
anterior permanece disponível para recuperação técnica.

[Operação e recuperação](docs/commercial/operations.md) ·
[Arquitetura e regras](docs/commercial/architecture.md) ·
[Validação e limites da entrega](docs/personalization/validation-0.4.md)

[O que falta antes da AWS e da venda](docs/personalization/before-aws.md) ·
[Decisões da versão 0.4](docs/personalization/architecture-0.4.md)

## Desenvolvimento

React/TypeScript, Express, PostgreSQL, Electron e NSIS. OpenAPI é o contrato
canônico. Dependências e assets têm versões e checksums fixados; fixtures existem
somente nos testes. Execute como usuário comum, pois `initdb` recusa root.

```sh
npm ci
npm run check
npm run format:check
npm run functional:prepare
npm run test:functional
npm run test:coverage
npm run desktop:test
npm run desktop:build
```

A suíte usa bancos temporários próprios e Chromium instalado ou do Playwright.
O build pode gerar o instalador Windows em Linux ou Windows. A composição do
produto é `desktop/service.mjs`; o laboratório Docker Compose permanece M0 e não
é a distribuição funcional do aplicativo.

A implantação na AWS, domínio, autenticação de um serviço público, cobrança de
assinaturas e operação de produção são uma etapa posterior. Este instalador não
provisiona recursos AWS. A homologação com contas reais dos provedores e a
validação do pacote em Windows precisam de evidência própria; testes com fixtures
não as substituem.
