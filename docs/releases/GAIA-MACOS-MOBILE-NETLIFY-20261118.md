# GAIA macOS + Mobile | Primeira fase

Data: 18/11/2026  
Branch: feature/gaia-macos-mobile-netlify-20261118  
Base: fix/gaia-provider-foundation-20261118 (sem mesclar na master)

## Entrega de código

### GAIA Mobile (Android/iOS, PWA)

- mobile/: planejador responsivo de campanhas com plataformas, orçamentos, estados, resumo e backup JSON
- mobile/store.mjs: validação dos registros, limite de itens e importação/exportação locais. Nenhuma chave, senha bancária ou credencial de serviço deve ser inserida
- mobile/manifest.webmanifest e service-worker.js: PWA e cache apenas dos arquivos estáticos públicos, sem respostas de API, cookies ou tokens
- mobile/_headers: CSP que bloqueia scripts externos, cookies de terceiros, iframe, câmera e pagamentos
- netlify.toml: Netlify publica o diretório mobile, depois da validação por scripts/check-mobile-release.mjs

Este é um Companion de planejamento local. Não há sincronização com o GAIA Desktop, envio de campanhas, IA remota, pagamentos nem licenças Premium.

## Publicação pela Netlify

1. Entrar em https://app.netlify.com
2. Escolher Add new project > Import an existing project > GitHub e conceder acesso ao repositório privado keday49c/Gaia-10.0.
3. Selecionar para avaliação a branch feature/gaia-macos-mobile-netlify-20261118.
4. Respeitar o netlify.toml na raiz: base directory mobile, build com Node 24 usando node ../scripts/check-mobile-release.mjs e publish directory . (relativa à base). Evita instalar as dependências pesadas do desktop.
5. Verificar no endereço GERADO pela própria Netlify a PWA, cache/offline e instalação em um dispositivo Android/iOS.
6. Conservar o mesmo domínio/Site ID Netlify ao publicar versões posteriores. Não criar novo subdomínio por versão.

Conexão Netlify com o ChatGPT: não encontrada na relação de ferramentas atual. Portanto, estes arquivos estão versionados, porém nenhum deploy Netlify foi comprovado e nenhum endereço inventado deve ser anunciado.

## GAIA macOS Companion Candidate

- desktop/macos/main.cjs: shell Electron com protocolo privado gaia://app, CSP, sandbox, contextIsolation, nodeIntegration falso e perfil local isolado
- O shell compartilha o planejador mobile local, sem depender do backend Windows, DPAPI, PostgreSQL nem credenciais de anúncio
- scripts/build-macos.mjs: pacote candidate macOS arm64 Apple Silicon e x64 Intel, com arquivos DMG, hashes SHA-256 e manifestos de procedência
- .github/workflows/macos-companion.yml: workflow para executar em runner macOS e anexar os DMGs como artefatos de Actions, não como release pública
- Sem Apple Developer ID, assinatura e notarização. A publicação para usuários finais exige testes nativos e assinatura

## Verificações

- Node.js 24.22.3, sandbox isolado: scripts/check-mobile-release.mjs passou, verificando 9 arquivos estáticos e regras de distribuição
- node --test tests/mobile/*.test.mjs: 11/11 casos aprovados; 0 falhas
- Testes incluem criação e edição de campanhas, backup, importação inválida, limites, XSS, headers/CSP e isolamento Electron macOS
- Ainda faltam: build macOS em runner, smoke macOS nativo, publicação Netlify, teste PWA em Android/iPhone, backend remoto autenticado e sincronização

## Site e versões

- website/plataformas.html: apresenta Windows, Mac e Mobile com estado de disponibilidade real. Mac e Mobile aparecem como Em breve; nenhum instalador inexistente ou URL Netlify não confirmado é divulgado
- website/index.html: navegação para plataformas e interesse, sem mudar a URL já conhecida pelos clientes
- O site antigo Render continua dependente da regularização financeira, separada do desenvolvimento do Mac/PWA

## Evolução para GAIA completo

O GAIA Windows usa PostgreSQL local, DPAPI e empacotador NSIS, que não podem ser simplesmente movidos para Mac ou celular. Para paridade completa serão necessários drivers PostgreSQL universais ou serviço remoto HTTPS, criptografia Keychain no Mac, sincronização autenticada entre dispositivos, permissões de anúncios, assinatura/notarização Apple, uma API multi-tenant e testes financeiros. Nunca guardar tokens Stripe ou chaves de IA no PWA.

Estado: primeira fase de código concluída e testada isoladamente. Não anunciar DMG ou aplicativo Netlify como lançados, nem ativar cobrança comercial.

## Resultado final do workflow e dependência externa

- Workflow macOS https://github.com/keday49c/Gaia-10.0/actions/runs/44398593144: **failure** antes de iniciar, **0 steps**, **nenhum runner atribuído**. A causa administrativa do bloqueio do Actions não foi confirmada; GitHub Enterprise por si só não prova que os runners estão liberados.
- **Nenhum DMG foi criado ou publicado** por esta execução. A rotina scripts/build-macos.mjs permanece preparada para executar em macOS quando houver runner.
- O modo Netlify sem Electron (base=mobile, publish=.) foi validado com Node.js 24.22.3: verificador de arquivos **PASS** e **11/11 testes PASS**. Ainda não existe deploy Netlify autenticado por esta conversa.
- O site Wix existente foi atualizado com https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/plataformas.html . Mac e Mobile continuam marcados como Em breve até que URLs reais sejam confirmadas.

## Continuação de 19/11/2026: edição, pesquisa e backup nativo

- mobile/store.mjs: implementada edição validada de rascunhos existentes, preservando ID, data de criação e estado.
- mobile/index.html, mobile/app.js e mobile/styles.css: formulário para editar, cancelar edição e pesquisar campanhas offline por nome, objetivo ou plataforma.
- mobile/service-worker.js: nome do cache atualizado, evitando servir a versão anterior após receber a nova revisão do app.
- desktop/macos/preload.cjs: bridge mínima de Electron que só permite solicitar exportação de backup.
- desktop/macos/main.cjs: validação da origem, limite de tamanho e formato antes de abrir diálogo nativo para escolher destino do backup. O navegador mobile mantém a exportação padrão.
- scripts/build-macos.mjs: preparação limpa e isolada, cópia do preload e versão do Electron lida do package.json. O workflow de macOS deriva a versão do pacote para suportar 1.6+ sem nomes fixos.

### Resultado dos testes

- Node.js 24.22.3 em sandbox Linux isolado: scripts/check-mobile-release.mjs PASS; node --test tests/mobile/*.test.mjs **15/15 PASS**.
- Testes adicionais cobrem edição preservando dados, entradas inválidas, busca na UI, isolamento da bridge de exportação e versões dinâmicas de pacote.
- O build e a execução nativa dos DMGs em Mac Intel e Apple Silicon ainda não foram verificados, nem houve assinatura/notarização Apple.
- A publicação de aplicativo na Netlify ainda depende de vincular a conta e o repositório privado em https://app.netlify.com/. Nenhum domínio Netlify foi criado ou validado.

### Proteção dos usuários

- Backups do planejador mobile são JSON sem criptografia; o usuário deve guardá-los em local privado. Limpar o navegador pode apagar rascunhos sem backup.
- O companion macOS não tem checkout Stripe/Pix, backend PostgreSQL Windows, sincronização com contas nem operação de anúncios em produção.
- O site Wix continua divulgando Mac e Mobile como Em breve, sem instaladores ou links Netlify fictícios.
