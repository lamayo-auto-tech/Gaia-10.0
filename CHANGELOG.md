# Changelog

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
