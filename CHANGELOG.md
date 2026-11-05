# Changelog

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
