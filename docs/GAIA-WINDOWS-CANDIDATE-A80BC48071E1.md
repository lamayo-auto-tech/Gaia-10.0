# GAIA Windows 1.4.0 Candidate a80bc48071e1

**Status: build publicado para avaliação; homologação nativa Windows 11 e comercialização pendentes.** Não substitui a versão estável validada pelo usuário.

- Código-fonte do executável: commit [a80bc48071e1f04b9d104d024f6ab54c3b89f182](https://github.com/keday49c/Gaia-10.0/commit/a80bc48071e1f04b9d104d024f6ab54c3b89f182).
- Arquivo: `gaia-1.4.0-candidate-a80bc48071e1-windows-x64.exe`
- Tamanho exato: `156886726` bytes
- SHA-256 gerado e confirmado no build: `193a53dca4fcc2926a77569baf188d5ffa17b17b78e1e02bf17c1f3da5e9b760`
- Build: [Render dep-dbu60p5ckfvc73b74gpg](https://dashboard.render.com/static/srv-dbtorm15efls73cjp8dg), compilação cruzada em Linux, status **live**, publicada em 17/11/2026.
- [Baixar executável de avaliação via Render](https://gaia-candidate-installer-preview.onrender.com/gaia-1.4.0-candidate-a80bc48071e1-windows-x64.exe).
- [Site de clientes atualizado](https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/).
- Manifestos: `website/candidate-release.json` e `candidate.json` no servidor Render.

## Mudanças incluídas

- Cadastro local Free com código de convite **opcional**; sem convite, cria um espaço de trabalho próprio.
- Etapas `db_connect` no diagnóstico de inicialização e classificação segura SQLSTATE, sem exibir segredos.
- Verificações de `icudtl.dat`, `resources.pak`, `v8_context_snapshot.bin`, `component-versions.json`, `main.mjs` e ferramentas do PostgreSQL antes de concluir empacotamento/instalação.
- Instalação Candidate separada do GAIA estável, com controles de propriedade da pasta para evitar sobrescrever instalações de outros canais.

## Atenção aos pagamentos

O relatório do empacotador declarou `WALLET_UI true`: este Candidate contém interface de checkout, que **pode iniciar cobranças reais pelo PicPay**. **Não confirmar pagamentos durante homologação**. Emissão e ativação de licença paga ainda não foram comprovadas em execução real nesta versão. Sem assinatura digital Authenticode.

## Instalar e testar com segurança

1. Feche todas as janelas do GAIA e baixe o arquivo pelo link acima.
2. Confira o SHA-256 no PowerShell antes de abrir:

   ```powershell
   $exe = Join-Path $env:USERPROFILE 'Downloads\gaia-1.4.0-candidate-a80bc48071e1-windows-x64.exe'
   (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
   ```

3. A saída esperada é exatamente o SHA-256 acima. Se for diferente, não execute.
4. Instale como **GAIA Candidate** em uma pasta nova e vazia. O instalador pode propor `GAIA Candidate - Nova 1` se houver Candidate anterior incompleto. Não apagar, substituir ou renomear `%APPDATA%\GAIA`.
5. Abra o Candidate, confira o cadastro sem convite e depois reinicie o app. Não faça transações PicPay durante o teste.
6. Se falhar, copie `diagnostico-inicializacao.json` do perfil do **Candidate** ou um relatório com `stage`, `operation`, `sqlState` e `failureKind` (sem senhas e chaves).
7. **Aprovação estável e substituição da versão comercial** dependem de execução nativa Windows 11, login/cadastro, reabertura, preservação de dados, integridade e revisão das operações financeiras.

## Limitações da distribuição no GitHub

O repositório contém o **código-fonte**, o manifesto e este registro auditável com link direto para o `.exe` hospedado no Render. **O arquivo binário de 156,9 MB ainda não foi anexado como asset de GitHub Releases**. O serviço Render confirmou publicação; teste de GET externo independente do arquivo inteiro ainda não foi realizado nesta sessão. A versão no site é uma avaliação, não uma release comercial homologada.
