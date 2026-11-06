# GAIA 0.4 — decisões de implementação

A stack React/TypeScript/Express/PostgreSQL/Electron/NSIS é preservada. Não há
novas dependências de execução nesta evolução.

- **Preparar proposta:** o clique passa pela validação explícita e pelo feedback
  da aplicação. Campo vazio, conexão sem verificação e modelo não selecionado
  têm orientação visível. O limite de 6.000 caracteres coincide com a API.
  O processamento é indeterminado; nenhum percentual de geração é inventado.
- **Provedores de IA:** Gemini, OpenAI e Anthropic usam destinos HTTPS oficiais
  fixos e credenciais separadas no mesmo cofre. Descoberta de modelos antecede a
  seleção. OpenAI usa Responses com JSON Schema; Anthropic retorna uma estrutura
  por ferramenta forçada, tratada somente como dados e validada no servidor.
  Nenhuma ferramenta retornada pelo modelo é executada diretamente. As quotas,
  o isolamento entre espaços, as aprovações e os limites continuam obrigatórios.
- **Tempo de geração:** IA tem limite de 55 segundos e o cliente de 65 segundos;
  operações publicitárias mantêm o limite anterior. Não há repetição automática
  que possa duplicar cobranças ou efeitos externos.
- **Voz:** gravação iniciada pela pessoa, até 60 segundos e 5 MiB. Gemini ou OpenAI
  transcrevem; OpenAI usa `whisper-1`, independentemente do modelo de conversa.
  Anthropic permanece opção de texto. A transcrição preenche um campo editável;
  não publica nem ativa campanhas. A leitura usa vozes reais do sistema, com
  seleção, velocidade e parada. Hardware e permissões precisam de teste próprio.
- **Preferências:** tema, cor e tamanho do texto são valores de uma lista fixa,
  guardados no arquivo local `appearance.json` pelo processo principal do desktop,
  com cache na chave `gaia.appearance.v1` do navegador. Uma ponte restrita permite
  somente essas três opções e somente à janela e origem locais autorizadas. Chaves
  de API, tokens, sessões e conteúdo de conversas não são guardados ali.
- **Compatibilidade:** migration 0008 é aditiva à configuração publicada;
  migrations 0001–0007 permanecem intactas. A cópia portátil 0.3 é aceita apenas
  quando o ledger é exatamente o prefixo conhecido da versão 0008: não há
  alteração de tabelas/colunas nesta migration, somente expansão de constraints
  e a seleção de conexões de IA da rotina existente.
- **Identidade visual:** arte vetorial original, ícones e painéis incluídos no
  repositório. O renderizador é ferramenta opcional de desenvolvimento. O build
  aplica os ícones aos recursos já existentes do Electron e verifica a
  preservação das seções de código. Não altera código ou assinaturas de terceiros.
  O build recusa uma entrada assinada para exigir revisão explícita da cadeia.
- **Instalador:** páginas NSIS personalizadas com progresso real de cópia. A
  compressão por arquivo evita depender da descompressão de um bloco sólido
  completo antes do avanço das etapas. Dados do usuário ficam preservados.

Créditos e metadados identificam **David Cruner** como criador do GAIA. Licenças
próprias do Electron, PostgreSQL e demais componentes são preservadas.
