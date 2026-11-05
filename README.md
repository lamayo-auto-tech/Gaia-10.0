# GAIA para Windows — 0.2.1

Aplicativo local com conta, espaços de trabalho, campanhas em rascunho, conexões
Meta Ads/Google Ads/Gemini e assistente Gemini. O instalador inclui Electron,
Node e PostgreSQL: não requer instalação separada de Docker, Node.js ou banco.

## Baixar e abrir

Baixe [executavelgaia2.exe](https://github.com/keday49c/Gaia-10.0/blob/gaia-windows-installer/executavelgaia2.exe)
na branch `gaia-windows-installer` e execute no Windows 10/11 x64.
[Download direto](https://github.com/keday49c/Gaia-10.0/raw/refs/heads/gaia-windows-installer/executavelgaia2.exe).
O arquivo SHA256 fica ao lado do instalador. O pacote ainda não tem assinatura digital.

A atualização 0.2.1 corrige o controle de inicialização dos processos locais e adiciona **Copiar diagnóstico** à tela de erro.

Feche o GAIA anterior antes de atualizar. A instalação preserva os dados em
`%APPDATA%\GAIA`. Na primeira abertura, crie sua conta e seu espaço. Guarde sua
senha; recuperação por e-mail ainda não está disponível.

## O que você pode fazer na versão 0.2

1. Criar, editar, consultar, arquivar e restaurar campanhas locais, com objetivo,
   canal, orçamento planejado, moeda, público, datas e anotações.
2. Salvar/substituir/remover credenciais em um cofre criptografado; verificar
   contas Meta/Google Ads e modelos Gemini com consultas reais aos provedores.
3. Selecionar um modelo Gemini retornado pela sua chave e enviar perguntas com
   contexto de até 20 campanhas do espaço, mediante autorização de cada envio e
   limite diário local. As respostas vêm do provedor configurado.
4. Gerenciar espaços, convites e permissões; alterar senha, encerrar sessões e
   consultar o histórico de atividades. Convites são usados nesta instalação e
   não são enviados por e-mail automaticamente.

Publicação de anúncios, coleta de métricas, automação de campanhas, WhatsApp,
voz e biometria permanecem pendentes. O assistente oferece orientações e não
executa alterações. Consultas ao Gemini podem gerar custos no Google; o limite
local de solicitações não é um limite de faturamento do provedor.

## Dados e atualização

O PostgreSQL incluído usa loopback e porta dinâmica, com credenciais locais
protegidas pelo Windows. Chaves do cofre são protegidas pelo DPAPI e valores de
credenciais usam AES-256-GCM. Antes de mudanças no banco, o aplicativo salva um
snapshot criptografado e testa a restauração em uma base nova, preservando o
original. O limite atual do dump é 128 MiB.

Backups no mesmo computador não protegem contra perda do disco. Chaves são
vinculadas ao usuário Windows e não há assistente de recuperação/exportação para
outro computador. Não copie apenas a pasta de PostgreSQL para outro usuário.
Veja [instalação e dados](docs/windows-desktop.md) e [segurança e operação](docs/functional-operations.md).

## Desenvolvimento e validação

Stack: React/TypeScript, Express, PostgreSQL 15, Electron e NSIS. Dependências e
assets têm versões/checksums fixados. Não há dados comerciais artificiais no
runtime. Fixtures de provedores existem somente nos testes.

```sh
npm ci
npm run check
npm run format:check
npm run functional:prepare
npm run test:functional
npm run test:coverage
npm run desktop:build
```

O build do instalador pode ser feito em Linux ou Windows; a execução do produto
é para Windows x64. Os testes funcionais usam PostgreSQL incluído em diretórios
temporários próprios. Em Linux, execute como usuário comum, pois initdb recusa
root. Os testes de interface usam Chromium instalado ou o browser do Playwright
(`npx playwright install chromium`).

Docker Compose e `local:*`/`test:stack` mantêm o laboratório operacional M0 para
regressão de infraestrutura. A tela pública desse laboratório é
`https://localhost:8443/?view=diagnostics`; ele não habilita os serviços de negócio
do desktop. O produto funcional é iniciado por `desktop/service.mjs` e os testes
`functional:*` exercitam esse mesmo ponto de composição.

[Arquitetura, UX e escopo](docs/functional-design.md) ·
[Validação e limites](docs/validation-0.2.1.md) ·
[Relatório histórico M0](docs/M0-delivery.md)
